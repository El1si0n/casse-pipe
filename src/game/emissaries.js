/**
 * Rôle : Émissaires d'alliance et de trêve (et envoi des espions) : propositions, coût de l'escorte prélevée sur les troupes, envoi et repérage sur la carte.
 * Exports : proposeAlliance, proposeTruce, sendEmissary, emissaryEscort, getEmissaryAt.
 * Dépendances : config/diplomacy.js, core/format.js, french.js, state/diplomacy-store.js, contingent-endpoints.js, contingent-fate.js, contingent-path.js, contacts.js, diplomacy.js, espionage.js, truces.js, det-math.js.
 */

import {
  ALLIANCE_RENEW_WINDOW, EMISSARY_ESCORT_MAX, EMISSARY_ESCORT_MIN, EMISSARY_ESCORT_SHARE, TRUCE_COOLDOWN,
} from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { toName } from '../core/french.js';
import { dirKey, getAlliance, hasPendingEmissary, isDiplomaticNation } from '../state/diplomacy-store.js';
import { isWaterTile } from './contingent-endpoints.js';
import { findHomeTile } from './contingent-fate.js';
import { findContingentOrigin, findContingentPath } from './contingent-path.js';
import { hasMet } from './contacts.js';
import { evaluateAllianceAcceptance, pushHumanOffer, resolveAllianceProposal } from './diplomacy.js';
import { isHiddenSpy } from './espionage.js';
import { evaluateTruceAcceptance, isTruceContext } from './truces.js';

const REPLAN_EVERY = 2.5;

function tileIndex(map, x, y) {
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(map.height - 1, Math.floor(y)));
  return ty * map.width + tx;
}

/** Escorte prélevée au départ (0 si le pays ne peut pas se la permettre sans se vider). */
export function emissaryEscort(nation) {
  const escort = Math.round(Math.min(EMISSARY_ESCORT_MAX, Math.max(EMISSARY_ESCORT_MIN, nation.troops * EMISSARY_ESCORT_SHARE)));
  return nation.troops >= escort * 2 ? escort : 0;
}

/** Envoi d'un émissaire escorté ou d'un espion ; renvoie l'effectif parti, ou 0 si le pays n'a pas de quoi le former. */
export function sendEmissary(state, proposer, target, kind = 'alliance', escort = emissaryEscort(proposer)) {
  const dip = state.diplomacy;
  if (escort <= 0) return 0;
  proposer.troops -= escort;
  const rough = findHomeTile(state, target, proposer.labelX || proposer.centerX, proposer.labelY || proposer.centerY);
  const start = findContingentOrigin(state, proposer, target, rough.x, rough.y);
  const dest = findHomeTile(state, target, start.x, start.y);
  const path = findContingentPath(state, proposer, target, start.x, start.y, dest.x, dest.y);
  const nextPt = path[1] || dest;
  const dist = Math.max(1, DMath.hypot(nextPt.x - start.x, nextPt.y - start.y));

  dip.emissaries.push({
    id: dip._nextEmissaryId++, kind, badFaith: false, fromId: proposer.id, toId: target.id,
    troops: escort, returning: false, palette: proposer.palette, x: start.x, y: start.y, targetX: dest.x, targetY: dest.y,
    path, segIdx: 0, dirX: (nextPt.x - start.x) / dist, dirY: (nextPt.y - start.y) / dist,
    sea: isWaterTile(state.map.terrain[tileIndex(state.map, start.x, start.y)]),
    age: 0, phase: 0, replanTimer: REPLAN_EVERY,
    stallT: 0, stallX: start.x, stallY: start.y, stallCount: 0,
  });
  return escort;
}

/**
 * Proposition d'alliance. Un renouvellement entre alliés se règle aussitôt (un allié humain répond quand il veut) ; une première alliance
 * part en émissaire et ne se décide qu'à son arrivée chez la cible.
 */
export function proposeAlliance(state, proposer, target, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  if (!isDiplomaticNation(proposer) || !isDiplomaticNation(target) || proposer.id === target.id) {
    return { ok: false, reason: 'Nation invalide' };
  }
  if (!hasMet(state, proposer, target)) return { ok: false, reason: 'Nation jamais rencontrée' };

  const existing = getAlliance(dip, proposer.id, target.id);
  if (existing && existing.expiresAt - now > ALLIANCE_RENEW_WINDOW) {
    return { ok: false, reason: 'Renouvellement disponible dans les 30 dernières secondes' };
  }
  // Le délai s'applique aussi aux renouvellements : un refus ne peut pas être relancé en boucle
  if ((dip.cooldowns.get(dirKey(proposer.id, target.id)) || 0) > now) {
    return { ok: false, reason: 'Patientez avant de relancer une proposition' };
  }
  if (existing && target.isHuman) {
    if (!pushHumanOffer(state, proposer, target, 'renewal', toast)) return { ok: false, reason: 'Proposition déjà remise' };
    if (proposer.isPlayer && toast) toast(`Renouvellement proposé ${toName(target)}`, { logOnly: true });
    return { ok: true, sent: true };
  }
  if (existing) return resolveAllianceProposal(state, proposer, target, toast, true);

  if (hasPendingEmissary(dip, proposer.id, target.id, 'alliance')) {
    return { ok: false, reason: 'Un émissaire est déjà en route' };
  }
  const pre = evaluateAllianceAcceptance(state, proposer, target, false);
  if (pre.chance <= 0) {
    if (proposer.isPlayer && toast) toast(pre.reason, { tone: 'warning', feedback: true });
    return { ok: false, reason: pre.reason };
  }

  const escort = sendEmissary(state, proposer, target);
  if (!escort) return { ok: false, reason: 'Effectif trop faible pour escorter un émissaire' };
  if (proposer.isPlayer && toast) toast(`Émissaire envoyé ${toName(target)}${GAP}escorte\u00a0de\u00a0${formatTroops(escort)}`, { logOnly: true });
  return { ok: true, sent: true };
}

/**
 * Demande de trêve : seulement en guerre ou juste après les combats. L'émissaire doit franchir le front,
 * la guerre continue pendant son trajet et la cible statue sur la situation à son arrivée.
 */
export function proposeTruce(state, proposer, target, toast) {
  const dip = state.diplomacy;
  if (!isTruceContext(state, proposer, target)) return { ok: false, reason: 'Aucune guerre à arrêter' };
  if ((dip.truceCooldowns.get(dirKey(proposer.id, target.id)) || 0) > state.elapsedSeconds) {
    return { ok: false, reason: 'Patientez avant de redemander une trêve' };
  }
  if (hasPendingEmissary(dip, proposer.id, target.id, 'truce')) return { ok: false, reason: 'Un émissaire est déjà en route' };
  const pre = evaluateTruceAcceptance(state, proposer, target);
  if (pre.chance <= 0) {
    if (proposer.isPlayer && toast) toast(pre.reason, { tone: 'warning', feedback: true });
    return { ok: false, reason: pre.reason };
  }
  const escort = sendEmissary(state, proposer, target, 'truce');
  if (!escort) return { ok: false, reason: 'Effectif trop faible pour escorter un émissaire' };
  // Même délai pour tous avant de redemander la paix à cet ennemi (l'IA le pose aussi à l'envoi)
  dip.truceCooldowns.set(dirKey(proposer.id, target.id), state.elapsedSeconds + TRUCE_COOLDOWN);
  if (proposer.isPlayer && toast) toast(`Émissaire de trêve envoyé ${toName(target)}${GAP}escorte\u00a0de\u00a0${formatTroops(escort)}`, { logOnly: true });
  return { ok: true, sent: true };
}

export function getEmissaryAt(state, wx, wy, maxDist = 3.6) {
  const list = state.diplomacy ? state.diplomacy.emissaries : null;
  if (!list || list.length === 0) return null;
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (isHiddenSpy(state, e)) continue;
    const d2 = DMath.sq(e.x - wx) + DMath.sq(e.y - wy);
    if (d2 <= bestD2) { bestD2 = d2; best = e; }
  }
  return best;
}

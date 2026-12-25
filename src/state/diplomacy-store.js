/**
 * Rôle : Conteneur d'état diplomatique (relations, alliances, trêves, bilans de guerre, traîtres, offres, dilemmes, contingents et expéditions, émissaires, renseignement et rencontres).
 * Exports : createDiplomacyState, pairKey, dirKey, isDiplomaticNation, getRelation, setRelation, adjustRelation, areAllied, getAlliance, getAllyIds, getAllyCount, hasPendingEmissary, findEmissary, getWarLedger, getTruce, getTruceRemaining, isTraitor, getTraitorRemaining, getPlayerBetrayalMark, recordPlayerBetrayalMark, getActiveBetrayalTruceIds, getPendingDiplomacyOffers, openingPeaceLeft, canAttackEntity, clearEntityDiplomacy.
 * Dépendances : src/config/diplomacy.js, contact-store.js, intel-store.js, core/format.js, french.js.
 */

import { RELATION_MAX, RELATION_MIN } from '../config/diplomacy.js';
import { formatDelay } from '../core/format.js';
import { theName } from '../core/french.js';
import { ContactStore } from './contact-store.js';
import { clearEntityIntel, createIntelState } from './intel-store.js';

export function createDiplomacyState() {
  return {
    relations: new Map(),
    alliances: new Map(),
    truces: new Map(),
    warLedger: new Map(),
    traitorUntil: new Map(),
    cooldowns: new Map(),
    truceCooldowns: new Map(),
    helpGainByConflict: new Map(),
    defenseCalls: new Map(),
    aidCooldowns: new Map(),
    playerBetrayers: new Map(), // affichage : ceux qui ont trahi le joueur de cet écran
    contingents: [], // et les expéditions (champ scout)
    emissaries: [], // dont les espions (kind 'spy')
    intel: createIntelState(),
    contacts: new ContactStore(), // brouillard de guerre (game/contacts.js)
    offers: [],
    dilemmas: [],
    _nextOfferId: 1,
    _nextContingentId: 1,
    _nextEmissaryId: 1,
    _lastBorderTick: 0,
  };
}

export function pairKey(idA, idB) {
  return idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
}

export function dirKey(fromId, toId) {
  return `${fromId}>${toId}`;
}

export function isDiplomaticNation(ent) {
  return Boolean(ent && ent.alive && ent.type !== 'bot');
}

export function getRelation(dip, idA, idB) {
  if (!dip || idA === idB) return 0;
  return dip.relations.get(pairKey(idA, idB)) || 0;
}

export function setRelation(dip, idA, idB, value) {
  if (!dip || idA === idB) return 0;
  const clamped = Math.max(RELATION_MIN, Math.min(RELATION_MAX, value));
  const key = pairKey(idA, idB);
  if (Math.abs(clamped) < 0.05) {
    dip.relations.delete(key);
    return 0;
  }
  dip.relations.set(key, clamped);
  return clamped;
}

export function adjustRelation(dip, idA, idB, delta) {
  if (!dip || idA === idB || !delta) return 0;
  return setRelation(dip, idA, idB, getRelation(dip, idA, idB) + delta);
}

// kind facultatif : 'alliance' ou 'truce' pour ne compter qu'un type d'émissaire. Les espions restent secrets : jamais comptés
export function hasPendingEmissary(dip, idA, idB, kind = null) {
  if (!dip) return false;
  for (let i = 0; i < dip.emissaries.length; i++) {
    const e = dip.emissaries[i];
    if (e.returning || e.kind === 'spy' || (kind && e.kind !== kind)) continue;
    if ((e.fromId === idA && e.toId === idB) || (e.fromId === idB && e.toId === idA)) return true;
  }
  return false;
}

// Émissaire à l'aller de fromId vers toId (sens strict), d'un type donné ; un émissaire qui rentre ne compte plus
export function findEmissary(dip, fromId, toId, kind) {
  if (!dip) return null;
  for (let i = 0; i < dip.emissaries.length; i++) {
    const e = dip.emissaries[i];
    if (!e.returning && e.fromId === fromId && e.toId === toId && e.kind === kind) return e;
  }
  return null;
}

// Bilan de guerre d'une paire : { a, b, gainA, gainB, startedAt, lastAt } (gainX = tuiles prises par X, amorties)
export function getWarLedger(dip, idA, idB) {
  if (!dip || idA === idB) return null;
  return dip.warLedger.get(pairKey(idA, idB)) || null;
}

export function getAlliance(dip, idA, idB) {
  if (!dip || idA === idB) return null;
  return dip.alliances.get(pairKey(idA, idB)) || null;
}

export function areAllied(dip, idA, idB) {
  return getAlliance(dip, idA, idB) !== null;
}

export function getAllyIds(dip, entityId) {
  const out = [];
  if (!dip) return out;
  for (const alliance of dip.alliances.values()) {
    if (alliance.a === entityId) out.push(alliance.b);
    else if (alliance.b === entityId) out.push(alliance.a);
  }
  return out;
}

export function getAllyCount(dip, entityId) {
  if (!dip) return 0;
  let count = 0;
  for (const alliance of dip.alliances.values()) {
    if (alliance.a === entityId || alliance.b === entityId) count++;
  }
  return count;
}

export function getTruce(dip, idA, idB, nowSec) {
  if (!dip || idA === idB) return null;
  const truce = dip.truces.get(pairKey(idA, idB));
  if (!truce || truce.until <= nowSec) return null;
  return truce;
}

export function getTruceRemaining(dip, idA, idB, nowSec) {
  const truce = getTruce(dip, idA, idB, nowSec);
  return truce ? Math.max(0, truce.until - nowSec) : 0;
}

export function getTraitorRemaining(dip, entityId, nowSec) {
  if (!dip) return 0;
  const until = dip.traitorUntil.get(entityId) || 0;
  return until > nowSec ? until - nowSec : 0;
}

export function isTraitor(dip, entityId, nowSec) {
  return getTraitorRemaining(dip, entityId, nowSec) > 0;
}

export function getPlayerBetrayalMark(dip, entityId, nowSec) {
  if (!dip || !dip.playerBetrayers) return null;
  const mark = dip.playerBetrayers.get(entityId);
  if (!mark || mark.until <= nowSec) return null;
  return { kind: mark.kind, remaining: mark.until - nowSec };
}

export function recordPlayerBetrayalMark(dip, fromId, nowSec, kind = 'betrayal', markDuration = 60) {
  if (!dip || !fromId) return;
  const prev = dip.playerBetrayers.get(fromId);
  const nextUntil = nowSec + markDuration;
  if (!prev || prev.kind !== 'betrayal' || kind === 'betrayal' || prev.until <= nowSec) {
    dip.playerBetrayers.set(fromId, { until: nextUntil, kind });
  }
}

export function getActiveBetrayalTruceIds(state) {
  const out = [];
  const p = state.player;
  if (!p || !p.alive || !state.diplomacy) return out;
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  for (const [id, mark] of dip.playerBetrayers.entries()) {
    if (mark.until <= now) continue;
    const truce = getTruce(dip, p.id, id, now);
    if (truce && (truce.reason === 'betrayal' || truce.reason === 'conflict')) out.push(id);
  }
  return out;
}

/** Offres adressées au joueur de cet écran : celles des autres humains ne le regardent pas. */
export function getPendingDiplomacyOffers(state) {
  const now = state.elapsedSeconds;
  const playerId = state.player ? state.player.id : 0;
  return state.diplomacy.offers.filter((o) => o.toId === playerId).map((o) => {
    const from = state.getEntity(o.fromId);
    const alliance = getAlliance(state.diplomacy, o.fromId, o.toId);
    return {
      id: o.id,
      fromId: o.fromId,
      fromHex: from ? from.palette.hex : '#f5f5f7',
      kind: o.kind,
      remaining: Math.max(0, o.expiresAt - now),
      allianceRemaining: alliance ? Math.max(0, alliance.expiresAt - now) : 0,
    };
  });
}

/** Secondes avant la fin de la paix d'ouverture ; négatif une fois passée, ou sans elle. */
export function openingPeaceLeft(state) {
  const { openingPeace } = state.rules;
  return openingPeace === 'none' ? -Infinity : openingPeace * 60 - state.elapsedSeconds;
}

export function canAttackEntity(state, attackerId, targetId) {
  if (targetId === 0 || attackerId === targetId) return { ok: true };
  const dip = state.diplomacy;
  if (!dip) return { ok: true };

  const alliance = getAlliance(dip, attackerId, targetId);
  if (alliance) {
    return {
      ok: false,
      blockedBy: 'ally',
      shortReason: 'Allié',
      reason: alliance.isCamp
        ? 'Impossible d’attaquer son propre camp'
        : `Impossible d’attaquer un allié${state.rules.betrayal === 'none' ? '' : ' (clic droit pour trahir)'}`,
    };
  }

  // Paix d'ouverture : entre nations seulement, les tribus attaquent et se laissent attaquer
  const peaceLeft = openingPeaceLeft(state);
  if (peaceLeft > 0 && isDiplomaticNation(state.getEntity(attackerId)) && isDiplomaticNation(state.getEntity(targetId))) {
    const left = formatDelay(peaceLeft);
    return {
      ok: false,
      blockedBy: 'peace',
      shortReason: `Paix ${left}`,
      reason: `Paix d’ouverture : encore ${left} avant de pouvoir attaquer une nation`,
    };
  }

  const truceRem = getTruceRemaining(dip, attackerId, targetId, state.elapsedSeconds);
  if (truceRem > 0) {
    const left = formatDelay(truceRem);
    const target = state.getEntity(targetId);
    return {
      ok: false,
      blockedBy: 'truce',
      shortReason: `Trêve ${left}`,
      reason: `Trêve active avec ${target ? theName(target) : 'cette nation'} (${left})`,
    };
  }

  return { ok: true };
}

export function clearEntityDiplomacy(dip, entityId) {
  if (!dip) return;
  for (const [key, alliance] of dip.alliances.entries()) {
    if (alliance.a === entityId || alliance.b === entityId) dip.alliances.delete(key);
  }
  for (const [key, truce] of dip.truces.entries()) {
    if (truce.a === entityId || truce.b === entityId) dip.truces.delete(key);
  }
  for (const [key, ledger] of dip.warLedger.entries()) {
    if (ledger.a === entityId || ledger.b === entityId) dip.warLedger.delete(key);
  }
  for (const key of dip.relations.keys()) {
    const [aStr, bStr] = key.split(':');
    if (Number(aStr) === entityId || Number(bStr) === entityId) dip.relations.delete(key);
  }
  for (const key of dip.cooldowns.keys()) {
    const [aStr, bStr] = key.split('>');
    if (Number(aStr) === entityId || Number(bStr) === entityId) dip.cooldowns.delete(key);
  }
  for (const key of dip.truceCooldowns.keys()) {
    const [aStr, bStr] = key.split('>');
    if (Number(aStr) === entityId || Number(bStr) === entityId) dip.truceCooldowns.delete(key);
  }
  for (const key of dip.aidCooldowns.keys()) {
    const [aStr, bStr] = key.split('>');
    if (Number(aStr) === entityId || Number(bStr) === entityId) dip.aidCooldowns.delete(key);
  }
  dip.traitorUntil.delete(entityId);
  dip.playerBetrayers.delete(entityId);
  dip.defenseCalls.delete(entityId);
  clearEntityIntel(dip.intel, entityId);
  for (const calls of dip.defenseCalls.values()) {
    calls.delete(entityId);
  }
  // Les émissaires de ou vers cette nation sont retirés par leur mise à jour (nation disparue).
  // Les contingents en route ne sont pas effacés ici : la simulation décide de leur devenir (retour ou livraison).
  dip.offers = dip.offers.filter((o) => o.fromId !== entityId && o.toId !== entityId);
  dip.dilemmas = dip.dilemmas.filter(
    (d) => d.allyId !== entityId && d.attackerId !== entityId && d.defenderId !== entityId
  );
}

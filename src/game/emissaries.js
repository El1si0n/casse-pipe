/**
 * Rôle : Émissaires d'alliance (envoi, trajet A* discret terre/mer, interception en territoire hostile, verdict à l'arrivée).
 * Exports : proposeAlliance, sendEmissary, getEmissaryAt, updateEmissaries.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, contingent-endpoints.js, contingent-fate.js, contingent-path.js, diplomacy.js, diplomacy-aid.js.
 */

import {
  ALLIANCE_RENEW_WINDOW, EMISSARY_MAX_AGE, EMISSARY_RISK_PER_TILE, EMISSARY_SPEED,
} from '../config/diplomacy.js';
import {
  areAllied, dirKey, getAlliance, hasPendingEmissary, isDiplomaticNation,
} from '../state/diplomacy-store.js';
import { classifyTileHostility, findContingentDeparture, isWaterTile } from './contingent-endpoints.js';
import { findHomeTile } from './contingent-fate.js';
import { findContingentPath } from './contingent-path.js';
import { getTerrainSpeedFactor } from './diplomacy-aid.js';
import {
  evaluateAllianceAcceptance, isActivelyAtWar, pushPlayerOffer, resolveAllianceProposal,
} from './diplomacy.js';

const REPLAN_EVERY = 2.5;
const STALL_WINDOW = 4.0;
const STALL_MIN_MOVE = 2.0;
const STALL_MAX = 3;

function tileIndex(map, x, y) {
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(map.height - 1, Math.floor(y)));
  return ty * map.width + tx;
}

export function sendEmissary(state, proposer, target) {
  const dip = state.diplomacy;
  const rough = findHomeTile(state, target, proposer.labelX || proposer.centerX, proposer.labelY || proposer.centerY);
  const start = findContingentDeparture(state, proposer, target, rough.x, rough.y);
  const dest = findHomeTile(state, target, start.x, start.y);
  const path = findContingentPath(state, proposer, target, start.x, start.y, dest.x, dest.y);
  const nextPt = path[1] || dest;
  const dist = Math.max(1, Math.hypot(nextPt.x - start.x, nextPt.y - start.y));

  dip.emissaries.push({
    id: dip._nextEmissaryId++, fromId: proposer.id, toId: target.id, fromName: proposer.name,
    palette: proposer.palette, x: start.x, y: start.y, targetX: dest.x, targetY: dest.y,
    path, segIdx: 0, dirX: (nextPt.x - start.x) / dist, dirY: (nextPt.y - start.y) / dist,
    sea: isWaterTile(state.map.terrain[tileIndex(state.map, start.x, start.y)]),
    age: 0, phase: 0, replanTimer: REPLAN_EVERY,
    stallT: 0, stallX: start.x, stallY: start.y, stallCount: 0,
  });
}

/**
 * Proposition d'alliance. Un renouvellement entre alliés se règle aussitôt ; une première alliance
 * part en émissaire et ne se décide qu'à son arrivée chez la cible.
 */
export function proposeAlliance(state, proposer, target, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  if (!isDiplomaticNation(proposer) || !isDiplomaticNation(target) || proposer.id === target.id) {
    return { ok: false, reason: 'Nation invalide' };
  }

  const existing = getAlliance(dip, proposer.id, target.id);
  if (existing && existing.expiresAt - now > ALLIANCE_RENEW_WINDOW) {
    return { ok: false, reason: 'Renouvellement disponible dans les 30 dernières secondes' };
  }
  // Le délai s'applique aussi aux renouvellements : un refus ne peut pas être relancé en boucle
  if ((dip.cooldowns.get(dirKey(proposer.id, target.id)) || 0) > now) {
    return { ok: false, reason: 'Patientez avant de relancer une proposition' };
  }
  if (existing) return resolveAllianceProposal(state, proposer, target, toast, true);

  if (hasPendingEmissary(dip, proposer.id, target.id)) {
    return { ok: false, reason: 'Un émissaire est déjà en route' };
  }
  const pre = evaluateAllianceAcceptance(state, proposer, target, false);
  if (pre.chance <= 0) {
    if (proposer.isPlayer && toast) toast(pre.reason, { tone: 'warning', feedback: true });
    return { ok: false, reason: pre.reason };
  }

  sendEmissary(state, proposer, target);
  if (proposer.isPlayer && toast) toast(`Émissaire envoyé à ${target.name}`, { logOnly: true });
  return { ok: true, sent: true };
}

export function getEmissaryAt(state, wx, wy, maxDist = 3.6) {
  const list = state.diplomacy ? state.diplomacy.emissaries : null;
  if (!list || list.length === 0) return null;
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const d2 = (e.x - wx) ** 2 + (e.y - wy) ** 2;
    if (d2 <= bestD2) { bestD2 = d2; best = e; }
  }
  return best;
}

// Verdict à l'arrivée : le joueur ciblé reçoit la carte de décision, une IA statue sur-le-champ.
function resolveArrival(state, from, to, toast) {
  const check = evaluateAllianceAcceptance(state, from, to, false);
  if (check.chance <= 0) {
    if (from.isPlayer && toast) toast(check.reason, { icon: 'betrayal', tone: 'danger' });
    return;
  }
  if (to.isPlayer) pushPlayerOffer(state, from, 'alliance', toast);
  else resolveAllianceProposal(state, from, to, toast, false);
}

// Risque d'interception par tuile traversée en territoire hostile (jamais en mer ni en terre amie).
function tileRisk(state, from, to, ownerId) {
  if (!ownerId || ownerId === from.id || ownerId === to.id) return null;
  const rate = EMISSARY_RISK_PER_TILE[classifyTileHostility(state, from, to, ownerId).level];
  return rate ? { rate, owner: state.getEntity(ownerId) } : null;
}

export function updateEmissaries(state, stepDt, toast = null) {
  const dip = state.diplomacy;
  if (!dip || dip.emissaries.length === 0 || !state.map) return;
  const { terrain } = state.map;

  for (let i = dip.emissaries.length - 1; i >= 0; i--) {
    const e = dip.emissaries[i];
    const from = state.getEntity(e.fromId);
    const to = state.getEntity(e.toId);
    if (!isDiplomaticNation(from) || !isDiplomaticNation(to) || areAllied(dip, from.id, to.id) || isActivelyAtWar(from, to)) {
      dip.emissaries.splice(i, 1);
      if (toast && from && from.isPlayer && isDiplomaticNation(to)) {
        toast(`Demande d’alliance à ${to.name} annulée`, { logOnly: true });
      }
      continue;
    }

    e.age += stepDt;
    const idx = tileIndex(state.map, e.x, e.y);
    const tid = terrain[idx];
    const water = isWaterTile(tid);
    e.sea = water;
    const ownerId = state.ownerGrid[idx];

    const speed = EMISSARY_SPEED * (water ? 1 : 0.55 + 0.45 * getTerrainSpeedFactor(tid));
    const step = speed * stepDt;
    const toGoal = Math.hypot(e.targetX - e.x, e.targetY - e.y);

    if ((!water && ownerId === to.id) || toGoal <= step + 1.5 || e.age >= EMISSARY_MAX_AGE) {
      dip.emissaries.splice(i, 1);
      resolveArrival(state, from, to, toast);
      continue;
    }

    if (!water) {
      const risk = tileRisk(state, from, to, ownerId);
      if (risk && state.rng() < 1 - Math.pow(1 - risk.rate, step)) {
        dip.emissaries.splice(i, 1);
        if (toast && from.isPlayer) {
          toast(`Émissaire vers ${to.name} intercepté${risk.owner ? ` par ${risk.owner.name}` : ''}`, { icon: 'betrayal', tone: 'danger' });
        }
        continue;
      }
    }

    e.stallT += stepDt;
    if (e.stallT >= STALL_WINDOW) {
      e.stallCount = Math.hypot(e.x - e.stallX, e.y - e.stallY) >= STALL_MIN_MOVE ? 0 : e.stallCount + 1;
      e.stallT = 0;
      e.stallX = e.x;
      e.stallY = e.y;
      if (e.stallCount >= STALL_MAX) {
        dip.emissaries.splice(i, 1);
        resolveArrival(state, from, to, toast);
        continue;
      }
    }

    e.replanTimer -= stepDt;
    if (e.replanTimer <= 0) {
      e.replanTimer = REPLAN_EVERY;
      const next = findHomeTile(state, to, e.x, e.y);
      if (Math.hypot(next.x - e.targetX, next.y - e.targetY) > 14) {
        e.targetX = next.x;
        e.targetY = next.y;
        e.path = findContingentPath(state, from, to, e.x, e.y, next.x, next.y);
        e.segIdx = 0;
      }
    }

    while (e.path && e.segIdx < e.path.length - 2) {
      const wpCheck = e.path[e.segIdx + 1];
      if (Math.hypot(wpCheck.x - e.x, wpCheck.y - e.y) <= Math.max(1.4, step)) e.segIdx++;
      else break;
    }
    const wp = (e.path && e.path[e.segIdx + 1]) || { x: e.targetX, y: e.targetY };
    const dx = wp.x - e.x;
    const dy = wp.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) { e.dirX = dx / dist; e.dirY = dy / dist; }
    e.x = Math.max(0, Math.min(state.map.width - 1, e.x + e.dirX * step));
    e.y = Math.max(0, Math.min(state.map.height - 1, e.y + e.dirY * step));
    e.phase += step * 0.9;
  }
}

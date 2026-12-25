/**
 * Rôle : Lancement et annulation des ordres d'expansion pacifique et d'offensives terrestres, menées par l'armée du pays ou par la garnison d'une poche encerclée.
 * Exports : cancelEntityWave, cancelWaveById, haltExpansion, launchEntityAttack, launchExpansion.
 * Dépendances : constants.js, diplomacy-store.js, entity-store.js, diplomacy-events.js, front-sectors.js, frontiers.js, match-report.js, sea-ice.js, core/french.js.
 */

import { MIN_ATTACK_TROOPS } from '../config/constants.js';
import { theName } from '../core/french.js';
import { canAttackEntity, findEmissary } from '../state/diplomacy-store.js';
import { recordIncomingAttack } from '../state/entity-store.js';
import { onHostileAction } from './diplomacy-events.js';
import { assignWaveToSector } from './front-sectors.js';
import { buildSharedFrontier } from './frontiers.js';
import { recordPlayerOffensive } from './match-report.js';
import { measureIceReach } from './sea-ice.js';

export function cancelEntityWave(state, ent, waveIndex) {
  if (!ent || !ent.alive || waveIndex < 0 || waveIndex >= ent.waves.length) return false;

  const wave = ent.waves[waveIndex];
  const refundRate = wave.targetOwnerId === 0 ? 1.0 : 0.75;
  const refund = Math.floor(wave.remainingTroops * refundRate);
  state.pockets.giveBack(ent, wave.pocket, refund);
  ent.waves.splice(waveIndex, 1);
  state.territoryDirty = true;
  return true;
}

export function cancelWaveById(state, ent, waveId) {
  return cancelEntityWave(state, ent, ent.waves.findIndex((w) => w.id === waveId));
}

const NOT_ENOUGH = { ok: false, reason: 'Pas assez de troupes pour lancer une offensive', blockedBy: 'troops' };

// Troupes d'où part une offensive : la garnison de la poche encerclée dont la frontière est visée, sinon l'armée du pays
function pickBase(state, attacker, frontier, focusX, focusY) {
  if (attacker.cutTiles === 0 || !frontier.sectors) return attacker;
  const sector = frontier.sectors[frontier.sectorIdx];
  const pts = frontier.aIsSideA ? sector.points : sector.enemyPoints;
  let best = null;
  let bestD2 = Infinity;
  for (const pt of pts) {
    const d2 = (pt.x - focusX) * (pt.x - focusX) + (pt.y - focusY) * (pt.y - focusY);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = pt;
    }
  }
  return best ? state.pockets.garrisonAt(attacker, best.y * state.map.width + best.x) : attacker;
}

export function launchEntityAttack(state, attacker, targetOwnerId, focusX, focusY, ratio, onlyComp = 0, toast = null) {
  if (!attacker.alive) return { ok: false };

  if (targetOwnerId !== 0) {
    const dipCheck = canAttackEntity(state, attacker.id, targetOwnerId);
    if (!dipCheck.ok) return { ok: false, reason: dipCheck.reason, blockedBy: dipCheck.blockedBy };
    // Une IA qui attend la réponse à sa demande de trêve n'ouvre pas de nouvelle offensive, sauf pour riposter
    if (!attacker.isHuman && findEmissary(state.diplomacy, attacker.id, targetOwnerId, 'truce')) {
      const target = state.getEntity(targetOwnerId);
      if (!target || !target.waves.some((w) => w.targetOwnerId === attacker.id)) {
        return { ok: false, reason: 'Pourparlers de trêve en cours', blockedBy: 'truce' };
      }
    }
  }

  if (attacker.cutTiles === 0 && Math.floor(attacker.troops * ratio) < MIN_ATTACK_TROOPS) return NOT_ENOUGH;

  const iceReach = targetOwnerId === 0 ? measureIceReach(state, attacker, focusX, focusY) : 0;
  const frontier = buildSharedFrontier(state, attacker, targetOwnerId, focusX, focusY, onlyComp, iceReach);
  if (frontier.count === 0) {
    if (targetOwnerId === 0) {
      return {
        ok: false,
        noBorder: true,
        reason: 'Aucune terre libre adjacente à vos frontières',
      };
    }
    const targetEnt = state.getEntity(targetOwnerId);
    return {
      ok: false,
      noBorder: true,
      reason: `Aucune frontière commune avec ${targetEnt ? theName(targetEnt) : 'cette nation'}`,
    };
  }

  const base = pickBase(state, attacker, frontier, focusX, focusY);
  const budget = Math.floor(base.troops * ratio);
  if (budget < MIN_ATTACK_TROOPS) return NOT_ENOUGH;

  if (attacker.isPlayer && targetOwnerId !== 0) {
    recordPlayerOffensive(state, budget, state.getEntity(targetOwnerId));
  }

  let existing = null;
  if (targetOwnerId === 0) {
    existing =
      attacker.waves.find((w) => w.targetOwnerId === 0 && (w.onlyComp || 0) === (onlyComp || 0)) ||
      null;
  } else if (frontier.sectors && frontier.sectors.length > 0) {
    const mapW = state.map.width;
    for (let i = 0; i < attacker.waves.length; i++) {
      const w = attacker.waves[i];
      if (w.targetOwnerId !== targetOwnerId) continue;
      const wSec = assignWaveToSector(w, frontier.sectors, frontier.aIsSideA, mapW);
      if (wSec === frontier.sectorIdx) {
        existing = w;
        break;
      }
    }
  }

  if (existing) {
    base.troops -= budget;
    existing.remainingTroops += budget;
    existing.focusX = focusX;
    existing.focusY = focusY;
    existing.iceReach = iceReach;
    existing.heap = frontier.heap;
    existing.queued = frontier.queued;
    existing.frontWidth = frontier.count;
    existing.frontX = frontier.midX;
    existing.frontY = frontier.midY;
    if (targetOwnerId !== 0) {
      const def = state.getEntity(targetOwnerId);
      if (def) recordIncomingAttack(state, def, attacker, existing.frontX, existing.frontY);
    }
    return { ok: true };
  }

  base.troops -= budget;
  attacker.waves.push({
    id: state._nextWaveId++,
    targetOwnerId,
    onlyComp: targetOwnerId === 0 ? onlyComp : 0,
    iceReach,
    focusX,
    focusY,
    remainingTroops: budget,
    pocket: base === attacker ? null : base, // poche d'où elle est partie, où reviendront ses troupes
    heap: frontier.heap,
    queued: frontier.queued,
    frontWidth: frontier.count,
    frontX: frontier.midX,
    frontY: frontier.midY,
    inClash: false,
    clashOpponent: null,
    clashDef: 1.0,
    ticks: 0,
    captureAccum: 0,
  });

  if (targetOwnerId !== 0) {
    const defender = state.getEntity(targetOwnerId);
    if (defender) {
      recordIncomingAttack(state, defender, attacker, frontier.midX, frontier.midY);
      onHostileAction(state, attacker, defender, 'declare', toast);
    }
  }

  return { ok: true };
}

/** Rappelle les colonnes parties coloniser des terres libres ; true si au moins une est arrêtée. */
export function haltExpansion(state, ent, toast) {
  let stopped = false;
  for (let i = ent.waves.length - 1; i >= 0; i--) {
    if (ent.waves[i].targetOwnerId === 0 && cancelEntityWave(state, ent, i)) stopped = true;
  }
  if (stopped && ent.isPlayer) toast('Expansion arrêtée', { tone: 'neutral', feedback: true });
  return stopped;
}

/** Colonisation (targetOwnerId = 0) ou offensive d'un humain vers une case, avec la part de troupes demandée. */
export function launchExpansion(state, human, targetX, targetY, targetOwnerId, ratio, toast) {
  let onlyComp = 0;
  if (targetOwnerId === 0) {
    const { width, landComponent } = state.map;
    onlyComp = landComponent ? landComponent[targetY * width + targetX] : 0;
    if (onlyComp !== 0 && !human.compCounts.has(onlyComp)) return false;
  }
  const res = launchEntityAttack(
    state, human, targetOwnerId, targetX, targetY, ratio, onlyComp, targetOwnerId === 0 ? null : toast
  );
  if (!res.ok && !res.noBorder && res.reason && human.isPlayer) toast(res.reason, { tone: 'warning', feedback: true });
  return res.ok;
}

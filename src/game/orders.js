/**
 * Rôle : Lancement et annulation des ordres d'expansion pacifique et d'offensives terrestres.
 * Exports : cancelEntityWave, cancelPlayerWave, launchEntityAttack, launchPlayerExpansion.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, diplomacy-events.js, front-sectors.js, frontiers.js, match-report.js, sea-ice.js.
 */

import { MIN_ATTACK_TROOPS } from '../config/constants.js';
import { isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { canAttackEntity, findEmissary } from '../state/diplomacy-store.js';
import { recordIncomingAttack } from '../state/entity-store.js';
import { onHostileAction } from './diplomacy-events.js';
import { assignWaveToSector } from './front-sectors.js';
import { buildSharedFrontier } from './frontiers.js';
import { recordPlayerOffensive } from './match-report.js';
import { wantsIceCrossing } from './sea-ice.js';

export function cancelEntityWave(state, ent, waveIndex) {
  if (!ent || !ent.alive || waveIndex < 0 || waveIndex >= ent.waves.length) return false;

  const wave = ent.waves[waveIndex];
  const refundRate = wave.targetOwnerId === 0 ? 1.0 : 0.75;
  const refund = Math.floor(wave.remainingTroops * refundRate);
  ent.troops = Math.min(ent.maxTroops, ent.troops + refund);
  ent.waves.splice(waveIndex, 1);
  state.territoryDirty = true;
  return true;
}

export function cancelPlayerWave(state, waveId) {
  if (!state.player || !state.player.alive) return false;
  const idx = state.player.waves.findIndex((w) => w.id === waveId);
  if (idx === -1) return false;
  return cancelEntityWave(state, state.player, idx);
}

export function launchEntityAttack(state, attacker, targetOwnerId, focusX, focusY, ratio, onlyComp = 0, toast = null) {
  if (!attacker.alive) return { ok: false };

  if (targetOwnerId !== 0) {
    const dipCheck = canAttackEntity(state, attacker.id, targetOwnerId);
    if (!dipCheck.ok) return { ok: false, reason: dipCheck.reason, blockedBy: dipCheck.blockedBy };
    // Une IA qui attend la réponse à sa demande de trêve n'ouvre pas de nouvelle offensive, sauf pour riposter
    if (!attacker.isPlayer && findEmissary(state.diplomacy, attacker.id, targetOwnerId, 'truce')) {
      const target = state.getEntity(targetOwnerId);
      if (!target || !target.waves.some((w) => w.targetOwnerId === attacker.id)) {
        return { ok: false, reason: 'Pourparlers de trêve en cours', blockedBy: 'truce' };
      }
    }
  }

  const budget = Math.floor(attacker.troops * ratio);
  if (budget < MIN_ATTACK_TROOPS) {
    return { ok: false, reason: 'Pas assez de troupes pour lancer une offensive', blockedBy: 'troops' };
  }

  const overIce = targetOwnerId === 0 && wantsIceCrossing(state, attacker, focusX, focusY);
  const frontier = buildSharedFrontier(state, attacker, targetOwnerId, focusX, focusY, onlyComp, overIce);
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
      reason: `Aucune frontière commune avec ${targetEnt ? targetEnt.name : 'cette nation'}`,
    };
  }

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
    attacker.troops -= budget;
    existing.remainingTroops += budget;
    existing.focusX = focusX;
    existing.focusY = focusY;
    existing.overIce = overIce;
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

  attacker.troops -= budget;
  attacker.waves.push({
    id: state._nextWaveId++,
    targetOwnerId,
    onlyComp: targetOwnerId === 0 ? onlyComp : 0,
    overIce,
    focusX,
    focusY,
    remainingTroops: budget,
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

export function launchPlayerExpansion(state, targetX, targetY, toast) {
  if (!state.map || state.state !== 'PLAYING' || !state.player || !state.player.alive) return false;
  const { width, height, terrain, landComponent } = state.map;
  if (targetX < 0 || targetX >= width || targetY < 0 || targetY >= height) return false;

  const targetIdx = targetY * width + targetX;
  if (!isPassableTerrain(terrain[targetIdx])) {
    // Retour près du curseur pour les barrières terrestres (sommets alpins) ; l'eau reste silencieuse.
    if (terrain[targetIdx] === TERRAIN.PEAK) toast('Zone infranchissable', { tone: 'neutral', feedback: true });
    return false;
  }

  const targetOwnerId = state.ownerGrid[targetIdx];
  if (targetOwnerId === state.player.id) {
    let stopped = false;
    for (let i = state.player.waves.length - 1; i >= 0; i--) {
      if (state.player.waves[i].targetOwnerId === 0) {
        cancelPlayerWave(state, state.player.waves[i].id);
        stopped = true;
      }
    }
    if (stopped) {
      toast('Expansion arrêtée', { tone: 'neutral', feedback: true });
      return true;
    }
    return false;
  }

  const targetComp = landComponent ? landComponent[targetIdx] : 0;
  const toastBlocked = (res) => {
    toast(res.reason, { tone: 'warning', feedback: true });
  };

  if (targetOwnerId === 0) {
    const sameLandmass = targetComp === 0 || state.player.compCounts.has(targetComp);
    if (sameLandmass) {
      const landRes = launchEntityAttack(
        state,
        state.player,
        0,
        targetX,
        targetY,
        state.attackRatio,
        targetComp
      );
      if (landRes.ok) return true;
      if (!landRes.noBorder) {
        if (landRes.reason) toastBlocked(landRes);
        return false;
      }
    }
    return false;
  }

  const result = launchEntityAttack(
    state,
    state.player,
    targetOwnerId,
    targetX,
    targetY,
    state.attackRatio,
    0,
    toast
  );
  if (result.ok) return true;
  if (result.noBorder) {
    return false;
  }
  if (result.reason) toastBlocked(result);
  return false;
}

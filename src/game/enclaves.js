/**
 * Rôle : Absorption d'enclaves intérieures, annexion par encerclement, éliminations et fin de partie (part des terres, dernière faction, limite de temps).
 * Exports : handleElimination, captureAdjacentEnclaves, tryAnnexEncircledPocket, checkMatchOutcome.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, match-report.js.
 */

import { DX4, DY4, MAX_INLAND_ENCLAVE } from '../config/constants.js';
import { isNavigableOcean, isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { canAttackEntity, clearEntityDiplomacy } from '../state/diplomacy-store.js';
import { assignTile } from '../state/entity-store.js';
import { recordElimination } from './match-report.js';

export function handleElimination(state, defender, attacker, encircled = false, toast = null) {
  const defenderPeakCap = defender.peakMaxTroops || defender.maxTroops || 0;
  const defenderWasBot = defender.type === 'bot';
  defender.alive = false;
  defender.tileCount = 0;
  defender.weightedTiles = 0;
  defender.troops = 0;
  defender.waves = [];
  defender.compCounts.clear();
  defender.incomingFrom.clear();
  clearEntityDiplomacy(state.diplomacy, defender.id);
  recordElimination(state, defender, attacker);
  if (state.ships.length > 0) {
    state.ships = state.ships.filter((s) => s.ownerId !== defender.id);
  }

  if (attacker && attacker.alive) {
    const cap = attacker.maxTroops || 2000;
    const rawRally = defenderWasBot
      ? 220 + defenderPeakCap * 0.06
      : 420 + defenderPeakCap * 0.1;
    const rally = Math.round(Math.min(cap * (defenderWasBot ? 0.08 : 0.14), rawRally));
    if (rally > 0) {
      attacker.troops = Math.min(cap, attacker.troops + rally);
    }
  }

  if (!toast) return;
  if (attacker.isPlayer) {
    state.eliminatedByPlayer++;
    const verb = encircled ? 'encerclée et annexée' : defender.type === 'bot' ? 'annexée' : 'vaincue';
    toast(`${defender.name} ${verb}`, { icon: 'conquest', tone: 'success' });
  } else if (defender.isPlayer) {
    toast(`Votre empire a été conquis par ${attacker.name}`, { icon: 'danger', tone: 'danger' });
  } else if (defender.type === 'nation') {
    toast(`${attacker.name} a vaincu ${defender.name}`, { logOnly: true, scope: 'world' });
  }
}

export function captureAdjacentEnclaves(state, attacker, cx, cy, toast) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const visit = state._enclaveVisit;
  const queue = state._enclaveQueue;

  if (state._enclaveStamp >= 0xffffffe0) {
    visit.fill(0);
    state._enclaveStamp = 1;
  }
  const baseStamp = state._enclaveStamp;

  // Mémo des autorisations d'attaque (diplomatie figée pendant l'appel) : évite une allocation
  // d'objet et de clé texte à chaque tuile inspectée par le remplissage, sans changer le résultat.
  let okId = -1;
  let blockedId = -1;
  const attackable = (id) => {
    if (id === okId) return true;
    if (id === blockedId) return false;
    const ok = canAttackEntity(state, attacker.id, id).ok;
    if (ok) okId = id;
    else blockedId = id;
    return ok;
  };

  for (let d = 0; d < 4; d++) {
    const sx = cx + DX4[d];
    const sy = cy + DY4[d];
    if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
    const sIdx = sy * width + sx;
    const sOwner = owner[sIdx];
    if (sOwner === attacker.id || !isPassableTerrain(terrain[sIdx])) continue;
    if (sOwner !== 0 && !attackable(sOwner)) continue;
    if (terrain[sIdx] === TERRAIN.SEA_ICE) continue;
    if (visit[sIdx] > baseStamp) continue;

    state._enclaveStamp++;
    const stamp = state._enclaveStamp;

    let head = 0;
    let tail = 0;
    let escaped = false;
    visit[sIdx] = stamp;
    queue[tail++] = sIdx;

    while (head < tail) {
      const cur = queue[head++];
      const px = cur % width;
      const py = (cur / width) | 0;

      for (let k = 0; k < 4; k++) {
        const nx = px + DX4[k];
        const ny = py + DY4[k];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const nTid = terrain[nIdx];
        // Les têtes de pont côtières ouvertes sur l'océan, même gelé, ne sont jamais supprimées
        if (isNavigableOcean(nTid) || nTid === TERRAIN.SEA_ICE) {
          escaped = true;
          break;
        }
        if (owner[nIdx] === attacker.id || !isPassableTerrain(nTid)) {
          continue;
        }
        const nOwner = owner[nIdx];
        if (nOwner !== 0 && !attackable(nOwner)) {
          escaped = true;
          break;
        }
        const v = visit[nIdx];
        if (v === stamp) continue;
        if (v > baseStamp) {
          escaped = true;
          break;
        }
        if (tail >= MAX_INLAND_ENCLAVE) {
          escaped = true;
          break;
        }
        visit[nIdx] = stamp;
        queue[tail++] = nIdx;
      }
      if (escaped) break;
    }

    if (!escaped && tail > 0) {
      const affectedDefenders = new Set();
      for (let i = 0; i < tail; i++) {
        const pIdx = queue[i];
        const prevId = owner[pIdx];
        if (prevId !== 0 && prevId !== attacker.id) {
          affectedDefenders.add(prevId);
        }
        assignTile(state, pIdx, pIdx % width, (pIdx / width) | 0, attacker);
        state.clashGrid[pIdx] = 0;
        state.frontHeat[pIdx] = 220;
      }

      for (const defId of affectedDefenders) {
        const def = state.getEntity(defId);
        if (def && def.alive && def.tileCount <= 0) {
          handleElimination(state, def, attacker, true, toast);
        }
      }
    }
  }
}

export function tryAnnexEncircledPocket(state, defender, attacker, toast) {
  if (!canAttackEntity(state, attacker.id, defender.id).ok) return false;
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const tiles = [];

  for (let y = Math.max(0, defender.minY); y <= Math.min(height - 1, defender.maxY); y++) {
    const row = y * width;
    for (let x = Math.max(0, defender.minX); x <= Math.min(width - 1, defender.maxX); x++) {
      const idx = row + x;
      if (owner[idx] !== defender.id) continue;
      tiles.push({ idx, x, y });
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const nOwner = owner[nIdx];
        if (nOwner === defender.id || !isPassableTerrain(terrain[nIdx])) continue;
        if (nOwner === 0 && terrain[nIdx] === TERRAIN.SEA_ICE) continue;
        if (nOwner !== attacker.id) return false;
      }
    }
  }

  for (let i = 0; i < tiles.length; i++) {
    assignTile(state, tiles[i].idx, tiles[i].x, tiles[i].y, attacker);
    state.clashGrid[tiles[i].idx] = 0;
    state.frontHeat[tiles[i].idx] = 255;
  }
  handleElimination(state, defender, attacker, true, toast);
  return true;
}

// reason : 'time' (temps écoulé), 'rival' (seuil atteint par une autre faction) ou null
function endMatch(state, outcome, onOutcome, reason = null) {
  state.matchOutcome = outcome;
  state.endReason = reason;
  if (onOutcome) onOutcome(outcome);
}

// Part des terres et dernière faction ne changent qu'avec les tuiles (tilesChanged) ; le chrono se lit à chaque tick
export function checkMatchOutcome(state, tilesChanged, onOutcome) {
  if (state.matchOutcome !== null || state.outcomeDismissed) return;
  const { victoryShare, timeLimit } = state.rules;
  const timeUp = timeLimit !== 'none' && state.elapsedSeconds >= timeLimit * 60;
  if (!tilesChanged && !timeUp) return;

  if (!state.player.alive) {
    endMatch(state, 'defeat', onOutcome);
    return;
  }

  const land = state.map.totalPassableLand;
  const holdsShare = (ent) => victoryShare !== 'last' && land > 0 && ent.tileCount / land >= victoryShare;
  const leader = state.getEntity(state.leaderId);
  const aliveOthers = state.entities.filter((e) => e.alive && !e.isPlayer).length;

  if (holdsShare(state.player) || aliveOthers === 0) {
    endMatch(state, 'victory', onOutcome);
  } else if (leader && holdsShare(leader)) {
    endMatch(state, 'defeat', onOutcome, 'rival');
  } else if (timeUp) {
    endMatch(state, state.leaderId === state.player.id ? 'victory' : 'defeat', onOutcome, 'time');
  }
}

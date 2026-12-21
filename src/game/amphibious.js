/**
 * Rôle : Résolution des débarquements amphibies (pertes à l'accostage, tête de pont réduite, 1.35× sur côte ennemie, percée intérieure).
 * Exports : landShip.
 * Dépendances : constants.js, terrain.js, min-heap.js, diplomacy-store.js, entity-store.js, combat-clash.js, diplomacy-events.js, enclaves.js, front-sectors.js, frontiers.js, match-report.js, seasons.js.
 */

import {
  BEACHHEAD_MAX_ENEMY, BEACHHEAD_MAX_FREE, DX4, DY4, LANDING_LOSS_ENEMY, LANDING_LOSS_FREE,
} from '../config/constants.js';
import { getTerrainMeta, isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { MinHeap } from '../core/min-heap.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { assignTile, recordIncomingAttack } from '../state/entity-store.js';
import { computeCombatHeatLevel, packCombatHeat } from './combat-clash.js';
import { onHostileAction } from './diplomacy-events.js';
import { captureAdjacentEnclaves, handleElimination } from './enclaves.js';
import { assignWaveToSector, getCanonicalSectors } from './front-sectors.js';
import { buildSharedFrontier, scoreFrontierTile } from './frontiers.js';
import { recordLanding } from './match-report.js';
import { seasonalMoveMult } from './seasons.js';

export function landShip(state, ship, attacker, toast) {
  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;
  const landIdx = ship.landY * width + ship.landX;
  if (!isPassableTerrain(terrain[landIdx])) {
    attacker.troops = Math.min(attacker.maxTroops, attacker.troops + ship.troops);
    return false;
  }

  const curOwnerId = owner[landIdx];
  const landComp = landComponent ? landComponent[landIdx] : 0;
  if (curOwnerId === attacker.id || (curOwnerId !== 0 && !canAttackEntity(state, attacker.id, curOwnerId).ok)) {
    attacker.troops = Math.min(attacker.maxTroops, attacker.troops + ship.troops);
    return false;
  }

  const defender = curOwnerId !== 0 ? state.getEntity(curOwnerId) : null;
  if (defender) {
    onHostileAction(state, attacker, defender, 'declare', toast);
  }
  const maxBeachhead = curOwnerId === 0 ? BEACHHEAD_MAX_FREE : BEACHHEAD_MAX_ENEMY;
  // Débarquement au bord de la banquise : les troupes gagnent la terre par la glace
  const overIce = terrain[landIdx] === TERRAIN.SEA_ICE;
  const offLimits = (tid) => !isPassableTerrain(tid) || (curOwnerId === 0 && tid === TERRAIN.SEA_ICE && !overIce);
  const visited = new Set([landIdx]);
  const bfsQueue = [landIdx];
  const claimedTiles = [];
  let head = 0;
  // Pertes à l'accostage : la mise à terre sous le feu coûte plus cher que sur une côte libre.
  let remaining = ship.troops * (1 - (curOwnerId === 0 ? LANDING_LOSS_FREE : LANDING_LOSS_ENEMY));

  while (head < bfsQueue.length && claimedTiles.length < maxBeachhead && remaining >= 1) {
    const idx = bfsQueue[head++];
    if (owner[idx] !== curOwnerId) continue;
    const tid = terrain[idx];
    if (offLimits(tid)) continue;

    const x = idx % width;
    const y = (idx / width) | 0;
    const meta = getTerrainMeta(tid);
    const moveCost = meta.moveCost * seasonalMoveMult(state, idx);
    let tileCost;
    let defenderLoss = 0;

    if (curOwnerId === 0) {
      tileCost = 1.12 * moveCost;
    } else {
      const terrainDef = meta.defense;
      const densityFactor = Math.min(3.6, Math.sqrt(defender.troops / Math.max(60, defender.tileCount)));
      const reserveRatio = defender.maxTroops > 0 ? Math.min(1, defender.troops / defender.maxTroops) : 0;
      const garrisonFactor = 0.35 + 0.85 * reserveRatio;

      tileCost = (1.45 * moveCost + densityFactor * garrisonFactor * 1.15 * terrainDef) * 1.35;
      defenderLoss = Math.min(
        defender.troops,
        (0.65 + densityFactor * garrisonFactor * 0.85) / Math.max(0.85, Math.pow(terrainDef, 0.6))
      );
    }

    const landingHeat = defender ? packCombatHeat(computeCombatHeatLevel(ship.troops, maxBeachhead), 6) : 0;
    if (remaining < tileCost) {
      if (defender && remaining > 1) {
        defender.troops = Math.max(
          0,
          defender.troops - Math.min(defender.troops, (remaining * 0.35) / Math.max(1, meta.defense))
        );
        state.clashGrid[idx] = landingHeat;
        state.markDirtyIndex(idx);
      }
      remaining = 0;
      break;
    }

    remaining -= tileCost;
    if (defender) {
      defender.troops = Math.max(0, defender.troops - defenderLoss);
      recordIncomingAttack(state, defender, attacker, ship.landX, ship.landY);
      state.clashGrid[idx] = landingHeat;
    }

    assignTile(state, idx, x, y, attacker);
    if (!defender) state.frontHeat[idx] = 255;
    claimedTiles.push({ idx, x, y });

    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visited.has(nIdx) || owner[nIdx] !== curOwnerId || offLimits(terrain[nIdx])) continue;
      visited.add(nIdx);
      bfsQueue.push(nIdx);
    }
  }

  if (attacker.isPlayer) recordLanding(state, ship.troops, claimedTiles.length, defender);

  if (claimedTiles.length === 0) {
    if (attacker.isPlayer && toast) toast('Débarquement repoussé sur la côte', { icon: 'ship', tone: 'danger' });
    state.territoryDirty = true;
    return true;
  }

  for (let i = 0; i < claimedTiles.length; i++) {
    captureAdjacentEnclaves(state, attacker, claimedTiles[i].x, claimedTiles[i].y, toast);
  }

  if (defender && defender.tileCount <= 0) {
    if (defender.alive) handleElimination(state, defender, attacker, false, toast);
    if (remaining > 1) attacker.troops = Math.min(attacker.maxTroops, attacker.troops + remaining);
    return true;
  }

  if (remaining >= 15) {
    const heap = new MinHeap();
    const queued = new Uint8Array(width * height);
    let frontCount = 0;

    for (let i = 0; i < claimedTiles.length; i++) {
      const { x, y } = claimedTiles[i];
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (queued[nIdx] || owner[nIdx] !== curOwnerId) continue;
        if (curOwnerId === 0 && landComp > 0 && landComponent && landComponent[nIdx] !== landComp) continue;
        const nTid = terrain[nIdx];
        if (offLimits(nTid)) continue;

        queued[nIdx] = 1;
        frontCount++;
        heap.push({
          idx: nIdx,
          depth: 0,
          score: scoreFrontierTile(state, nx, ny, nTid, attacker.id, curOwnerId, 0, ship.landX, ship.landY),
        });
      }
    }

    if (frontCount > 0) {
      if (curOwnerId !== 0 && defender && defender.alive) {
        const { sectors, aIsSideA } = getCanonicalSectors(state, attacker, defender);
        const probe = { frontX: ship.landX, frontY: ship.landY, queued };
        const landSec = assignWaveToSector(probe, sectors, aIsSideA, width);
        if (landSec >= 0) {
          const existing = attacker.waves.find(
            (w) =>
              w.targetOwnerId === curOwnerId &&
              assignWaveToSector(w, sectors, aIsSideA, width) === landSec
          );
          if (existing) {
            existing.remainingTroops += remaining;
            const refreshed = buildSharedFrontier(state, attacker, curOwnerId, ship.landX, ship.landY);
            if (refreshed.count > 0) {
              existing.heap = refreshed.heap;
              existing.queued = refreshed.queued;
              existing.frontWidth = refreshed.count;
              existing.frontX = refreshed.midX;
              existing.frontY = refreshed.midY;
            }
            return true;
          }
        }
      }

      attacker.waves.push({
        id: state._nextWaveId++,
        targetOwnerId: curOwnerId,
        onlyComp: curOwnerId === 0 ? landComp : 0,
        overIce: curOwnerId === 0 && overIce,
        focusX: ship.landX,
        focusY: ship.landY,
        remainingTroops: remaining,
        heap,
        queued,
        frontWidth: frontCount,
        frontX: ship.landX,
        frontY: ship.landY,
        inClash: false,
        clashOpponent: null,
        clashDef: 1.0,
        ticks: 0,
        captureAccum: 0,
      });
      return true;
    }
  }

  if (remaining > 0) attacker.troops = Math.min(attacker.maxTroops, attacker.troops + remaining);
  return true;
}

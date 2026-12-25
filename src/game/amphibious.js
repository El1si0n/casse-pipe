/**
 * Rôle : Résolution des débarquements amphibies (pertes à l'accostage, tête de pont selon l'effectif, 1.35× sur côte ennemie, percée intérieure).
 * Exports : landShip, beachheadSize.
 * Dépendances : constants.js, terrain.js, bit-grid.js, det-math.js, min-heap.js, diplomacy-store.js, entity-store.js, assault-cost.js, combat-clash.js, diplomacy-events.js, enclaves.js, front-sectors.js, frontiers.js, match-report.js, seasons.js.
 */

import {
  BEACHHEAD_FULL_ENEMY, BEACHHEAD_FULL_FREE, BEACHHEAD_LIMIT, DX4, DY4,
  LANDING_COST_MULT, LANDING_LOSS_ENEMY, LANDING_LOSS_FREE,
} from '../config/constants.js';
import { getTerrainMeta, isIceSheet, isPassableTerrain } from '../config/terrain.js';
import { BitGrid } from '../core/bit-grid.js';
import * as DMath from '../core/det-math.js';
import { MinHeap } from '../core/min-heap.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { assignTile, recordIncomingAttack } from '../state/entity-store.js';
import { assaultTile, repelledAssaultLoss } from './assault-cost.js';
import { computeCombatHeatLevel, packCombatHeat } from './combat-clash.js';
import { onHostileAction } from './diplomacy-events.js';
import { captureAdjacentEnclaves, handleElimination } from './enclaves.js';
import { assignWaveToSector, getCanonicalSectors } from './front-sectors.js';
import { buildSharedFrontier, scoreFrontierTile } from './frontiers.js';
import { recordLanding } from './match-report.js';
import { seasonalMoveMult } from './seasons.js';

/** Cases prises au plus à l'accostage : racine cubique de l'effectif débarqué, BEACHHEAD_LIMIT dès BEACHHEAD_FULL_ENEMY ou BEACHHEAD_FULL_FREE. */
export function beachheadSize(troops, onEnemyCoast) {
  const share = Math.min(1, troops / (onEnemyCoast ? BEACHHEAD_FULL_ENEMY : BEACHHEAD_FULL_FREE));
  return Math.max(1, Math.round(BEACHHEAD_LIMIT * DMath.pow(share, 1 / 3)));
}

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
  // Débarquement au bord de la banquise : les troupes gagnent la terre par la glace
  const iceReach = curOwnerId === 0 && isIceSheet(terrain[landIdx]) ? 1 : 0;
  const offLimits = (tid) => !isPassableTerrain(tid) || (curOwnerId === 0 && isIceSheet(tid) && iceReach === 0);
  const visited = new Set([landIdx]);
  const bfsQueue = [landIdx];
  const claimedTiles = [];
  let head = 0;
  // Pertes à l'accostage : la mise à terre sous le feu coûte plus cher que sur une côte libre.
  let remaining = ship.troops * (1 - (curOwnerId === 0 ? LANDING_LOSS_FREE : LANDING_LOSS_ENEMY));
  const maxBeachhead = beachheadSize(ship.troops, curOwnerId !== 0);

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
    const garrison = defender ? state.pockets.garrisonAt(defender, idx) : null;

    if (curOwnerId === 0) {
      tileCost = 1.12 * moveCost;
    } else {
      ({ tileCost, defenderLoss } = assaultTile(state, defender, garrison, meta.defense, moveCost, LANDING_COST_MULT));
    }

    const landingHeat = defender ? packCombatHeat(computeCombatHeatLevel(ship.troops, maxBeachhead), 6) : 0;
    if (remaining < tileCost) {
      if (defender && remaining > 1) {
        garrison.troops -= repelledAssaultLoss(garrison, remaining, meta.defense);
        state.heat.setClash(idx, landingHeat);
        state.markDirtyIndex(idx);
      }
      remaining = 0;
      break;
    }

    remaining -= tileCost;
    if (defender) {
      garrison.troops = Math.max(0, garrison.troops - defenderLoss);
      recordIncomingAttack(state, defender, attacker, ship.landX, ship.landY);
      state.heat.setClash(idx, landingHeat);
    }

    assignTile(state, idx, x, y, attacker);
    if (!defender) state.heat.setFront(idx, 255);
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
    if (attacker.isPlayer && toast) toast('Débarquement repoussé sur la côte', { icon: 'ship', tone: 'danger', important: true });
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
    const queued = new BitGrid(width * height);
    let frontCount = 0;

    for (let i = 0; i < claimedTiles.length; i++) {
      const { x, y } = claimedTiles[i];
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (queued.has(nIdx) || owner[nIdx] !== curOwnerId) continue;
        if (curOwnerId === 0 && landComp > 0 && landComponent && landComponent[nIdx] !== landComp) continue;
        const nTid = terrain[nIdx];
        if (offLimits(nTid)) continue;

        queued.add(nIdx);
        frontCount++;
        heap.push({
          idx: nIdx,
          depth: 0,
          score: scoreFrontierTile(state, nx, ny, nTid, attacker.id, curOwnerId, 0, ship.landX, ship.landY, iceReach),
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
        iceReach,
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

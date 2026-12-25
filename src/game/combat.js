/**
 * Rôle : Avancée tactique des vagues actives (terrain, densité locale, multi-fronts, vitesse maximale, chaleur combat).
 * Exports : advanceAllWaves.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, assault-cost.js, combat-clash.js, diplomacy-events.js, front-pace.js, frontiers.js, enclaves.js, seasons.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { getTerrainMeta, isIceSheet, isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { assignTile, recordIncomingAttack } from '../state/entity-store.js';
import { assaultTile, repelledAssaultLoss } from './assault-cost.js';
import { computeCombatHeatLevel, packCombatHeat } from './combat-clash.js';
import { onHostileAction } from './diplomacy-events.js';
import { captureAdjacentEnclaves, handleElimination } from './enclaves.js';
import { frontReachTick, holdTile } from './front-pace.js';
import { buildSharedFrontier, countOwnerNeighbors, scoreFrontierTile } from './frontiers.js';
import { seasonalMoveMult } from './seasons.js';

// Cases trop loin pour ce pas, remises en file après l'avancée de la vague, et nombre au-delà duquel la vague attend
const outOfReach = [];
const OUT_OF_REACH_MAX = 400;

export function advanceAllWaves(state, toast) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  let anyTileChanged = false;

  for (let i = 0; i < state.entities.length; i++) {
    const attacker = state.entities[i];
    if (!attacker.alive || attacker.waves.length === 0) continue;

    let effectiveFronts = 0;
    for (let c = 0; c < attacker.waves.length; c++) {
      const tid = attacker.waves[c].targetOwnerId;
      if (tid === 0) continue;
      effectiveFronts += attacker.incomingFrom.has(tid) ? 0.35 : 1.0;
    }
    const extraFronts = Math.max(0, effectiveFronts - 1);
    const overextCostMult = 1 + extraFronts * 0.14;
    const overextSpeedMult = 1 / (1 + extraFronts * 0.12);

    for (let w = attacker.waves.length - 1; w >= 0; w--) {
      const wave = attacker.waves[w];
      wave.ticks++;

      if (wave.remainingTroops < 1.5) {
        attacker.waves.splice(w, 1);
        continue;
      }

      const targetId = wave.targetOwnerId;
      const defender = targetId !== 0 ? state.getEntity(targetId) : null;
      if (targetId !== 0 && (!defender || !defender.alive || !canAttackEntity(state, attacker.id, targetId).ok)) {
        state.pockets.giveBack(attacker, wave.pocket, wave.remainingTroops);
        attacker.waves.splice(w, 1);
        continue;
      }

      if (wave.heap.length === 0) {
        const refreshed = buildSharedFrontier(
          state,
          attacker,
          targetId,
          wave.frontX,
          wave.frontY,
          wave.onlyComp || 0,
          wave.iceReach
        );
        if (refreshed.count === 0) {
          state.pockets.giveBack(attacker, wave.pocket, wave.remainingTroops);
          attacker.waves.splice(w, 1);
          continue;
        }
        wave.heap = refreshed.heap;
        wave.queued = refreshed.queued;
        wave.frontWidth = refreshed.count;
        wave.frontX = refreshed.midX;
        wave.frontY = refreshed.midY;
      }

      let tilesAllowance;
      if (targetId === 0) {
        const borderScale = Math.sqrt(Math.max(12, wave.frontWidth)) * 0.32;
        const troopScale = Math.sqrt(Math.max(80, wave.remainingTroops)) * 0.056;
        const rawRate = Math.max(1.5, Math.min(11.5, borderScale + troopScale));
        wave.captureAccum += rawRate;
        tilesAllowance = Math.floor(wave.captureAccum);
        wave.captureAccum -= tilesAllowance;
      } else {
        const enemyWave =
          wave.inClash && wave.clashOpponent && wave.clashOpponent.remainingTroops >= 1.5
            ? wave.clashOpponent
            : null;
        if (enemyWave && enemyWave.remainingTroops >= wave.remainingTroops * 0.72) {
          tilesAllowance = 0;
        } else {
          const localDensity = defender.troops / Math.max(60, defender.tileCount - defender.cutTiles);
          const localGarrison = Math.min(defender.troops, localDensity * Math.max(45, wave.frontWidth * 8));
          const effectiveEnemy = Math.max(
            140,
            localGarrison + (enemyWave ? enemyWave.remainingTroops * 1.65 : 0)
          );
          const powerRatio = (wave.remainingTroops * 1.12) / effectiveEnemy;
          const surplus = Math.max(0, wave.remainingTroops - effectiveEnemy);
          const surplusBoost = 1 + Math.min(1.15, Math.sqrt(surplus) * 0.0024);
          const frontFactor = Math.max(
            0.85,
            Math.min(7.2, Math.sqrt(Math.max(4, wave.frontWidth)) * 0.34)
          );
          const ratioCurve =
            powerRatio < 1
              ? Math.max(0.08, DMath.pow(powerRatio, 1.25))
              : Math.min(4.2, DMath.pow(powerRatio, 0.92));
          const rawRate = frontFactor * ratioCurve * surplusBoost * overextSpeedMult;
          wave.captureAccum += rawRate;
          tilesAllowance = Math.min(48, Math.floor(wave.captureAccum));
          wave.captureAccum -= tilesAllowance;
        }
      }

      const initialAllowance = tilesAllowance;
      let sumCapX = 0;
      let sumCapY = 0;
      let capturedThisTick = 0;
      let skippedInvalid = 0;

      while (tilesAllowance > 0 && wave.heap.length > 0 && wave.remainingTroops >= 0.8) {
        const node = wave.heap.pop();
        const idx = node.idx;
        // queued ne marque que les cases en file : une case reprise par l'ennemi pourra y revenir
        wave.queued.delete(idx);
        if (owner[idx] !== targetId) {
          if (++skippedInvalid > 200) break;
          continue;
        }

        const tid = terrain[idx];
        if (!isPassableTerrain(tid)) continue;

        const x = idx % width;
        const y = (idx / width) | 0;
        const meta = getTerrainMeta(tid);
        // Neige au cœur de l'hiver, boue de la saison des pluies : la progression coûte plus cher
        const moveCost = meta.moveCost * seasonalMoveMult(state, idx);
        if (countOwnerNeighbors(state, x, y, attacker.id) === 0) {
          if (++skippedInvalid > 200) break;
          continue;
        }
        // Les troupes n'y sont pas encore : le reste de l'élan se porte ailleurs sur le front
        const reachTick = frontReachTick(state, x, y, attacker.id);
        if (reachTick > state._simTick) {
          wave.queued.add(idx);
          outOfReach.push(node);
          if (outOfReach.length >= OUT_OF_REACH_MAX) break;
          continue;
        }

        let tileCost;
        let defenderLoss = 0;
        const garrison = defender ? state.pockets.garrisonAt(defender, idx) : null;
        if (targetId === 0) {
          tileCost = 1.05 * moveCost;
        } else {
          ({ tileCost, defenderLoss } = assaultTile(state, defender, garrison, meta.defense, moveCost, overextCostMult));
        }

        if (wave.remainingTroops < tileCost) {
          if (defender && wave.remainingTroops > 1) {
            garrison.troops -= repelledAssaultLoss(garrison, wave.remainingTroops, meta.defense);
          }
          wave.remainingTroops = 0;
          break;
        }

        wave.remainingTroops -= tileCost;
        if (defender) {
          garrison.troops = Math.max(0, garrison.troops - defenderLoss);
          recordIncomingAttack(state, defender, attacker, x, y);
          onHostileAction(state, attacker, defender, 'capture', toast);
        }

        assignTile(state, idx, x, y, attacker);
        holdTile(state, idx, reachTick);
        if (defender) {
          const heatLvl = computeCombatHeatLevel(wave.remainingTroops, wave.frontWidth);
          state.heat.setClash(idx, packCombatHeat(heatLvl, 5));
        } else {
          state.heat.setFront(idx, 255);
        }
        sumCapX += x;
        sumCapY += y;
        capturedThisTick++;
        anyTileChanged = true;

        captureAdjacentEnclaves(state, attacker, x, y, toast);
        tilesAllowance -= moveCost * (defender ? 1.32 : 0.9);

        if (defender && defender.tileCount <= 0) {
          if (defender.alive) handleElimination(state, defender, attacker, false, toast);
          break;
        }

        const nextDepth = node.depth + 1;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX4[d];
          const ny = y + DY4[d];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (owner[nIdx] !== targetId || wave.queued.has(nIdx)) continue;
          const nTid = terrain[nIdx];
          if (!isPassableTerrain(nTid)) continue;
          if (targetId === 0 && isIceSheet(nTid) && !wave.iceReach) continue;

          wave.queued.add(nIdx);
          wave.heap.push({
            idx: nIdx,
            depth: nextDepth,
            score: scoreFrontierTile(state, nx, ny, nTid, attacker.id, targetId, nextDepth, wave.focusX, wave.focusY, wave.iceReach),
          });
        }
      }

      for (let n = 0; n < outOfReach.length; n++) wave.heap.push(outOfReach[n]);
      outOfReach.length = 0;

      if (capturedThisTick > 0) {
        const avgX = sumCapX / capturedThisTick;
        const avgY = sumCapY / capturedThisTick;
        wave.frontX = wave.frontX * 0.8 + avgX * 0.2;
        wave.frontY = wave.frontY * 0.8 + avgY * 0.2;
        wave.frontWidth = Math.max(6, Math.min(350, wave.heap.length));
      } else if (initialAllowance > 0 && skippedInvalid > 0 && wave.remainingTroops >= 1.5) {
        const refreshed = buildSharedFrontier(
          state,
          attacker,
          targetId,
          wave.frontX,
          wave.frontY,
          wave.onlyComp || 0,
          wave.iceReach
        );
        if (refreshed.count === 0) {
          state.pockets.giveBack(attacker, wave.pocket, wave.remainingTroops);
          attacker.waves.splice(w, 1);
          continue;
        }
        wave.heap = refreshed.heap;
        wave.queued = refreshed.queued;
        wave.frontWidth = refreshed.count;
        wave.frontX = refreshed.midX;
        wave.frontY = refreshed.midY;
      }

      if (wave.remainingTroops < 1.5) attacker.waves.splice(w, 1);
    }
  }

  return anyTileChanged;
}

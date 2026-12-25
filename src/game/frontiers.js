/**
 * Rôle : Notation des tuiles de frontière, file d'assaut initiale d'une vague et son réassort sur son front.
 * Exports : countOwnerNeighbors, scoreFrontierTile, feedWaveFrontier, buildSharedFrontier.
 * Dépendances : src/config/constants.js, src/config/terrain.js, src/core/bit-grid.js, src/core/min-heap.js, front-sectors.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { getTerrainMeta, isIceSheet, isPassableTerrain } from '../config/terrain.js';
import { BitGrid } from '../core/bit-grid.js';
import * as DMath from '../core/det-math.js';
import { MinHeap } from '../core/min-heap.js';
import { getCanonicalSectors } from './front-sectors.js';

// Attrait du but pour une expansion, par case de distance : sur la glace, elle file vers lui au lieu de s'étaler
const LAND_PULL = 0.085;
const ICE_PULL = 0.26;

export function countOwnerNeighbors(state, x, y, entityId) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  let count = 0;
  if (x > 0 && owner[y * width + (x - 1)] === entityId) count++;
  if (x < width - 1 && owner[y * width + (x + 1)] === entityId) count++;
  if (y > 0 && owner[(y - 1) * width + x] === entityId) count++;
  if (y < height - 1 && owner[(y + 1) * width + x] === entityId) count++;
  return count;
}

// iceReach : distance du but au départ d'une expansion admise sur la glace, où la première case glacée vaut une case de terre
export function scoreFrontierTile(state, x, y, tid, attackerId, targetOwnerId, waveDepth, focusX, focusY, iceReach = 0) {
  const meta = getTerrainMeta(tid);
  const friendlyN = countOwnerNeighbors(state, x, y, attackerId);
  const jitter = (((x * 73856093) ^ (y * 19349663) ^ (attackerId * 83492791)) & 63) * 0.012;

  if (targetOwnerId === 0) {
    const reach = focusX >= 0 ? DMath.hypot(x - focusX, y - focusY) : 0;
    const dirBias = isIceSheet(tid) ? iceReach * LAND_PULL + (reach - iceReach) * ICE_PULL : reach * LAND_PULL;
    return waveDepth * 0.4 + meta.moveCost * 2.1 - friendlyN * 1.15 + dirBias + jitter;
  }

  const dirBias = focusX >= 0 ? DMath.hypot(x - focusX, y - focusY) * 0.028 : 0;
  return waveDepth * 0.62 + meta.defense * 2.35 - friendlyN * 1.15 + dirBias + jitter;
}

/**
 * Remet dans la file d'une vague les cases ennemies de son front qui n'y sont pas (reprises par l'ennemi, écartées
 * ou apportées par une fusion) : sans cela, ces cases restaient des trous que l'offensive contournait.
 */
export function feedWaveFrontier(state, wave, attackerId, targetPts) {
  const { width, terrain } = state.map;
  const { heap, queued } = wave;
  const depth = heap.length > 0 ? heap.items[0].depth : 0;
  for (let i = 0; i < targetPts.length; i++) {
    const { x, y } = targetPts[i];
    const idx = y * width + x;
    if (queued.has(idx)) continue;
    queued.add(idx);
    heap.push({
      idx,
      depth,
      score: scoreFrontierTile(state, x, y, terrain[idx], attackerId, wave.targetOwnerId, depth, wave.focusX, wave.focusY, wave.iceReach),
    });
  }
}

// iceReach : 0 pour une expansion qui évite la glace des mers et des lacs, sinon la distance de son but au départ
export function buildSharedFrontier(state, attacker, targetOwnerId, focusX, focusY, onlyComp = 0, iceReach = 0) {
  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;
  const heap = new MinHeap();
  const queued = new BitGrid(width * height);

  if (targetOwnerId !== 0 && focusX >= 0) {
    const defender = state.getEntity(targetOwnerId);
    if (defender && defender.alive) {
      const { sectors, aIsSideA } = getCanonicalSectors(state, attacker, defender);
      if (sectors.length === 0) {
        return { heap, queued, count: 0, midX: attacker.labelX, midY: attacker.labelY };
      }

      let chosenIdx = 0;
      let bestDistSq = Infinity;
      for (let s = 0; s < sectors.length; s++) {
        const pts = aIsSideA ? sectors[s].enemyPoints : sectors[s].points;
        for (let p = 0; p < pts.length; p++) {
          const d2 = DMath.sq(pts[p].x - focusX) + DMath.sq(pts[p].y - focusY);
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            chosenIdx = s;
          }
        }
      }

      const chosen = sectors[chosenIdx];
      const pts = aIsSideA ? chosen.enemyPoints : chosen.points;
      const sectorIndices = [];
      for (let i = 0; i < pts.length; i++) {
        const { x: nx, y: ny } = pts[i];
        const nIdx = ny * width + nx;
        if (queued.has(nIdx) || owner[nIdx] !== targetOwnerId) continue;
        const tid = terrain[nIdx];
        if (!isPassableTerrain(tid)) continue;
        queued.add(nIdx);
        sectorIndices.push(nIdx);
        heap.push({
          idx: nIdx,
          depth: 0,
          score: scoreFrontierTile(state, nx, ny, tid, attacker.id, targetOwnerId, 0, focusX, focusY),
        });
      }

      return { heap, queued, sectorIndices, sectors, aIsSideA, sectorIdx: chosenIdx, count: pts.length, midX: chosen.x, midY: chosen.y };
    }
  }

  const minY = Math.max(0, attacker.minY), maxY = Math.min(height - 1, attacker.maxY);
  const minX = Math.max(0, attacker.minX), maxX = Math.min(width - 1, attacker.maxX);
  let sumFX = 0, sumFY = 0, count = 0;

  for (let y = minY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      const idx = row + x;
      if (owner[idx] !== attacker.id) continue;

      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (queued.has(nIdx) || owner[nIdx] !== targetOwnerId) continue;
        if (targetOwnerId === 0 && onlyComp > 0 && landComponent && landComponent[nIdx] !== onlyComp) {
          continue;
        }
        const tid = terrain[nIdx];
        if (!isPassableTerrain(tid)) continue;
        if (targetOwnerId === 0 && isIceSheet(tid) && iceReach === 0) continue;

        queued.add(nIdx);
        sumFX += nx;
        sumFY += ny;
        count++;
        heap.push({
          idx: nIdx,
          depth: 0,
          score: scoreFrontierTile(state, nx, ny, tid, attacker.id, targetOwnerId, 0, focusX, focusY, iceReach),
        });
      }
    }
  }

  return {
    heap,
    queued,
    count,
    midX: count > 0 ? sumFX / count : attacker.labelX,
    midY: count > 0 ? sumFY / count : attacker.labelY,
  };
}

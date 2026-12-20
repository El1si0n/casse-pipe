/**
 * Rôle : Détection des frontières, notation des tuiles, secteurs (grille 3 px) et appariement de vagues.
 * Exports : countOwnerNeighbors, scoreFrontierTile, computeFrontSectors, getCanonicalSectors, assignWaveToSector, buildSharedFrontier.
 * Dépendances : src/config/constants.js, src/config/terrain.js, src/core/min-heap.js, front-split.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { getTerrainMeta, isPassableTerrain } from '../config/terrain.js';
import { MinHeap } from '../core/min-heap.js';
import { splitLongFront } from './front-split.js';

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

export function scoreFrontierTile(state, x, y, tid, attackerId, targetOwnerId, waveDepth, focusX, focusY) {
  const meta = getTerrainMeta(tid);
  const friendlyN = countOwnerNeighbors(state, x, y, attackerId);
  const jitter = (((x * 73856093) ^ (y * 19349663) ^ (attackerId * 83492791)) & 63) * 0.012;

  if (targetOwnerId === 0) {
    const dirBias = focusX >= 0 ? Math.hypot(x - focusX, y - focusY) * 0.085 : 0;
    return waveDepth * 0.4 + meta.moveCost * 2.1 - friendlyN * 1.15 + dirBias + jitter;
  }

  const dirBias = focusX >= 0 ? Math.hypot(x - focusX, y - focusY) * 0.028 : 0;
  return waveDepth * 0.62 + meta.defense * 2.35 - friendlyN * 1.15 + dirBias + jitter;
}

export function computeFrontSectors(state, a, b, includeEnemyPoints = false) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;

  const ix0 = Math.max(0, Math.max(a.minX, b.minX) - 1);
  const ix1 = Math.min(width - 1, Math.min(a.maxX, b.maxX) + 1);
  const iy0 = Math.max(0, Math.max(a.minY, b.minY) - 1);
  const iy1 = Math.min(height - 1, Math.min(a.maxY, b.maxY) + 1);
  if (ix0 > ix1 || iy0 > iy1) return [];

  // Grille fine 3 px : sépare les vrais fronts multiples tout en pontant les rivières fines
  const CELL = 3;
  // Clé numérique de cellule (décalée de 1 pour les voisins hors carte) : même ordre d'insertion
  // que l'ancienne clé texte, donc mêmes secteurs, sans allouer de chaîne.
  const keyStride = Math.ceil(width / CELL) + 2;
  const cellKey = (cx, cy) => (cy + 1) * keyStride + (cx + 1);
  const cellMap = new Map();
  const seenEnemy = includeEnemyPoints ? new Set() : null;

  for (let y = iy0; y <= iy1; y++) {
    const row = y * width;
    for (let x = ix0; x <= ix1; x++) {
      const idx = row + x;
      if (owner[idx] !== a.id || !isPassableTerrain(terrain[idx])) continue;

      let touchesB = false;
      const localEnemyPts = includeEnemyPoints ? [] : null;

      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (owner[nIdx] === b.id && isPassableTerrain(terrain[nIdx])) {
          touchesB = true;
          if (includeEnemyPoints && !seenEnemy.has(nIdx)) {
            seenEnemy.add(nIdx);
            localEnemyPts.push({ x: nx, y: ny });
          }
        }
      }

      if (!touchesB) continue;

      const cx = (x / CELL) | 0;
      const cy = (y / CELL) | 0;
      const key = cellKey(cx, cy);
      let bucket = cellMap.get(key);
      if (!bucket) {
        bucket = { cx, cy, points: [], enemyPoints: [] };
        cellMap.set(key, bucket);
      }
      bucket.points.push({ x, y });
      if (localEnemyPts) bucket.enemyPoints.push(...localEnemyPts);
    }
  }

  if (cellMap.size === 0) return [];

  const visited = new Set();
  const rawSectors = [];

  for (const [startKey, startBucket] of cellMap.entries()) {
    if (visited.has(startKey)) continue;
    const queue = [startBucket];
    visited.add(startKey);
    const pts = [];
    const ePts = [];

    while (queue.length > 0) {
      const cur = queue.pop();
      for (let i = 0; i < cur.points.length; i++) pts.push(cur.points[i]);
      if (includeEnemyPoints) {
        for (let i = 0; i < cur.enemyPoints.length; i++) ePts.push(cur.enemyPoints[i]);
      }

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nKey = cellKey(cur.cx + dx, cur.cy + dy);
          if (!visited.has(nKey) && cellMap.has(nKey)) {
            visited.add(nKey);
            queue.push(cellMap.get(nKey));
          }
        }
      }
    }

    // Une frontière continue mais très longue ou pliée compte comme plusieurs fronts
    const parts = splitLongFront(pts, ePts);
    for (let p = 0; p < parts.length; p++) {
      const sp = parts[p].pts;
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < sp.length; i++) {
        sumX += sp[i].x;
        sumY += sp[i].y;
      }
      const avgX = sumX / sp.length;
      const avgY = sumY / sp.length;
      let bestPt = sp[0];
      let bestDistSq = Infinity;
      for (let i = 0; i < sp.length; i++) {
        const d2 = (sp[i].x - avgX) ** 2 + (sp[i].y - avgY) ** 2;
        if (d2 < bestDistSq) { bestDistSq = d2; bestPt = sp[i]; }
      }
      rawSectors.push({ x: bestPt.x, y: bestPt.y, count: sp.length, points: sp, enemyPoints: parts[p].ePts });
    }
  }

  rawSectors.sort((s1, s2) => s2.count - s1.count);
  const filtered = rawSectors.filter((s, idx) => idx === 0 || s.count >= 2).slice(0, 8);

  let total = 0;
  for (let i = 0; i < filtered.length; i++) total += filtered[i].count;
  for (let i = 0; i < filtered.length; i++) {
    filtered[i].weight = filtered[i].count / Math.max(1, total);
  }

  return filtered;
}

export function getCanonicalSectors(state, a, b) {
  if (a.id <= b.id) {
    return { sectors: computeFrontSectors(state, a, b, true), aIsSideA: true };
  }
  return { sectors: computeFrontSectors(state, b, a, true), aIsSideA: false };
}

export function assignWaveToSector(wave, sectors, waveIsSideA, mapWidth) {
  if (!sectors || sectors.length === 0) return -1;
  if (sectors.length === 1) return 0;

  if (wave.queued && mapWidth > 0) {
    let bestIdx = -1;
    let bestOverlap = 0;
    for (let s = 0; s < sectors.length; s++) {
      const targetPts = waveIsSideA ? sectors[s].enemyPoints : sectors[s].points;
      let overlap = 0;
      for (let p = 0; p < targetPts.length; p++) {
        if (wave.queued[targetPts[p].y * mapWidth + targetPts[p].x]) overlap++;
      }
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestIdx = s;
      }
    }
    if (bestIdx >= 0) return bestIdx;
  }

  let bestIdx = 0;
  let bestD2 = Infinity;
  const fx = wave.frontX;
  const fy = wave.frontY;
  for (let s = 0; s < sectors.length; s++) {
    const pts = sectors[s].points;
    for (let p = 0; p < pts.length; p++) {
      const d2 = (pts[p].x - fx) ** 2 + (pts[p].y - fy) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = s;
      }
    }
  }
  return bestIdx;
}

export function buildSharedFrontier(state, attacker, targetOwnerId, focusX, focusY, onlyComp = 0) {
  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;
  const heap = new MinHeap();
  const queued = new Uint8Array(width * height);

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
          const d2 = (pts[p].x - focusX) ** 2 + (pts[p].y - focusY) ** 2;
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
        if (queued[nIdx] || owner[nIdx] !== targetOwnerId) continue;
        const tid = terrain[nIdx];
        if (!isPassableTerrain(tid)) continue;
        queued[nIdx] = 1;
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
        if (queued[nIdx] || owner[nIdx] !== targetOwnerId) continue;
        if (targetOwnerId === 0 && onlyComp > 0 && landComponent && landComponent[nIdx] !== onlyComp) {
          continue;
        }
        const tid = terrain[nIdx];
        if (!isPassableTerrain(tid)) continue;

        queued[nIdx] = 1;
        sumFX += nx;
        sumFY += ny;
        count++;
        heap.push({
          idx: nIdx,
          depth: 0,
          score: scoreFrontierTile(state, nx, ny, tid, attacker.id, targetOwnerId, 0, focusX, focusY),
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

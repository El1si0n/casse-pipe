/**
 * Rôle : Recherche des côtes d'embarquement et de débarquement accessibles via un bassin océanique donné.
 * Exports : collectDepartureCoasts, findLandingCoast.
 * Dépendances : src/config/constants.js, src/config/terrain.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { isNavigableOcean, isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';

/**
 * Côtes d'embarquement candidates de l'attaquant, regroupées par cellule navale 3×3 de leur mer.
 * Chaque cellule garde la côte la plus proche (vol d'oiseau) du point visé, simple départage local.
 */
export function collectDepartureCoasts(navGrid, attacker, targetX, targetY, ownerGrid, requiredOceanComp) {
  const { width, height, terrain } = navGrid.map;
  const minY = Math.max(0, attacker.minY);
  const maxY = Math.min(height - 1, attacker.maxY);
  const minX = Math.max(0, attacker.minX);
  const maxX = Math.min(width - 1, attacker.maxX);
  const byCell = new Map();

  for (let y = minY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      if (ownerGrid[row + x] !== attacker.id) continue;

      let seaX = -1;
      let seaY = -1;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        if (!isNavigableOcean(terrain[ny * width + nx])) continue;
        if (requiredOceanComp && navGrid.getOceanComponentAt(nx, ny) !== requiredOceanComp) continue;
        seaX = nx;
        seaY = ny;
        break;
      }
      if (seaX === -1) continue;

      const cell = navGrid.nearestNavCell(seaX, seaY);
      if (cell === -1) continue;
      const d2 = DMath.sq(x - targetX) + DMath.sq(y - targetY);
      const prev = byCell.get(cell);
      if (!prev || d2 < prev.d2) byCell.set(cell, { landX: x, landY: y, seaX, seaY, d2 });
    }
  }
  return byCell;
}

export function findLandingCoast(
  navGrid,
  targetX,
  targetY,
  targetOwnerId,
  ownerGrid,
  allowedOceanComps,
  fromX,
  fromY,
  targetEntity = null
) {
  const { width, height, terrain, landComponent } = navGrid.map;
  if (allowedOceanComps.size === 0) return null;

  const startIdx = targetY * width + targetX;
  const targetComp = landComponent ? landComponent[startIdx] : 0;

  navGrid._landStamp++;
  if (navGrid._landStamp >= 0xfffffff0) {
    navGrid._landVisit.fill(0);
    navGrid._landStamp = 1;
  }
  const stamp = navGrid._landStamp;
  const visit = navGrid._landVisit;

  const queue = [startIdx];
  visit[startIdx] = stamp;
  let head = 0;
  let best = null;
  let bestScore = Infinity;
  let firstCoastDist = Infinity;

  while (head < queue.length && head < 12000) {
    const cur = queue[head++];
    const x = cur % width;
    const y = (cur / width) | 0;
    const distToClick = DMath.hypot(x - targetX, y - targetY);
    if (best && distToClick > firstCoastDist + 14) break;

    if (ownerGrid[cur] === targetOwnerId) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        if (!isNavigableOcean(terrain[ny * width + nx])) continue;
        const comp = navGrid.getOceanComponentAt(nx, ny);
        if (!allowedOceanComps.has(comp)) continue;

        if (distToClick < firstCoastDist) firstCoastDist = distToClick;
        const score = distToClick + DMath.hypot(x - fromX, y - fromY) * 0.05;
        if (score < bestScore) {
          bestScore = score;
          best = { landX: x, landY: y, seaX: nx, seaY: ny, oceanComp: comp };
        }
        break;
      }
    }

    if (distToClick > 74) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visit[nIdx] === stamp || !isPassableTerrain(terrain[nIdx])) continue;
      if (targetComp > 0 && landComponent[nIdx] !== targetComp) continue;
      if (ownerGrid[nIdx] !== targetOwnerId) continue;
      visit[nIdx] = stamp;
      queue.push(nIdx);
    }
  }

  if (best) return best;

  if (targetOwnerId !== 0 && targetEntity && targetEntity.alive) {
    const minY = Math.max(0, targetEntity.minY);
    const maxY = Math.min(height - 1, targetEntity.maxY);
    const minX = Math.max(0, targetEntity.minX);
    const maxX = Math.min(width - 1, targetEntity.maxX);

    for (let y = minY; y <= maxY; y++) {
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        if (ownerGrid[row + x] !== targetOwnerId) continue;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX4[d];
          const ny = y + DY4[d];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          if (!isNavigableOcean(terrain[ny * width + nx])) continue;
          const comp = navGrid.getOceanComponentAt(nx, ny);
          if (!allowedOceanComps.has(comp)) continue;

          const score = DMath.hypot(x - targetX, y - targetY) + DMath.hypot(x - fromX, y - fromY) * 0.08;
          if (score < bestScore) {
            bestScore = score;
            best = { landX: x, landY: y, seaX: nx, seaY: ny, oceanComp: comp };
          }
          break;
        }
      }
    }
  }

  return best;
}

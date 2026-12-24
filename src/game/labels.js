/**
 * Rôle : Calcul du centre visuel des pays (pôle d'inaccessibilité) pour un placement propre des labels.
 * Exports : recomputeLabelAnchor, refreshDirtyLabels.
 * Dépendances : src/core/det-math.js.
 */

import * as DMath from '../core/det-math.js';

const COMPASS_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

export function recomputeLabelAnchor(state, ent) {
  if (!ent.alive || ent.tileCount === 0) return;
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const id = ent.id;

  const minX = Math.max(0, ent.minX);
  const maxX = Math.min(width - 1, ent.maxX);
  const minY = Math.max(0, ent.minY);
  const maxY = Math.min(height - 1, ent.maxY);
  const span = Math.max(1, maxX - minX, maxY - minY);
  const step = Math.max(2, Math.floor(span / 18));
  const maxRay = Math.max(12, Math.min(64, Math.ceil(span * 0.5)));

  let bestX = ent.labelX;
  let bestY = ent.labelY;
  let bestScore = -Infinity;

  const evalCandidate = (cx, cy) => {
    if (cx < 0 || cx >= width || cy < 0 || cy >= height) return;
    if (owner[cy * width + cx] !== id) return;

    let minClear = maxRay;
    for (let d = 0; d < 8; d++) {
      const dx = COMPASS_DIRS[d][0];
      const dy = COMPASS_DIRS[d][1];
      const isDiag = dx !== 0 && dy !== 0;
      const limit = isDiag ? Math.floor(minClear * 0.72) : minClear;
      let dist = 0;
      let px = cx + dx;
      let py = cy + dy;
      while (
        dist < limit &&
        px >= 0 &&
        px < width &&
        py >= 0 &&
        py < height &&
        owner[py * width + px] === id
      ) {
        dist++;
        px += dx;
        py += dy;
      }
      const effective = isDiag ? dist * 1.414 : dist;
      if (effective < minClear) {
        minClear = effective;
        if (minClear <= bestScore - 1) return;
      }
    }

    const distToCentroid = DMath.hypot(cx - ent.centerX, cy - ent.centerY) / Math.max(1, span);
    const score = minClear - distToCentroid * 1.4;
    if (score > bestScore) {
      bestScore = score;
      bestX = cx;
      bestY = cy;
    }
  };

  evalCandidate(Math.round(ent.centerX), Math.round(ent.centerY));

  for (let y = minY; y <= maxY; y += step) {
    const row = y * width;
    for (let x = minX; x <= maxX; x += step) {
      if (owner[row + x] === id) {
        evalCandidate(x, y);
      }
    }
  }

  // Rien trouvé : les quelques cases restantes sont passées entre les mailles d'une étendue devenue trop large. On les parcourt
  // toutes, sans quoi le nom resterait sur des terres perdues, et on resserre l'étendue
  if (bestScore < 0) {
    ent.minX = width;
    ent.maxX = 0;
    ent.minY = height;
    ent.maxY = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (owner[y * width + x] !== id) continue;
        if (x < ent.minX) ent.minX = x;
        if (x > ent.maxX) ent.maxX = x;
        if (y < ent.minY) ent.minY = y;
        if (y > ent.maxY) ent.maxY = y;
        evalCandidate(x, y);
      }
    }
  }

  if (bestScore > -Infinity) {
    ent.labelX = bestX;
    ent.labelY = bestY;
  }
  ent.labelDirty = false;
}

export function refreshDirtyLabels(state) {
  if (state._simTick % 12 !== 0) return;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (ent.alive && ent.labelDirty) {
      recomputeLabelAnchor(state, ent);
    }
  }
}

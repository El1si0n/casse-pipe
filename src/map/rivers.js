/**
 * Rôle : Mise en forme des cours d'eau : largeur selon le débit (1 à 3 px), grands fleuves de 3 px convertis en eau navigable, et deltas.
 * Exports : DELTA_LIMITS, shapeRiverCourses.
 * Dépendances : src/config/constants.js, det-math.js.
 */

import { HYDRO_DX8, HYDRO_DY8, SEA_LEVEL } from '../config/constants.js';
import * as DMath from '../core/det-math.js';

// Nombre maximal de deltas par archétype (côtes basses et grands fleuves seulement)
export const DELTA_LIMITS = { continents: 3, pangea: 4, archipelago: 1, fjords: 1 };
const WIDE_FLOW = 4;
const MAJOR_FLOW = 12;
const DELTA_FLOW = 5;

function isLand(elevation, idx) {
  return elevation[idx] > SEA_LEVEL;
}

// Élargit perpendiculairement au sens d'écoulement : 2 px au-delà de 4× le seuil de rivière, 3 px au-delà de 12×.
// Les tronçons de 3 px deviennent de l'eau (fleuveMask, aussi marqués lakeMask pour le climat) : navigables et non capturables comme les lacs.
function widenRivers({ width, height, elevation, flow, parent, riverMask, lakeMask, fleuveMask, riverThresh }) {
  const size = width * height;
  const extra = [];
  const water = [];
  for (let idx = 0; idx < size; idx++) {
    if (!riverMask[idx]) continue;
    const f = flow[idx];
    const p = parent[idx];
    if (f < riverThresh * WIDE_FLOW || p < 0 || elevation[idx] > 0.62) continue;
    const x = idx % width;
    const y = (idx / width) | 0;
    const dx = (p % width) - x;
    const dy = ((p / width) | 0) - y;
    const major = f >= riverThresh * MAJOR_FLOW;
    const sides = major ? [1, -1] : [1];
    if (major) {
      water.push(idx);
      // Pixel de liaison sur les diagonales pour garder le chenal connexe en 4 voisins
      if (dx !== 0 && dy !== 0) water.push(y * width + x + dx);
    }
    for (const s of sides) {
      const nx = x - dy * s;
      const ny = y + dx * s;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const n = ny * width + nx;
      if (isLand(elevation, n)) {
        extra.push(n);
        if (major) water.push(n);
      }
    }
  }
  for (const n of extra) riverMask[n] = 1;
  for (const n of water) if (isLand(elevation, n)) { lakeMask[n] = 1; fleuveMask[n] = 1; }
}

// Remonte le fleuve depuis l'embouchure en suivant l'affluent au plus fort débit
function traceUpstream({ width, height, flow, parent, riverMask }, mouth, steps) {
  let cur = mouth;
  for (let s = 0; s < steps; s++) {
    const cx = cur % width;
    const cy = (cur / width) | 0;
    let best = -1;
    let bestFlow = 0;
    for (let d = 0; d < 8; d++) {
      const vx = cx + HYDRO_DX8[d];
      const vy = cy + HYDRO_DY8[d];
      if (vx < 0 || vx >= width || vy < 0 || vy >= height) continue;
      const v = vy * width + vx;
      if (parent[v] === cur && riverMask[v] && flow[v] > bestFlow) {
        bestFlow = flow[v];
        best = v;
      }
    }
    if (best < 0) break;
    cur = best;
  }
  return cur;
}

function buildDelta(ctx, mouth, f) {
  const { width, height, elevation, riverMask, deltaMask, riverThresh, detailNoise } = ctx;
  const len = Math.max(10, Math.min(24, Math.round(Math.sqrt(f / riverThresh) * 5)));
  const apex = traceUpstream(ctx, mouth, len);
  const ax = apex % width;
  const ay = (apex / width) | 0;
  const mx = mouth % width;
  const my = (mouth / width) | 0;
  const span = DMath.hypot(mx - ax, my - ay);
  if (span < 6) return;
  const dir = DMath.atan2(my - ay, mx - ax);

  // Bras divergents qui serpentent jusqu'à la mer
  const arms = f >= riverThresh * MAJOR_FLOW ? [-0.46, 0.4] : [0.38];
  for (const off of arms) {
    let px = ax + 0.5;
    let py = ay + 0.5;
    for (let s = 0; s < span * 1.8; s++) {
      const wobble = detailNoise(px * 0.21 + off * 9, py * 0.21) * 0.5;
      const ang = dir + off * Math.min(1, s / 6) + wobble;
      px += DMath.cos(ang);
      py += DMath.sin(ang);
      const ix = px | 0;
      const iy = py | 0;
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) break;
      const idx = iy * width + ix;
      if (!isLand(elevation, idx)) break;
      riverMask[idx] = 1;
    }
  }

  // Zone humide en éventail entre les bras
  const reach = span * 1.25;
  const r = Math.ceil(reach);
  for (let oy = -r; oy <= r; oy++) {
    const y = ay + oy;
    if (y < 0 || y >= height) continue;
    for (let ox = -r; ox <= r; ox++) {
      const x = ax + ox;
      if (x < 0 || x >= width) continue;
      const dist = DMath.hypot(ox, oy);
      if (dist > reach || dist < 2) continue;
      let da = DMath.atan2(oy, ox) - dir;
      da = DMath.atan2(DMath.sin(da), DMath.cos(da));
      if (Math.abs(da) > 0.62) continue;
      const idx = y * width + x;
      if (isLand(elevation, idx) && elevation[idx] < SEA_LEVEL + 0.045) deltaMask[idx] = 1;
    }
  }
}

export function shapeRiverCourses(ctx) {
  const { width, height, archetype, elevation, flow, parent, riverMask, riverThresh } = ctx;
  widenRivers(ctx);

  // Embouchures des grands fleuves sur côte basse, les plus puissantes d'abord, bien espacées
  const mouths = [];
  const size = width * height;
  for (let idx = 0; idx < size; idx++) {
    const p = parent[idx];
    if (!riverMask[idx] || p < 0 || isLand(elevation, p)) continue;
    if (flow[idx] < riverThresh * DELTA_FLOW || elevation[idx] > SEA_LEVEL + 0.03) continue;
    mouths.push(idx);
  }
  mouths.sort((a, b) => flow[b] - flow[a] || a - b);
  const maxDeltas = DELTA_LIMITS[archetype] ?? 2;
  const minGap = Math.min(width, height) * 0.15;
  const placed = [];
  for (const m of mouths) {
    if (placed.length >= maxDeltas) break;
    const x = m % width;
    const y = (m / width) | 0;
    if (placed.some((q) => DMath.hypot(q.x - x, q.y - y) < minGap)) continue;
    placed.push({ x, y });
    buildDelta(ctx, m, flow[m]);
  }
  return placed.length;
}

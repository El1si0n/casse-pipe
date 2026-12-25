/**
 * Rôle : Érosion : profil d'équilibre des cours d'eau (vallées, gorges, fonds alluviaux), vallées noyées en fjords (froid, chenaux arrondis sur le type Fjords) ou rias.
 * Exports : erodeTerrain.
 * Dépendances : src/config/constants.js, src/core/min-heap.js, src/core/noise.js, climate.js, det-math.js.
 */

import { HYDRO_DX8, HYDRO_DY8, SEA_LEVEL } from '../config/constants.js';
import * as DMath from '../core/det-math.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { smoothstep } from '../core/noise.js';
import { buildLatitudeBand, latitudeOf } from './climate.js';

// Pente maximale d'un cours d'eau : SLOPE_BASE / débit^SLOPE_EXP (par demi-pixel). Gros débit = vallée plate.
const SLOPE_BASE = 0.14;
const SLOPE_EXP = 0.5;
const MAX_CARVE = 0.12;
const LAND_FLOOR = SEA_LEVEL + 0.002;
// Vallées noyées : longueur maximale (demi-pixels) et débit minimal pour un fjord ou une ria
const FJORD_REACH = 26;
const RIA_REACH = 7;
const DROWN_FLOW = 40;
const MIN_REACH = 4;
const DROWNED_DEPTH = SEA_LEVEL - 0.02;

// Bras de mer continus : là où une vallée noyée avance en diagonale, la plus basse des deux cases du coin est noyée avec elle
function joinDiagonals(drown, { w, elev, sea, parent, order, orderLen }) {
  const joined = drown.slice();
  for (let k = 0; k < orderLen; k++) {
    const v = order[k];
    if (!drown[v]) continue;
    const p = parent[v];
    const dx = (p % w) - (v % w);
    const dy = ((p / w) | 0) - ((v / w) | 0);
    if (dx === 0 || dy === 0) continue;
    const a = v + dx;
    const b = v + dy * w;
    if (!sea[a] && !sea[b]) joined[elev[a] <= elev[b] ? a : b] = 1;
  }
  return joined;
}

// Vallées glaciaires et fluviales envahies par la mer : fjords sous les hautes latitudes montagneuses, rias ailleurs
function markDrownedValleys({ w, h, height, elev, sea, parent, order, orderLen, flow, band, archetype }) {
  const steps = new Uint16Array(w * h);
  const maxUp = Float32Array.from(elev);
  for (let k = orderLen - 1; k >= 0; k--) {
    const v = order[k];
    const p = parent[v];
    if (p >= 0 && maxUp[v] > maxUp[p]) maxUp[p] = maxUp[v];
  }
  const drown = new Uint8Array(w * h);
  const riaGain = archetype === 'archipelago' ? 0.5 : 1;
  for (let k = 0; k < orderLen; k++) {
    const v = order[k];
    const p = parent[v];
    if (sea[v] || p < 0) continue;
    steps[v] = sea[p] ? 1 : steps[p] + 1;
    if (flow[v] < DROWN_FLOW || (!sea[p] && !drown[p])) continue;
    const lat = latitudeOf(((v / w) | 0) * 2 / height, band);
    const relief = smoothstep(SEA_LEVEL + 0.08, SEA_LEVEL + 0.3, maxUp[v]);
    const glacial = smoothstep(0.52, 0.7, lat) * relief;
    const ria = (1 - smoothstep(0.5, 0.62, lat)) * smoothstep(0.2, 0.32, lat) * relief * riaGain;
    const reach = Math.max(glacial * FJORD_REACH, ria * RIA_REACH) * Math.min(1, Math.sqrt(flow[v] / 90));
    if (reach >= MIN_REACH && steps[v] <= reach) drown[v] = 1;
  }
  // Le type Fjords trace ses chenaux à la pleine résolution (traceFjords) : rien à raccorder ici
  return { drown: archetype !== 'fjords' ? joinDiagonals(drown, { w, elev, sea, parent, order, orderLen }) : drown, steps };
}

/**
 * Fjords à la pleine résolution : chaque vallée noyée devient un chenal arrondi, plus large vers la mer et sous un gros débit.
 * Le tracé passe par la moyenne d'une case et de ses deux suivantes en aval, ce qui efface les marches de la demi-résolution.
 */
function traceFjords({ width, height, w, drown, steps, sea, parent, order, orderLen, flow }) {
  const wet = new Uint8Array(width * height);
  const next = (v) => (sea[v] || parent[v] < 0 ? v : parent[v]);
  const bedX = (v) => (((v % w) + (next(v) % w) + (next(next(v)) % w)) * 2) / 3 + 0.5;
  const bedY = (v) => ((((v / w) | 0) + ((next(v) / w) | 0) + ((next(next(v)) / w) | 0)) * 2) / 3 + 0.5;
  const flood = (cx, cy, r) => {
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(height - 1, cy + r); y++) {
      for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(width - 1, cx + r); x++) {
        if (DMath.sq(x - cx) + DMath.sq(y - cy) <= r * r) wet[y * width + x] = 1;
      }
    }
  };
  for (let k = 0; k < orderLen; k++) {
    const v = order[k];
    if (!drown[v]) continue;
    const r = 1.1 + 1.6 * Math.min(1, Math.sqrt(flow[v] / 900)) + Math.max(0, 1 - steps[v] / FJORD_REACH);
    const p = parent[v];
    const [x0, y0, x1, y1] = [bedX(v), bedY(v), bedX(p), bedY(p)];
    for (let s = 0; s < 3; s++) flood(x0 + ((x1 - x0) * s) / 3, y0 + ((y1 - y0) * s) / 3, r);
  }
  return wet;
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < w) { acc += src[y * w + xx]; n++; }
      }
      tmp[y * w + x] = acc / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < h) { acc += tmp[yy * w + x]; n++; }
      }
      out[y * w + x] = acc / n;
    }
  }
  return out;
}

export function erodeTerrain({ width, height, elevation, seedNum, archetype }) {
  const w = (width + 1) >> 1;
  const h = (height + 1) >> 1;
  const size = w * h;
  const elev = new Float32Array(size);
  const sea = new Uint8Array(size);

  // Demi-résolution : moyenne 2×2 ; une case touchant la mer est de la mer (les fleuves atteignent la côte)
  for (let hy = 0; hy < h; hy++) {
    for (let hx = 0; hx < w; hx++) {
      let acc = 0;
      let n = 0;
      let wet = 0;
      for (let oy = 0; oy < 2; oy++) {
        const y = hy * 2 + oy;
        if (y >= height) continue;
        for (let ox = 0; ox < 2; ox++) {
          const x = hx * 2 + ox;
          if (x >= width) continue;
          const e = elevation[y * width + x];
          acc += e;
          n++;
          if (e <= SEA_LEVEL) wet = 1;
        }
      }
      const i = hy * w + hx;
      elev[i] = acc / n;
      sea[i] = wet;
    }
  }

  // Priority-Flood depuis la mer et les bords : arbre d'écoulement (parent) et ordre amont
  const filled = Float32Array.from(elev);
  const parent = new Int32Array(size).fill(-1);
  const visited = new Uint8Array(size);
  const order = new Int32Array(size);
  const heap = new TypedMinHeap(size);
  let orderLen = 0;
  for (let hy = 0; hy < h; hy++) {
    for (let hx = 0; hx < w; hx++) {
      const i = hy * w + hx;
      if (sea[i] || hx === 0 || hy === 0 || hx === w - 1 || hy === h - 1) {
        visited[i] = 1;
        heap.push(i, sea[i] ? SEA_LEVEL : filled[i]);
      }
    }
  }
  while (heap.size > 0) {
    const u = heap.pop();
    const ux = u % w;
    const uy = (u / w) | 0;
    for (let d = 0; d < 8; d++) {
      const vx = ux + HYDRO_DX8[d];
      const vy = uy + HYDRO_DY8[d];
      if (vx < 0 || vx >= w || vy < 0 || vy >= h) continue;
      const v = vy * w + vx;
      if (visited[v]) continue;
      visited[v] = 1;
      parent[v] = u;
      order[orderLen++] = v;
      if (filled[v] < filled[u] + 0.00005) filled[v] = filled[u] + 0.00005;
      heap.push(v, filled[v]);
    }
  }

  const flow = new Float32Array(size).fill(1);
  for (let k = orderLen - 1; k >= 0; k--) {
    const v = order[k];
    const p = parent[v];
    if (p >= 0 && !sea[p]) flow[p] += flow[v];
  }

  // Profil d'équilibre : de l'aval vers l'amont, chaque case ne dépasse pas l'aval plus la pente permise par son débit
  const graded = Float32Array.from(elev);
  for (let k = 0; k < orderLen; k++) {
    const v = order[k];
    if (sea[v]) continue;
    const p = parent[v];
    if (p < 0) continue;
    const base = sea[p] ? SEA_LEVEL : graded[p];
    const step = (p % w !== v % w) && ((p / w) | 0) !== ((v / w) | 0) ? 1.4142 : 1;
    const limit = base + (SLOPE_BASE / DMath.pow(flow[v], SLOPE_EXP)) * step;
    if (graded[v] > limit) graded[v] = limit;
  }

  const { drown, steps } = markDrownedValleys({
    w, h, height, elev, sea, parent, order, orderLen, flow, archetype, band: buildLatitudeBand(seedNum, archetype),
  });

  const fjords = archetype === 'fjords'
    ? traceFjords({ width, height, w, drown, steps, sea, parent, order, orderLen, flow })
    : null;

  // Entaille élargie en vallée (flancs en pente douce), plafonnée
  const carve = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    if (!sea[i]) carve[i] = Math.min(MAX_CARVE, elev[i] - graded[i]);
  }
  const wide = boxBlur(carve, w, h, 1);
  for (let i = 0; i < size; i++) carve[i] = Math.max(carve[i], wide[i] * 0.6);

  // Report plein résolution (bilinéaire), terres maintenues au-dessus de la mer
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h - 1.001, y * 0.5);
    const iy = fy | 0;
    const ty = fy - iy;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const e = elevation[idx];
      if (e <= SEA_LEVEL) continue;
      if (fjords ? fjords[idx] : drown[(y >> 1) * w + (x >> 1)]) {
        elevation[idx] = DROWNED_DEPTH;
        continue;
      }
      const fx = Math.min(w - 1.001, x * 0.5);
      const ix = fx | 0;
      const tx = fx - ix;
      const r0 = iy * w + ix;
      const r1 = r0 + w;
      const a = carve[r0] + (carve[r0 + 1] - carve[r0]) * tx;
      const b = carve[r1] + (carve[r1 + 1] - carve[r1]) * tx;
      const c = a + (b - a) * ty;
      if (c > 0) elevation[idx] = Math.max(LAND_FLOOR, e - c);
    }
  }
}

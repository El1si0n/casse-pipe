/**
 * Rôle : Synthèse du champ terrestre de base (déformation multi-échelle, lobes, tranchées et côtes fractales).
 * Exports : synthesizeBaseLand.
 * Dépendances : src/core/noise.js.
 */

import { clamp01, fbm, ridgedFbm, smoothstep } from '../core/noise.js';

const COAST_PROFILES = {
  continents: {
    coarseGain: 1.24,
    mesoFreq: 7.4,
    mesoAmp: 0.022,
    fineAmp: 0.0056,
    wallAmp: 0.008,
    fbmFreq: 4.5,
    fbmGain: 0.56,
    fbmWeight: 0.31,
    ridgeFreq: 6.8,
    ridgeGain: 0.52,
    ridgeWeight: 0.14,
    plateWeight: 0.65,
  },
  pangea: {
    coarseGain: 1.26,
    mesoFreq: 7.6,
    mesoAmp: 0.023,
    fineAmp: 0.0058,
    wallAmp: 0.0085,
    fbmFreq: 4.7,
    fbmGain: 0.56,
    fbmWeight: 0.31,
    ridgeFreq: 7.1,
    ridgeGain: 0.53,
    ridgeWeight: 0.15,
    plateWeight: 0.64,
  },
  archipelago: {
    coarseGain: 1.42,
    mesoFreq: 9.4,
    mesoAmp: 0.025,
    fineAmp: 0.0068,
    wallAmp: 0.0075,
    fbmFreq: 5.2,
    fbmGain: 0.57,
    fbmWeight: 0.34,
    ridgeFreq: 7.6,
    ridgeGain: 0.54,
    ridgeWeight: 0.19,
    plateWeight: 0.64,
  },
  fjords: {
    coarseGain: 1.32,
    mesoFreq: 8.6,
    mesoAmp: 0.027,
    fineAmp: 0.0075,
    wallAmp: 0.0075,
    fbmFreq: 5.6,
    fbmGain: 0.58,
    fbmWeight: 0.32,
    ridgeFreq: 8.8,
    ridgeGain: 0.55,
    ridgeWeight: 0.22,
    plateWeight: 0.62,
  },
};

const GRID_MIN = -0.25;
const GRID_MAX = 1.25;
const GRID_N = 16;
const GRID_INV = GRID_N / (GRID_MAX - GRID_MIN);

function buildSpatialGrid(items) {
  const cells = new Array(GRID_N * GRID_N);
  for (let i = 0; i < cells.length; i++) cells[i] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const gx0 = Math.max(0, Math.min(GRID_N - 1, Math.floor((it.minX - GRID_MIN) * GRID_INV)));
    const gx1 = Math.max(0, Math.min(GRID_N - 1, Math.floor((it.maxX - GRID_MIN) * GRID_INV)));
    const gy0 = Math.max(0, Math.min(GRID_N - 1, Math.floor((it.minY - GRID_MIN) * GRID_INV)));
    const gy1 = Math.max(0, Math.min(GRID_N - 1, Math.floor((it.maxY - GRID_MIN) * GRID_INV)));
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * GRID_N;
      for (let gx = gx0; gx <= gx1; gx++) {
        cells[row + gx].push(it);
      }
    }
  }
  return cells;
}

function getGridCell(grid, fallback, px, py) {
  if (px < GRID_MIN || px >= GRID_MAX || py < GRID_MIN || py >= GRID_MAX) return fallback;
  const gx = ((px - GRID_MIN) * GRID_INV) | 0;
  const gy = ((py - GRID_MIN) * GRID_INV) | 0;
  return grid[gy * GRID_N + gx];
}

function evalLobes(lobes, pnx, pny) {
  let plate = 0;
  for (let i = 0; i < lobes.length; i++) {
    const l = lobes[i];
    if (pnx < l.minX || pnx > l.maxX || pny < l.minY || pny > l.maxY) continue;
    const dx = pnx - l.x;
    const dy = pny - l.y;
    const rx = (dx * l.cosA + dy * l.sinA) * l.invRx;
    const ry = (-dx * l.sinA + dy * l.cosA) * l.invRy;
    const d2 = rx * rx + ry * ry;
    if (d2 < 1.35) {
      const t = 1 - d2 * 0.74074074;
      const val = t * Math.sqrt(t) * l.strength;
      if (val > plate) plate = val;
    }
  }
  return plate;
}

function evalTrenches(bays, jx, jy) {
  let carve = 0;
  for (let i = 0; i < bays.length; i++) {
    const b = bays[i];
    if (jx < b.minX || jx > b.maxX || jy < b.minY || jy > b.maxY) continue;
    let t = ((jx - b.x1) * b.vx + (jy - b.y1) * b.vy) * b.invLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = jx - (b.x1 + t * b.vx);
    const dy = jy - (b.y1 + t * b.vy);
    const outerW = b.outerW1 + (b.outerW2 - b.outerW1) * t;
    const dSq = dx * dx + dy * dy;
    if (dSq < outerW * outerW) {
      const innerW = b.innerW1 + (b.innerW2 - b.innerW1) * t;
      const d = Math.sqrt(dSq);
      const c = (1 - smoothstep(innerW, outerW, d)) * b.depth;
      if (c > carve) carve = c;
    }
  }
  return carve;
}

export function synthesizeBaseLand({
  width,
  height,
  aspect,
  archetype,
  primitives,
  halfFields,
  noises,
}) {
  const { lobes, bays } = primitives;
  const { halfWarpX, halfWarpY, sampleHalf } = halfFields;
  const { warpXNoise, warpYNoise, coastNoise, ridgeNoise, detailNoise } = noises;
  const profile = COAST_PROFILES[archetype] || COAST_PROFILES.continents;

  const size = width * height;
  const invW = 1 / width;
  const invH = 1 / height;
  const baseLandArr = new Float32Array(size);
  const pnxArr = new Float32Array(size);
  const pnyArr = new Float32Array(size);
  const lobeGrid = lobes.length > 10 ? buildSpatialGrid(lobes) : null;
  const bayGrid = bays.length > 10 ? buildSpatialGrid(bays) : null;
  const bayLen = bays.length;

  const ridgeOx = archetype === 'fjords' ? 6.4 : 3.1;
  const ridgeOy = archetype === 'fjords' ? -3.8 : -4.7;

  for (let y = 0; y < height; y++) {
    const ny = y * invH;
    const edgeY = ny < 1 - ny ? ny : 1 - ny;
    const row = y * width;

    for (let x = 0; x < width; x++) {
      const nx = x * invW;
      const edgeX = nx < 1 - nx ? nx : 1 - nx;
      const idx = row + x;

      const inX = (nx - 0.08) / 0.84;
      const inY = (ny - 0.09) / 0.82;
      const wx = sampleHalf(halfWarpX, x, y);
      const wy = sampleHalf(halfWarpY, x, y);

      let edgeMask = 0;
      if (edgeX > 0.016 && edgeY > 0.02) {
        if (edgeX > 0.27 && edgeY > 0.28) {
          edgeMask = 1;
        } else {
          // Pure noise-warped border fade (clamped jitter keeps >=1.6% ocean rim without straight cuts)
          const rawJx = wx * 1.15 + detailNoise(nx * 9.5 + 3.7, ny * 9.5 - 2.1) * 0.024;
          const rawJy = wy * 1.15 + detailNoise(nx * 9.5 - 5.3, ny * 9.5 + 6.4) * 0.024;
          const jx = rawJx < -0.056 ? -0.056 : rawJx > 0.056 ? 0.056 : rawJx;
          const jy = rawJy < -0.056 ? -0.056 : rawJy > 0.056 ? 0.056 : rawJy;
          edgeMask = smoothstep(0.076, 0.22, edgeY + jy) * smoothstep(0.072, 0.21, edgeX + jx);
        }
      }

      if (edgeMask <= 0.001) {
        pnxArr[idx] = inX + wx;
        pnyArr[idx] = inY + wy;
        baseLandArr[idx] = 0;
        continue;
      }

      // Multi-scale domain warp to sculpt angular peninsulas, bays and capes
      const sx0 = inX * aspect;
      const sy0 = inY;
      const mwx =
        fbm(warpXNoise, sx0 * profile.mesoFreq + 4.3, sy0 * profile.mesoFreq - 2.1, 2, 2.15, 0.55) *
        profile.mesoAmp;
      const mwy =
        fbm(warpYNoise, sx0 * profile.mesoFreq - 6.7, sy0 * profile.mesoFreq + 5.2, 2, 2.15, 0.55) *
        profile.mesoAmp;
      const fwx = detailNoise(sx0 * 23 + 11.4, sy0 * 23 - 7.8) * profile.fineAmp;
      const fwy = detailNoise(sx0 * 23 - 9.1, sy0 * 23 + 14.3) * profile.fineAmp;

      const pnx = inX + wx * profile.coarseGain + mwx + fwx;
      const pny = inY + wy * profile.coarseGain + mwy + fwy;
      pnxArr[idx] = pnx;
      pnyArr[idx] = pny;

      const plateLobes = lobeGrid ? getGridCell(lobeGrid, lobes, pnx, pny) : lobes;
      const plate = plateLobes.length > 0 ? evalLobes(plateLobes, pnx, pny) : 0;
      if (plate <= 0.0005) {
        baseLandArr[idx] = 0;
        continue;
      }

      let carve = 0;
      if (bayLen > 0) {
        const wallX = detailNoise(sx0 * 14 + 3.1, sy0 * 14 - 5.4) * profile.wallAmp;
        const wallY = detailNoise(sx0 * 14 - 11.6, sy0 * 14 + 7.9) * profile.wallAmp;
        const tx = pnx + wallX;
        const ty = pny + wallY;
        const cellBays = bayGrid ? getGridCell(bayGrid, bays, tx, ty) : bays;
        if (cellBays.length > 0) carve = evalTrenches(cellBays, tx, ty);
      }

      const sx = pnx * aspect;
      const sy = pny;
      const shelf = Math.sqrt(Math.min(1, plate * 3.8));
      const coastFbm =
        fbm(coastNoise, sx * profile.fbmFreq, sy * profile.fbmFreq, 5, 2.13, profile.fbmGain) * 0.5 + 0.5;
      const coastRidge = ridgedFbm(
        ridgeNoise,
        sx * profile.ridgeFreq + ridgeOx,
        sy * profile.ridgeFreq + ridgeOy,
        3,
        2.19,
        profile.ridgeGain
      );
      const rugged = (coastFbm * profile.fbmWeight + coastRidge * profile.ridgeWeight) * shelf;
      baseLandArr[idx] = clamp01(Math.max(0, plate * profile.plateWeight + rugged - carve) * edgeMask);
    }
  }

  return { baseLandArr, pnxArr, pnyArr };
}

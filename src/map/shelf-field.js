/**
 * Rôle : Champ continu (demi-résolution) de la largeur du plateau continental et de l'activité des marges, lu par la bathymétrie.
 * Exports : buildShelfField.
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/core/noise.js, det-math.js.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { BATHY } from '../config/ocean.js';
import * as DMath from '../core/det-math.js';
import { smoothstep } from '../core/noise.js';

// Rayon et passes du flou qui étale la largeur de chaque côte vers le large (en cases demi-résolution)
const SPREAD_RADIUS = 7;
const SPREAD_PASSES = 2;
// Poids d'un rivage « par défaut » : loin de toute côte, le plateau prend la largeur d'une plaque océanique
const BACKGROUND_WEIGHT = 0.01;
const BACKGROUND_ACTIVITY = 0.5;

// Flou boîte séparable (sommes glissantes), bords répliqués
function boxBlur(arr, tmp, w, h, r) {
  const span = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += arr[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / span;
      sum += arr[row + Math.min(w - 1, x + r + 1)] - arr[row + Math.max(0, x - r)];
    }
  }
  // Passe verticale menée ligne à ligne, une somme glissante par colonne : mêmes additions, mémoire lue dans l'ordre
  const sums = new Float64Array(w);
  for (let k = -r; k <= r; k++) {
    const row = Math.min(h - 1, Math.max(0, k)) * w;
    for (let x = 0; x < w; x++) sums[x] += tmp[row + x];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const add = Math.min(h - 1, y + r + 1) * w;
    const rem = Math.max(0, y - r) * w;
    for (let x = 0; x < w; x++) {
      arr[row + x] = sums[x] / span;
      sums[x] += tmp[add + x] - tmp[rem + x];
    }
  }
}

function blurField(arr, tmp, w, h, r, passes) {
  for (let p = 0; p < passes; p++) boxBlur(arr, tmp, w, h, r);
}

// Embouchures : eau douce au contact de la mer ; fleuves et deltas pèsent plus que les rivières
function depositRiverMouths(ctx, sumS, sumA, wgt) {
  const { width, height, elevation, riverMask, fleuveMask, deltaMask, hw } = ctx;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const k = fleuveMask[idx] || deltaMask[idx] ? 1 : riverMask[idx] ? 0.08 : 0;
      if (k === 0) continue;
      let touchesSea = false;
      for (let d = 0; d < 4; d++) {
        if (elevation[idx + DX4[d] + DY4[d] * width] <= SEA_LEVEL) { touchesSea = true; break; }
      }
      if (!touchesSea) continue;
      const h = (y >> 1) * hw + (x >> 1);
      const weight = 1.5 * k;
      sumS[h] += (BATHY.shelfPassive + BATHY.shelfRiverBonus * k) * weight;
      sumA[h] += 0;
      wgt[h] += weight;
    }
  }
}

export function buildShelfField(ctx) {
  const { width, height, elevation, plateField, detailNoise } = ctx;
  const { hw, hh, ids, plates } = plateField;
  const hSize = hw * hh;
  const land = new Float32Array(hSize);
  for (let hy = 0; hy < hh; hy++) {
    const y = Math.min(height - 1, hy * 2);
    for (let hx = 0; hx < hw; hx++) {
      land[hy * hw + hx] = elevation[y * width + Math.min(width - 1, hx * 2)] > SEA_LEVEL ? 1 : 0;
    }
  }
  const tmp = new Float32Array(hSize);
  const landBlur = land.slice();
  blurField(landBlur, tmp, hw, hh, 5, 2);

  // Chaque case de côte dépose la largeur de plateau de sa marge : la plaque avance vers le large = marge active
  const sumS = new Float32Array(hSize);
  const sumA = new Float32Array(hSize);
  const wgt = new Float32Array(hSize);
  for (let hy = 1; hy < hh - 1; hy++) {
    for (let hx = 1; hx < hw - 1; hx++) {
      const idx = hy * hw + hx;
      if (!land[idx] || (land[idx - 1] && land[idx + 1] && land[idx - hw] && land[idx + hw])) continue;
      const gx = landBlur[idx + 1] - landBlur[idx - 1];
      const gy = landBlur[idx + hw] - landBlur[idx - hw];
      const len = DMath.hypot(gx, gy);
      const plate = plates[ids[idx]];
      let active = 0.6;
      let shelf = BATHY.shelfOceanic;
      if (plate && plate.continental) {
        const lead = len > 1e-4 ? (-gx * plate.vx - gy * plate.vy) / len : 0;
        active = smoothstep(-0.05, 0.4, lead);
        shelf = BATHY.shelfPassive + (BATHY.shelfActive - BATHY.shelfPassive) * active;
      }
      sumS[idx] += shelf;
      sumA[idx] += active;
      wgt[idx] += 1;
    }
  }
  depositRiverMouths({ ...ctx, hw }, sumS, sumA, wgt);

  blurField(sumS, tmp, hw, hh, SPREAD_RADIUS, SPREAD_PASSES);
  blurField(sumA, tmp, hw, hh, SPREAD_RADIUS, SPREAD_PASSES);
  blurField(wgt, tmp, hw, hh, SPREAD_RADIUS, SPREAD_PASSES);

  const shelf = new Float32Array(hSize);
  const active = new Float32Array(hSize);
  for (let hy = 0; hy < hh; hy++) {
    for (let hx = 0; hx < hw; hx++) {
      const idx = hy * hw + hx;
      const w = wgt[idx] + BACKGROUND_WEIGHT;
      // Variation lente le long des côtes : deux marges semblables n'ont jamais le même plateau
      const vary = 0.6 + 0.8 * (0.5 + 0.5 * detailNoise(hx * 0.04 + 31.7, hy * 0.04 - 12.3));
      shelf[idx] = ((sumS[idx] + BATHY.shelfOceanic * BACKGROUND_WEIGHT) / w) * vary;
      active[idx] = (sumA[idx] + BACKGROUND_ACTIVITY * BACKGROUND_WEIGHT) / w;
    }
  }
  return { shelf, active };
}

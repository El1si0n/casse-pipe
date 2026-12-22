/**
 * Rôle : Champs demi-résolution (déformation, collines, humidité de base, méandres) calculés sur un choix de lignes, et leur lecture bilinéaire.
 * Exports : halfSize, createHalfSampler, buildHalfResFields.
 * Dépendances : src/core/noise.js.
 */

import { fbm } from '../core/noise.js';

export function halfSize(width, height) {
  return { hw: (width >> 1) + 2, hh: (height >> 1) + 2 };
}

/** Lecture bilinéaire d'un champ demi-résolution aux coordonnées plein format (x, y). */
export function createHalfSampler(hw) {
  return (arr, x, y) => {
    const fx = x * 0.5;
    const fy = y * 0.5;
    const ix = fx | 0;
    const iy = fy | 0;
    const tx = fx - ix;
    const ty = fy - iy;
    const row0 = iy * hw + ix;
    const row1 = row0 + hw;
    const a = arr[row0] + (arr[row0 + 1] - arr[row0]) * tx;
    const b = arr[row1] + (arr[row1 + 1] - arr[row1]) * tx;
    return a + (b - a) * ty;
  };
}

/** Champs de la taille de la carte entière, dont seules les lignes halfRows sont remplies. */
export function buildHalfResFields({ width, height, aspect, noises, halfRows }) {
  const { warpXNoise, warpYNoise, beltNoise, forestNoise, meanderNoise } = noises;
  const invW = 1 / width;
  const invH = 1 / height;
  const { hw, hh } = halfSize(width, height);
  const hSize = hw * hh;

  const halfWarpX = new Float32Array(hSize);
  const halfWarpY = new Float32Array(hSize);
  const halfBelt = new Float32Array(hSize);
  const halfForest = new Float32Array(hSize);
  const halfMeander = new Float32Array(hSize);

  for (let r = 0; r < halfRows.length; r++) {
    const hy = halfRows[r];
    const ny = Math.min(1, hy * 2 * invH);
    const row = hy * hw;
    for (let hx = 0; hx < hw; hx++) {
      const nx = Math.min(1, hx * 2 * invW);
      const wx = fbm(warpXNoise, nx * 2.8, ny * 2.8, 2) * 0.045;
      const wy = fbm(warpYNoise, nx * 2.8, ny * 2.8, 2) * 0.045;
      const sx = (nx + wx) * aspect;
      const sy = ny + wy;
      const idx = row + hx;
      halfWarpX[idx] = wx;
      halfWarpY[idx] = wy;
      halfBelt[idx] = Math.max(0, fbm(beltNoise, sx * 2.8, sy * 2.8, 2) - 0.12) * 0.22;
      halfForest[idx] = fbm(forestNoise, sx * 3.8 + 13.7, sy * 3.8 - 8.2, 3, 2.05, 0.52) * 0.5 + 0.5;
      halfMeander[idx] = fbm(meanderNoise, nx * aspect * 5.4, ny * 5.4, 2) * 0.032;
    }
  }

  return { halfWarpX, halfWarpY, halfBelt, halfForest, halfMeander };
}

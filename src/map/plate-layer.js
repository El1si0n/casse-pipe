/**
 * Rôle : Lecture Plaques de la vue Atlas : relief désaturé teinté par plaque (continentale ou océanique) et frontières selon leur nature.
 * Exports : PLATE_BOUNDARY_COLORS, classifyPlateBoundary, bakePlateLens.
 * Dépendances : src/config/terrain.js, src/core/format.js, det-math.js.
 */

import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { clampByte, packRGBA } from '../core/format.js';

// Teintes sourdes, attribuées par numéro de plaque : voisines bien distinctes sans couleurs criardes
const PLATE_HUES = [
  [176, 140, 96], [112, 150, 120], [140, 128, 170], [182, 120, 112],
  [104, 140, 170], [170, 160, 104], [124, 164, 160], [160, 118, 150],
];
// Convergence (chaînes, fosses), divergence (rifts, dorsales), coulissement (failles transformantes)
export const PLATE_BOUNDARY_COLORS = {
  convergent: [226, 116, 72],
  divergent: [96, 190, 214],
  transform: [214, 214, 222],
};
const PAGE_SEA = [23, 41, 64];

// Même lecture du mouvement relatif que la génération du relief (plates.js)
export function classifyPlateBoundary(P, Q) {
  const sep = DMath.hypot(Q.x - P.x, Q.y - P.y) || 1e-6;
  const nX = (Q.x - P.x) / sep;
  const nY = (Q.y - P.y) / sep;
  const c = ((P.vx - Q.vx) * nX + (P.vy - Q.vy) * nY) / 1.1;
  if (c > 0.15) return 'convergent';
  if (c < -0.15) return 'divergent';
  return 'transform';
}

function luminance(u32) {
  const r = u32 & 0xff;
  const g = (u32 >>> 8) & 0xff;
  const b = (u32 >>> 16) & 0xff;
  return (r * 0.3 + g * 0.55 + b * 0.15) / 255;
}

export function bakePlateLens(map) {
  const { width, height, terrain, landscapePixels, plateField } = map;
  const pixels = new Uint32Array(width * height);
  if (!plateField) return pixels;
  const { hw, hh, ids, plates } = plateField;

  // Nature de chaque frontière, calculée une fois par paire de plaques
  const kinds = new Map();
  const kindOf = (a, b) => {
    const key = a * 64 + b;
    if (!kinds.has(key)) kinds.set(key, classifyPlateBoundary(plates[a], plates[b]));
    return kinds.get(key);
  };

  for (let y = 0; y < height; y++) {
    const hy = Math.min(hh - 1, y >> 1);
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const hx = Math.min(hw - 1, x >> 1);
      const id = ids[hy * hw + hx];
      const plate = plates[id];
      const land = terrain[idx] >= TERRAIN.RIVER;

      // Frontière : la case demi-résolution voisine (droite ou bas) appartient à une autre plaque
      const right = hx + 1 < hw ? ids[hy * hw + hx + 1] : id;
      const down = hy + 1 < hh ? ids[(hy + 1) * hw + hx] : id;
      const other = right !== id ? right : down !== id ? down : -1;
      if (other >= 0) {
        const [r, g, b] = PLATE_BOUNDARY_COLORS[kindOf(id, other)];
        const k = land ? 1 : 0.85;
        pixels[idx] = packRGBA(clampByte(r * k), clampByte(g * k), clampByte(b * k), 255);
        continue;
      }

      const hue = PLATE_HUES[id % PLATE_HUES.length];
      let r;
      let g;
      let b;
      if (land) {
        // Relief en niveaux de gris teinté par la plaque : on lit les chaînes nées des frontières
        const lum = 0.35 + luminance(landscapePixels[idx]) * 0.9;
        r = hue[0] * lum;
        g = hue[1] * lum;
        b = hue[2] * lum;
      } else {
        // Mer : plaque continentale (plateau, marges) plus claire que le plancher océanique
        const k = plate.continental ? 0.42 : 0.26;
        r = PAGE_SEA[0] + (hue[0] - PAGE_SEA[0]) * k;
        g = PAGE_SEA[1] + (hue[1] - PAGE_SEA[1]) * k;
        b = PAGE_SEA[2] + (hue[2] - PAGE_SEA[2]) * k;
      }
      pixels[idx] = packRGBA(clampByte(r), clampByte(g), clampByte(b), 255);
    }
  }
  return pixels;
}

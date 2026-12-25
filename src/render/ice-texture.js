/**
 * Rôle : Matière des glaces : banquise pâle parcourue de fractures, lacs bleu gris à peine fissurés et bordés de neige, cours d'eau d'une teinte unie.
 * Exports : seaIcePixel, freshIcePixel.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/core/noise.js, src/map/inland-water.js, src/map/texture-noise.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { createNoise2D } from '../core/noise.js';
import { isLakeShore, lakeDepth } from '../map/inland-water.js';
import { hash01 } from '../map/texture-noise.js';

const SEA = [112, 140, 162];
const STREAM = [144, 172, 193];
// Glace épaisse et pâle près des rives, plus sombre là où l'eau est profonde
const LAKE_EDGE = [158, 183, 201];
const LAKE_CENTER = [124, 153, 177];
// Neige tassée contre la rive : un trait net, jamais de taches, qui passeraient pour de la brume
const BANK = [212, 222, 231];
// Plaques des lacs : largeur en cases, part de leurs bords qui se voient, force du trait
const PLATE_SIZE = 13;
const CRACK_SHARE = 0.45;
const CRACK_STRENGTH = 0.16;

const drift = createNoise2D(7411);

// Centre d'une plaque, tiré au hasard dans son carré de la grille
const plateX = (i, j) => (i + 0.1 + hash01(i + 5, j) * 0.8) * PLATE_SIZE;
const plateY = (i, j) => (j + 0.1 + hash01(i, j + 15) * 0.8) * PLATE_SIZE;

// Case à cheval sur deux plaques ? Les fissures sont droites, se rejoignent par trois, et certaines manquent
function isCrack(x, y) {
  const gi = Math.floor(x / PLATE_SIZE);
  const gj = Math.floor(y / PLATE_SIZE);
  let near = { d2: Infinity };
  let next = near;
  for (let j = gj - 2; j <= gj + 2; j++) {
    for (let i = gi - 2; i <= gi + 2; i++) {
      const px = plateX(i, j);
      const py = plateY(i, j);
      const d2 = (px - x) * (px - x) + (py - y) * (py - y);
      if (d2 >= next.d2) continue;
      const plate = { d2, px, py, i, j };
      if (d2 < near.d2) {
        next = near;
        near = plate;
      } else {
        next = plate;
      }
    }
  }
  const toEdge = (next.d2 - near.d2) / (2 * Math.hypot(next.px - near.px, next.py - near.py));
  return toEdge < 0.5 && hash01(near.i + next.i, near.j + next.j + 41) < CRACK_SHARE;
}

function lakeTone(map, x, y, c) {
  const { ground, width, height } = map;
  if (isLakeShore(ground, width, height, x, y)) return BANK[c];
  const tone = LAKE_EDGE[c] + (LAKE_CENTER[c] - LAKE_EDGE[c]) * lakeDepth(ground, width, height, x, y);
  return isCrack(x, y) ? tone + (BANK[c] - tone) * CRACK_STRENGTH : tone;
}

/** Banquise d'une case : plaques pâles parcourues de fractures, liseré sombre là où l'eau ne gèle jamais. */
export function seaIcePixel(map, idx) {
  const { width, ground } = map;
  const { zoneAt } = map.ice;
  const x = idx % width;
  const y = (idx / width) | 0;
  const warpX = drift(x * 0.03 + 40, y * 0.03) * 0.5;
  const warpY = drift(x * 0.03, y * 0.03 + 170) * 0.5;
  const crack = Math.abs(drift(x * 0.024 + warpX, y * 0.024 + warpY));
  const isOpenSea = (i) => zoneAt[i] === 0 && ground[i] <= TERRAIN.SHALLOW_WATER;
  let k = 1 + drift(x * 0.02, y * 0.02 + 90) * 0.05 + (hash01(x, y) - 0.5) * 0.04;
  if (crack < 0.022) k *= 0.84;
  if (isOpenSea(idx - 1) || isOpenSea(idx + 1) || isOpenSea(idx - width) || isOpenSea(idx + width)) k *= 0.86;
  return packRGBA(clampByte(SEA[0] * k), clampByte(SEA[1] * k), clampByte(SEA[2] * (0.35 + k * 0.65)));
}

/** Glace d'une case d'eau douce. */
export function freshIcePixel(map, idx) {
  const x = idx % map.width;
  const y = (idx / map.width) | 0;
  const isLake = map.ground[idx] === TERRAIN.LAKE;
  const grain = 1 + (hash01(x, y + 9) - 0.5) * 0.03;
  const tone = (c) => clampByte((isLake ? lakeTone(map, x, y, c) : STREAM[c]) * grain);
  return packRGBA(tone(0), tone(1), tone(2));
}

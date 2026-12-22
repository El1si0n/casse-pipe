/**
 * Rôle : Classification finale des tuiles (eaux, relief, biomes, deltas), lissage des pixels isolés, ombrage et masses terrestres.
 * Exports : classifyTiles (sur un choix de lignes), smoothIsolatedBiomes, labelLandmasses (carte entière).
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/config/terrain.js, biomes.js.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { SHELF_BREAK_DEPTH } from '../config/ocean.js';
import { isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { isLowlandBiome, pickLandTerrain } from './biomes.js';

// Littoral : basses terres à 2 pixels au plus de la mer
function isNearSea(elevation, width, height, x, y) {
  for (let dy = -2; dy <= 2; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= height) continue;
    for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx;
      if (xx >= 0 && xx < width && elevation[yy * width + xx] <= SEA_LEVEL) return true;
    }
  }
  return false;
}

// Un pixel de biome sans aucun voisin identique prend le biome majoritaire autour de lui (bords plus lisibles)
export function smoothIsolatedBiomes(terrain, width, height) {
  const counts = new Uint8Array(32);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const t = terrain[idx];
      if (!isLowlandBiome(t)) continue;
      const n0 = terrain[idx - 1];
      const n1 = terrain[idx + 1];
      const n2 = terrain[idx - width];
      const n3 = terrain[idx + width];
      if (n0 === t || n1 === t || n2 === t || n3 === t) continue;
      let best = t;
      let bestCount = 0;
      for (const n of [n0, n1, n2, n3]) {
        if (!isLowlandBiome(n)) continue;
        const c = ++counts[n];
        if (c > bestCount) { bestCount = c; best = n; }
      }
      counts[n0] = 0; counts[n1] = 0; counts[n2] = 0; counts[n3] = 0;
      terrain[idx] = best;
    }
  }
}

/** elevation : carte entière ; les autres tableaux ne contiennent que les lignes rows, à la suite. */
export function classifyTiles({
  width,
  height,
  rows,
  elevation,
  moisture,
  temperature,
  waterNear,
  detail,
  seaDepth,
  riverMask,
  lakeMask,
  fleuveMask,
  deltaMask,
}) {
  const size = width * rows.length;
  const terrain = new Uint8Array(size);
  const shade = new Float32Array(size);

  for (let r = 0; r < rows.length; r++) {
    const y = rows[r];
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const i = r * width + x;
      const e = elevation[idx];
      const m = moisture[i];

      let t;
      if (e <= SEA_LEVEL) {
        // Eaux côtières jusqu'au rebord du plateau continental (hauts-fonds des monts sous-marins compris)
        t = seaDepth[i] <= SHELF_BREAK_DEPTH ? TERRAIN.SHALLOW_WATER : TERRAIN.DEEP_OCEAN;
      } else if (fleuveMask[i]) {
        t = TERRAIN.FLEUVE;
      } else if (lakeMask[i]) {
        t = TERRAIN.LAKE;
      } else if (riverMask[i]) {
        t = TERRAIN.RIVER;
      } else if (e < SEA_LEVEL + 0.016 && isNearSea(elevation, width, height, x, y)) {
        t = TERRAIN.BEACH;
      } else {
        const slope = Math.abs(
          (x < width - 1 ? elevation[idx + 1] : e) - (x > 0 ? elevation[idx - 1] : e)
        ) + Math.abs((y < height - 1 ? elevation[idx + width] : e) - (y > 0 ? elevation[idx - width] : e));
        // Deltas des grands fleuves : zones humides, sauf sous climat glacé
        t = deltaMask[i] && temperature[i] > 0.12
          ? TERRAIN.MARSH
          : pickLandTerrain(e, temperature[i], m, waterNear[i], slope);
      }

      terrain[i] = t;

      const eL = x > 0 ? elevation[idx - 1] : e;
      const eR = x < width - 1 ? elevation[idx + 1] : e;
      const eU = y > 0 ? elevation[idx - width] : e;
      const eD = y < height - 1 ? elevation[idx + width] : e;
      const reliefGain = e > 0.56 ? 4.8 : 2.2;
      const dx = (eR - eL) * reliefGain;
      const dy = (eD - eU) * reliefGain;
      const rawShade = 1.0 - dx * 0.74 - dy * 0.66 + detail[i] * 0.45;
      shade[i] = rawShade < 0.76 ? 0.76 : rawShade > 1.22 ? 1.22 : rawShade;
    }
  }

  return { terrain, shade };
}

/** Masses terrestres numérotées et nombre de cases franchissables. */
export function labelLandmasses({ width, height, terrain, bfsQ }) {
  const size = width * height;
  const passable = Uint8Array.from({ length: 256 }, (_, tid) => (isPassableTerrain(tid) ? 1 : 0));
  let totalPassableLand = 0;

  const landComponent = new Uint16Array(size);
  let nextCompId = 1;
  for (let i = 0; i < size; i++) {
    if (landComponent[i] !== 0 || passable[terrain[i]] === 0) continue;
    const compId = nextCompId < 65535 ? nextCompId++ : 65535;
    let cHead = 0;
    let cTail = 0;
    landComponent[i] = compId;
    bfsQ[cTail++] = i;
    while (cHead < cTail) {
      const cur = bfsQ[cHead++];
      const cx = cur % width;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX4[d];
        const nIdx = cur + DX4[d] + DY4[d] * width;
        if (nx < 0 || nx >= width || nIdx < 0 || nIdx >= size) continue;
        if (landComponent[nIdx] === 0 && passable[terrain[nIdx]] === 1) {
          landComponent[nIdx] = compId;
          bfsQ[cTail++] = nIdx;
        }
      }
    }
    totalPassableLand += cTail;
  }

  return { landComponent, totalPassableLand };
}

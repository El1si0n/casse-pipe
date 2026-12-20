/**
 * Rôle : Classification finale des tuiles, ombrage topographique et étiquetage des masses terrestres.
 * Exports : classifyTerrainAndLandmasses.
 * Dépendances : src/config/constants.js, src/config/terrain.js.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { isPassableTerrain, TERRAIN } from '../config/terrain.js';

export function classifyTerrainAndLandmasses({
  width,
  height,
  elevation,
  moisture,
  detail,
  coastDist,
  riverMask,
  lakeMask,
  bfsQ,
}) {
  const size = width * height;
  const terrain = new Uint8Array(size);
  const shade = new Float32Array(size);
  let totalPassableLand = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const e = elevation[idx];
      const m = moisture[idx];
      const cd = coastDist[idx];

      let t;
      if (e <= SEA_LEVEL) {
        t = cd <= 8 ? TERRAIN.SHALLOW_WATER : TERRAIN.DEEP_OCEAN;
      } else if (lakeMask[idx]) {
        t = TERRAIN.LAKE;
      } else if (riverMask[idx]) {
        t = TERRAIN.RIVER;
      } else if (e < SEA_LEVEL + 0.014 && cd <= 1) {
        t = TERRAIN.BEACH;
      } else if (e > 0.785) {
        t = TERRAIN.PEAK;
      } else if (e > 0.675) {
        t = TERRAIN.MOUNTAIN;
      } else if (e > 0.565) {
        t = TERRAIN.HIGHLANDS;
      } else if (m > 0.58) {
        t = TERRAIN.VALLEY;
      } else {
        t = TERRAIN.PLAINS;
      }

      terrain[idx] = t;
      if (isPassableTerrain(t)) totalPassableLand++;

      const eL = x > 0 ? elevation[idx - 1] : e;
      const eR = x < width - 1 ? elevation[idx + 1] : e;
      const eU = y > 0 ? elevation[idx - width] : e;
      const eD = y < height - 1 ? elevation[idx + width] : e;
      const reliefGain = e > 0.56 ? 4.8 : 2.2;
      const dx = (eR - eL) * reliefGain;
      const dy = (eD - eU) * reliefGain;
      const rawShade = 1.0 - dx * 0.74 - dy * 0.66 + detail[idx] * 0.45;
      shade[idx] = rawShade < 0.76 ? 0.76 : rawShade > 1.22 ? 1.22 : rawShade;
    }
  }

  const landComponent = new Uint16Array(size);
  let nextCompId = 1;
  for (let i = 0; i < size; i++) {
    if (landComponent[i] !== 0 || !isPassableTerrain(terrain[i])) continue;
    const compId = nextCompId < 65535 ? nextCompId++ : 65535;
    let cHead = 0;
    let cTail = 0;
    landComponent[i] = compId;
    bfsQ[cTail++] = i;
    while (cHead < cTail) {
      const cur = bfsQ[cHead++];
      const cx = cur % width;
      const cy = (cur / width) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX4[d];
        const ny = cy + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (landComponent[nIdx] === 0 && isPassableTerrain(terrain[nIdx])) {
          landComponent[nIdx] = compId;
          bfsQ[cTail++] = nIdx;
        }
      }
    }
  }

  return { terrain, shade, landComponent, totalPassableLand };
}

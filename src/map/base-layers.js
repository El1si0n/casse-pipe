/**
 * Rôle : Pré-calcul hors DOM des tampons RGBA Relief et Tactique (exécutable dans le Web Worker).
 * Exports : bakeBaseLayerBuffers.
 * Dépendances : src/config/terrain.js, src/core/format.js.
 */

import { TERRAIN, TERRAIN_META } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';

export function bakeBaseLayerBuffers(map) {
  const { width, height, terrain, elevation, shade, coastDist } = map;
  const total = width * height;
  const reliefPixels = new Uint32Array(total);
  const tacticalPixels = new Uint32Array(total);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const tid = terrain[idx];
      const meta = TERRAIN_META[tid];
      const elev = elevation[idx];
      const cd = coastDist[idx];

      let [rr, rg, rb] = meta.relief;

      if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER) {
        if (cd <= 8) {
          const t = 1 - (cd - 1) / 8;
          rr = 23 + t * 19;
          rg = 41 + t * 37;
          rb = 64 + t * 48;
        } else {
          rr = 23;
          rg = 41;
          rb = 64;
        }
        if (cd === 1) {
          rr += 16;
          rg += 26;
          rb += 34;
        }
      } else if (tid === TERRAIN.LAKE) {
        const isLakeEdge =
          (x > 0 && terrain[idx - 1] !== TERRAIN.LAKE) ||
          (x < width - 1 && terrain[idx + 1] !== TERRAIN.LAKE) ||
          (y > 0 && terrain[idx - width] !== TERRAIN.LAKE) ||
          (y < height - 1 && terrain[idx + width] !== TERRAIN.LAKE);
        if (isLakeEdge) {
          rr += 14;
          rg += 20;
          rb += 24;
        }
      } else if (tid === TERRAIN.RIVER) {
        const riverLight = 0.94 + (elev - 0.42) * 0.22;
        rr *= riverLight;
        rg *= riverLight;
        rb *= riverLight;
      } else {
        const sh = shade[idx];
        rr *= sh;
        rg *= sh;
        rb *= sh;
      }

      reliefPixels[idx] = packRGBA(clampByte(rr), clampByte(rg), clampByte(rb), 255);

      let [tr, tg, tb] = meta.tactical;
      if (tid === TERRAIN.SHALLOW_WATER && cd === 1) {
        tr += 16;
        tg += 26;
        tb += 34;
      } else if (
        tid !== TERRAIN.DEEP_OCEAN &&
        tid !== TERRAIN.SHALLOW_WATER &&
        tid !== TERRAIN.LAKE &&
        tid !== TERRAIN.RIVER
      ) {
        const subtleShade = 0.8 + (shade[idx] - 1) * 0.14;
        tr *= subtleShade;
        tg *= subtleShade;
        tb *= subtleShade;
      }
      tacticalPixels[idx] = packRGBA(clampByte(tr), clampByte(tg), clampByte(tb), 255);
    }
  }

  return { reliefPixels, tacticalPixels };
}

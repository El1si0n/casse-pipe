/**
 * Rôle : Fertilité des sols par tuile (0 à 255) : plaines alluviales et deltas le long de l'eau douce, terres arrosées par la pluie.
 * Exports : computeFloodReach (carte entière), computeFertility (sur un choix de lignes).
 * Dépendances : src/config/constants.js, src/config/map-presets.js (paramètre Fertilité des sols), src/config/terrain.js, src/core/noise.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { SOIL_YIELDS } from '../config/map-presets.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { smoothstep } from '../core/noise.js';

// Portée (pixels) des limons déposés par les crues autour des rivières, fleuves et lacs
const FLOOD_REACH = 7;
// Aptitude agricole d'un sol irrigué : un désert au bord d'un fleuve devient une oasis (vallée du Nil)
const SOIL = new Float32Array(32);
SOIL[TERRAIN.PLAINS] = 1;
SOIL[TERRAIN.MARSH] = 0.95;
SOIL[TERRAIN.STEPPE] = 0.85;
SOIL[TERRAIN.DESERT] = 0.85;
SOIL[TERRAIN.RIVER] = 0.8;
SOIL[TERRAIN.FOREST] = 0.65;
SOIL[TERRAIN.BEACH] = 0.5;
SOIL[TERRAIN.JUNGLE] = 0.45;
SOIL[TERRAIN.HIGHLANDS] = 0.4;
SOIL[TERRAIN.TAIGA] = 0.3;
SOIL[TERRAIN.MOUNTAIN] = 0.08;
// Terres fertiles sans irrigation : prairies tempérées bien arrosées (ni sèches, ni détrempées)
const RAINFED = new Float32Array(32);
RAINFED[TERRAIN.PLAINS] = 0.42;
RAINFED[TERRAIN.STEPPE] = 0.3;
RAINFED[TERRAIN.FOREST] = 0.2;

function isFreshWater(tid) {
  return tid === TERRAIN.RIVER || tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE;
}

/** Distance de chaque terre à l'eau douce qui la fertilise, 255 hors de portée des crues. */
export function computeFloodReach({ width, height, terrain, queue }) {
  const size = width * height;
  const dist = new Uint8Array(size).fill(255);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (!isFreshWater(terrain[i])) continue;
    dist[i] = 0;
    queue[tail++] = i;
  }
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    if (d >= FLOOD_REACH) continue;
    const cx = cur % width;
    const cy = (cur / width) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = cx + DX4[k];
      const ny = cy + DY4[k];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const n = ny * width + nx;
      if (dist[n] !== 255 || terrain[n] < TERRAIN.RIVER) continue;
      dist[n] = d + 1;
      queue[tail++] = n;
    }
  }

  return dist;
}

/** Fertilité des tuiles ; tous les tableaux contiennent les mêmes lignes, à la suite. */
export function computeFertility({ terrain, temperature, moisture, floodDist, soil }) {
  const soilYield = SOIL_YIELDS[soil] ?? 1;
  const fertility = new Uint8Array(terrain.length);
  for (let i = 0; i < fertility.length; i++) {
    const tid = terrain[i];
    if (tid < TERRAIN.RIVER || tid === TERRAIN.FLEUVE) continue;
    const t = temperature[i];
    // Le gel en profondeur stérilise les sols : rien ne pousse en toundra ou sous la glace
    const growing = smoothstep(0.1, 0.32, t);
    if (growing <= 0) continue;
    const d = floodDist[i];
    const flood = d === 255 ? 0 : DMath.pow(1 - d / (FLOOD_REACH + 1), 1.3) * SOIL[tid];
    const m = moisture[i];
    const rain = RAINFED[tid] * smoothstep(0.32, 0.55, m) * (1 - smoothstep(0.78, 0.95, m));
    const f = Math.max(flood, rain) * growing * soilYield;
    fertility[i] = Math.min(255, Math.round(f * 255));
  }
  return fertility;
}

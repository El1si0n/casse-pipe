/**
 * Rôle : Lacs naturels : cuvettes du relief remplies jusqu'au seuil de débordement et lacs de barrage épousant les vallées (rivières et fleuves noyés deviennent lac).
 * Exports : placeNaturalLakes.
 * Dépendances : src/config/constants.js, det-math.js.
 */

import { HYDRO_DX8, HYDRO_DY8, SEA_LEVEL } from '../config/constants.js';
import * as DMath from '../core/det-math.js';

const BASIN_DEPTH = 0.005;
const BASIN_MIN = 18;
const BASIN_MAX = 650;
const VALLEY_MAX = 220;

// Remplissage 8-connexe des pixels acceptés par `accept` depuis `seed`, borné à `cap` pixels
function floodRegion(width, height, seed, accept, seen, queue, cap) {
  let head = 0;
  let tail = 0;
  queue[tail++] = seed;
  seen[seed] = 1;
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur / width) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + HYDRO_DX8[d];
      const ny = cy + HYDRO_DY8[d];
      if (nx < 1 || nx >= width - 1 || ny < 1 || ny >= height - 1) continue;
      const n = ny * width + nx;
      if (seen[n] || !accept(n)) continue;
      seen[n] = 1;
      if (tail < cap) queue[tail++] = n;
    }
  }
  return tail;
}

export function placeNaturalLakes({
  width, height, archetype, elevation, fillDepth, riverMask, lakeMask, fleuveMask, lakeCandidates, detailNoise, rng,
}) {
  const size = width * height;
  const seen = new Uint8Array(size);
  const queue = new Int32Array(size);
  const maxBasins = archetype === 'archipelago' ? 2 : archetype === 'pangea' ? 5 : 4;

  // Cuvettes : le Priority-Flood a dû y relever l'eau, elle stagne jusqu'au seuil de débordement
  const isBasin = (i) => fillDepth[i] > BASIN_DEPTH && elevation[i] > SEA_LEVEL + 0.012 && elevation[i] < 0.74;
  const basins = [];
  for (let i = 0; i < size; i++) {
    if (seen[i] || !isBasin(i)) continue;
    const n = floodRegion(width, height, i, isBasin, seen, queue, BASIN_MAX + 1);
    if (n >= BASIN_MIN && n <= BASIN_MAX) basins.push({ cells: queue.slice(0, n), n });
  }
  basins.sort((a, b) => b.n - a.n || a.cells[0] - b.cells[0]);
  for (let b = 0; b < Math.min(maxBasins, basins.length); b++) {
    for (const idx of basins[b].cells) {
      lakeMask[idx] = 1;
      riverMask[idx] = 0;
      fleuveMask[idx] = 0;
    }
  }

  // Lacs de barrage (moraines, verrous) : la vallée est noyée jusqu'à un niveau d'eau, la rive suit le relief
  const maxLakes = archetype === 'archipelago' ? 1 : archetype === 'pangea' ? 3 : 2;
  const placed = [];
  const minDistSq = DMath.pow(Math.min(width, height) * 0.24, 2);
  for (let i = lakeCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = lakeCandidates[i];
    lakeCandidates[i] = lakeCandidates[j];
    lakeCandidates[j] = tmp;
  }
  seen.fill(0);
  for (let c = 0; c < lakeCandidates.length && placed.length < maxLakes; c++) {
    const cand = lakeCandidates[c];
    let nearOcean = false;
    for (let oy = -12; oy <= 12 && !nearOcean; oy += 4) {
      for (let ox = -12; ox <= 12; ox += 4) {
        if (elevation[(cand.y + oy) * width + (cand.x + ox)] <= SEA_LEVEL) {
          nearOcean = true;
          break;
        }
      }
    }
    if (nearOcean || placed.some((l) => DMath.sq(cand.x - l.x) + DMath.sq(cand.y - l.y) < minDistSq)) continue;

    placed.push(cand);
    const shoreSeed = rng() * 64;
    const radius = 9 + rng() * 6;
    const rise = 0.006 + rng() * 0.006;
    const start = cand.y * width + cand.x;
    const level = elevation[start] + rise;
    const accept = (n) => {
      const dx = (n % width) - cand.x;
      const dy = ((n / width) | 0) - cand.y;
      if (dx * dx + dy * dy > radius * radius) return false;
      const ripple = detailNoise((n % width) * 0.2 + shoreSeed, ((n / width) | 0) * 0.2) * 0.003;
      return elevation[n] > SEA_LEVEL && elevation[n] + ripple < level;
    };
    const n = floodRegion(width, height, start, accept, seen, queue, VALLEY_MAX);
    if (n < 10) continue;
    for (let k = 0; k < n; k++) {
      lakeMask[queue[k]] = 1;
      riverMask[queue[k]] = 0;
      fleuveMask[queue[k]] = 0;
    }
  }
}

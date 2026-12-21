/**
 * Rôle : Hydrologie Priority-Flood de Barnes, accumulation de flux D8, rivières (largeur, deltas via rivers.js) et lacs (lakes.js).
 * Exports : computeHydrology.
 * Dépendances : src/config/constants.js, src/core/min-heap.js, src/core/noise.js, rivers.js, lakes.js.
 */

import { HYDRO_DX8, HYDRO_DY8, SEA_LEVEL } from '../config/constants.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { smoothstep } from '../core/noise.js';
import { placeNaturalLakes } from './lakes.js';
import { shapeRiverCourses } from './rivers.js';

export function computeHydrology({
  width,
  height,
  archetype,
  elevation,
  coastDist,
  totalLandPixels,
  sampleHalf,
  halfMeander,
  detailNoise,
  rng,
}) {
  const size = width * height;
  const riverMask = new Uint8Array(size);
  const lakeMask = new Uint8Array(size);
  const fleuveMask = new Uint8Array(size);
  const flow = new Float32Array(size);
  const parent = new Int32Array(size);
  parent.fill(-1);

  const visited = new Uint8Array(size);
  const heap = new TypedMinHeap(size);
  const order = new Int32Array(size);
  let orderLen = 0;

  const hydroElev = new Float32Array(size);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const e = elevation[idx];
      if (e <= SEA_LEVEL) {
        hydroElev[idx] = e;
      } else {
        const plainFactor = 1 - smoothstep(SEA_LEVEL + 0.04, 0.7, e);
        hydroElev[idx] = e + sampleHalf(halfMeander, x, y) * plainFactor;
      }
    }
  }
  const baseHydro = Float32Array.from(hydroElev);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (elevation[idx] <= SEA_LEVEL) {
        visited[idx] = 1;
        if (coastDist[idx] === 1) {
          heap.push(idx, SEA_LEVEL);
        }
      } else if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
        visited[idx] = 1;
        heap.push(idx, hydroElev[idx]);
      }
    }
  }

  while (heap.size > 0) {
    const u = heap.pop();
    const uElev = hydroElev[u];
    const ux = u % width;
    const uy = (u / width) | 0;

    for (let d = 0; d < 8; d++) {
      const vx = ux + HYDRO_DX8[d];
      const vy = uy + HYDRO_DY8[d];
      if (vx < 0 || vx >= width || vy < 0 || vy >= height) continue;
      const v = vy * width + vx;
      if (visited[v]) continue;

      visited[v] = 1;
      parent[v] = u;
      order[orderLen++] = v;

      const diagPenalty = (d & 1) === 1 ? 0.00018 : 0.00012;
      const minNext = uElev + diagPenalty;
      if (hydroElev[v] < minNext) {
        hydroElev[v] = minNext;
      }
      heap.push(v, hydroElev[v]);
    }
  }

  for (let i = 0; i < orderLen; i++) {
    const idx = order[i];
    const e = elevation[idx];
    flow[idx] = e > 0.64 ? 2.4 : e > 0.54 ? 1.5 : 1.0;
  }
  for (let i = orderLen - 1; i >= 0; i--) {
    const v = order[i];
    const p = parent[v];
    if (p >= 0 && elevation[p] > SEA_LEVEL) {
      flow[p] += flow[v];
    }
  }

  const riverThresh = Math.max(
    180,
    Math.round(totalLandPixels * (archetype === 'archipelago' ? 0.0052 : 0.0062))
  );

  let riverCount = 0;
  const lakeCandidates = [];

  for (let i = 0; i < orderLen; i++) {
    const idx = order[i];
    const f = flow[idx];
    if (f < riverThresh) continue;

    const e = elevation[idx];
    if (e > 0.8) continue;

    riverMask[idx] = 1;
    riverCount++;

    const x = idx % width;
    const y = (idx / width) | 0;

    if (
      f >= riverThresh * 1.5 &&
      f <= riverThresh * 5.0 &&
      e >= 0.47 &&
      e <= 0.62 &&
      x > 26 &&
      x < width - 26 &&
      y > 26 &&
      y < height - 26
    ) {
      lakeCandidates.push({ x, y, f });
    }
  }

  // Grands fleuves élargis vers l'aval et deltas sur les côtes basses
  const deltaMask = new Uint8Array(size);
  shapeRiverCourses({
    width, height, archetype, elevation, flow, parent, riverMask, lakeMask, fleuveMask, riverThresh, deltaMask, detailNoise,
  });

  // Profondeur de remplissage des cuvettes (eau relevée par le Priority-Flood au-dessus du relief)
  const fillDepth = baseHydro;
  for (let i = 0; i < size; i++) fillDepth[i] = hydroElev[i] - baseHydro[i];
  placeNaturalLakes({
    width, height, archetype, elevation, fillDepth, riverMask, lakeMask, fleuveMask, lakeCandidates, detailNoise, rng,
  });

  return { riverMask, lakeMask, fleuveMask, deltaMask, riverCount };
}

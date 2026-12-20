/**
 * Rôle : Hydrologie Priority-Flood de Barnes, accumulation de flux D8, rivières et lacs glaciaires.
 * Exports : computeHydrology.
 * Dépendances : src/config/constants.js, src/core/min-heap.js, src/core/noise.js.
 */

import { HYDRO_DX8, HYDRO_DY8, SEA_LEVEL } from '../config/constants.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { smoothstep } from '../core/noise.js';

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
  const wideRiverThresh = riverThresh * 3.6;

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

    if (f >= wideRiverThresh && e < 0.54) {
      if (x + 1 < width && elevation[idx + 1] > SEA_LEVEL) riverMask[idx + 1] = 1;
    }
  }

  const maxLakes = archetype === 'archipelago' ? 1 : archetype === 'pangea' ? 3 : 2;
  const placedLakes = [];
  const minLakeDistSq = Math.pow(Math.min(width, height) * 0.24, 2);

  for (let i = lakeCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = lakeCandidates[i];
    lakeCandidates[i] = lakeCandidates[j];
    lakeCandidates[j] = tmp;
  }

  for (let c = 0; c < lakeCandidates.length && placedLakes.length < maxLakes; c++) {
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
    if (nearOcean) continue;

    let tooClose = false;
    for (let l = 0; l < placedLakes.length; l++) {
      const dx = cand.x - placedLakes[l].x;
      const dy = cand.y - placedLakes[l].y;
      if (dx * dx + dy * dy < minLakeDistSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    placedLakes.push(cand);
    const lakeAngle = rng() * Math.PI;
    const rx = 5.5 + rng() * 4.5;
    const ry = 2.4 + rng() * 1.8;
    const cosA = Math.cos(lakeAngle);
    const sinA = Math.sin(lakeAngle);
    const invRx = 1 / rx;
    const invRy = 1 / ry;
    const bound = Math.ceil(Math.max(rx, ry)) + 3;

    for (let oy = -bound; oy <= bound; oy++) {
      const py = cand.y + oy;
      if (py <= 2 || py >= height - 3) continue;
      for (let ox = -bound; ox <= bound; ox++) {
        const px = cand.x + ox;
        if (px <= 2 || px >= width - 3) continue;
        const lx = ox * cosA + oy * sinA;
        const ly = -ox * sinA + oy * cosA;
        const curveY = ly - lx * lx * 0.045;
        const n = detailNoise(px * 0.22, py * 0.22) * 0.22;
        const d = lx * invRx * (lx * invRx) + curveY * invRy * (curveY * invRy) + n;
        if (d <= 1.0) {
          const lIdx = py * width + px;
          if (elevation[lIdx] > SEA_LEVEL) {
            lakeMask[lIdx] = 1;
            riverMask[lIdx] = 0;
          }
        }
      }
    }
  }

  return { riverMask, lakeMask, riverCount };
}

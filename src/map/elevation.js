/**
 * Rôle : Relief plein format sur un choix de lignes (niveau de la mer, retouche tectonique des terres, plaques, vieux massifs, hypsométrie) et distance côtière.
 * Exports : countLandLevels, computeSeaPivot, applyLandDelta, dryPuddles, raiseDryTiles, synthesizeElevation, computeCoastDistance.
 * Dépendances : src/config/constants.js, src/core/noise.js, plates.js, det-math.js.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import * as DMath from '../core/det-math.js';
import { clamp01, ridgedFbm, smoothstep } from '../core/noise.js';
import { PLATE_PROFILES } from './plates.js';

// Gains du relief tectonique (chaînes de collision/subduction, plateaux) appliqués au-dessus des basses terres
const OROGENY_GAIN = 0.75;
const PLATEAU_GAIN = 0.22;
const ROLLING_HILLS = 0.35;
// Montée des basses terres vers l'intérieur : faible, comme les grandes plaines terrestres
const PLAIN_RISE = 0.112;
// Montée du champ terrestre du rivage au cœur des terres : le niveau de la mer, qui dessine les côtes, en noie le pied
const INLAND_RISE = 0.36;
// Les plaines basses restent émergées : le grain du relief y creuserait des étangs salés
const LAND_FLOOR = SEA_LEVEL + 0.002;

/** Répartition du champ terrestre en 256 niveaux ; celles de plusieurs bandes s'additionnent. */
export function countLandLevels(baseLand) {
  const bins = new Int32Array(256);
  for (let i = 0; i < baseLand.length; i++) {
    bins[Math.min(255, Math.max(0, (baseLand[i] * 255) | 0))]++;
  }
  return bins;
}

/** Niveau du champ terrestre sous lequel se trouve la part de mer visée (percentile). */
export function computeSeaPivot(bins, size, targetLandRatio) {
  const targetWater = Math.floor(size * (1 - targetLandRatio));
  let acc = 0;
  for (let b = 0; b < 256; b++) {
    acc += bins[b];
    if (acc >= targetWater) return Math.max(1, b);
  }
  return 107;
}

/** Retouche tectonique des terres (arcs d'îles, rifts, fosses) ; les ajouts reçoivent un contour fractal plein format au lieu d'un fondu lisse. */
export function applyLandDelta({ width, height, aspect, rows, baseLand, landDelta, sampleHalf, detailNoise }) {
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r];
    const row = r * width;
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      let delta = sampleHalf(landDelta, x, y);
      if (delta === 0) continue;
      if (delta > 0) {
        const nx = (x / width) * aspect;
        const grain = detailNoise(nx * 38 + 1.7, ny * 38 - 4.2) * 0.55 + detailNoise(nx * 90 - 3.3, ny * 90 + 8.1) * 0.25;
        delta *= Math.max(0, 0.75 + grain);
      }
      baseLand[row + x] = Math.max(0, baseLand[row + x] + delta);
    }
  }
}

// Plus grande flaque asséchée, en part de la carte ; au-delà, c'est une mer intérieure
const PUDDLE_SHARE = 0.0009;

/**
 * Creux du champ terrestre passés sous le niveau de la mer sans la rejoindre : landHalf (1 : terre) les reçoit comme terres.
 * Renvoie leurs cases demi-résolution et celles de leur bord, à tenir hors de l'eau (raiseDryTiles).
 */
export function dryPuddles(landHalf, hw, hh) {
  const limit = Math.round(hw * hh * PUDDLE_SHARE);
  const dry = new Uint8Array(landHalf.length);
  const seen = new Uint8Array(landHalf.length);
  const queue = new Int32Array(landHalf.length);
  for (let start = 0; start < landHalf.length; start++) {
    if (landHalf[start] || seen[start]) continue;
    let head = 0;
    let tail = 0;
    let touchesEdge = false;
    seen[start] = 1;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % hw;
      const cy = (cur / hw) | 0;
      if (cx === 0 || cy === 0 || cx === hw - 1 || cy === hh - 1) touchesEdge = true;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX4[d];
        const ny = cy + DY4[d];
        if (nx < 0 || nx >= hw || ny < 0 || ny >= hh) continue;
        const n = ny * hw + nx;
        if (landHalf[n] || seen[n]) continue;
        seen[n] = 1;
        queue[tail++] = n;
      }
    }
    if (touchesEdge || tail > limit) continue;
    for (let k = 0; k < tail; k++) {
      landHalf[queue[k]] = 1;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) dry[queue[k] + oy * hw + ox] = 1;
      }
    }
  }
  return dry;
}

/** Remonte juste au-dessus de la mer les cases noyées des flaques ; dry : carte demi-résolution entière, seaLevel : niveau dans le champ terrestre. */
export function raiseDryTiles({ width, hw, rows, baseLand, dry, seaLevel }) {
  for (let r = 0; r < rows.length; r++) {
    const row = r * width;
    const half = (rows[r] >> 1) * hw;
    for (let x = 0; x < width; x++) {
      if (dry[half + (x >> 1)] && baseLand[row + x] <= seaLevel) baseLand[row + x] = seaLevel + 0.004;
    }
  }
}

/** Altitude, humidité de base et grain du relief des lignes rows, une fois le niveau de la mer connu (seaShift). */
export function synthesizeElevation({
  width,
  height,
  aspect,
  archetype,
  mountainArcs,
  halfFields,
  sampleHalf,
  noises,
  rows,
  baseLand,
  pnxArr,
  pnyArr,
  orogeny,
  plateau,
  seaShift,
}) {
  const { halfBelt, halfForest } = halfFields;
  const { ridgeNoise, detailNoise } = noises;
  const size = width * rows.length;
  const invW = 1 / width;
  const invH = 1 / height;
  const elevation = new Float32Array(size);
  const moisture = new Float32Array(size);
  const detail = new Float32Array(size);
  const arcLen = mountainArcs.length;
  const oldBeltWeight = (PLATE_PROFILES[archetype] || PLATE_PROFILES.continents).oldBelt;

  const invAboveRange = 1 / INLAND_RISE;
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r];
    const ny = y * invH;
    const row = r * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const nx = x * invW;
      const shifted = clamp01(baseLand[idx] + seaShift);
      if (shifted <= SEA_LEVEL) {
        elevation[idx] = shifted;
        continue;
      }

      const pnx = pnxArr[idx];
      const pny = pnyArr[idx];
      const sx = pnx * aspect;
      const sy = pny;

      let beltInfluence = 0;
      for (let i = 0; i < arcLen; i++) {
        const m = mountainArcs[i];
        let t = ((sx - m.x1) * m.vx + (pny - m.y1) * m.vy) * m.invLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = sx - (m.x1 + t * m.vx);
        const dy = pny - (m.y1 + t * m.vy);
        const dSq = dx * dx + dy * dy;
        if (dSq < m.maxD * m.maxD) {
          const u = 1 - Math.sqrt(dSq) * m.invMaxD;
          const inf = u * u * m.height;
          if (inf > beltInfluence) beltInfluence = inf;
        }
      }

      const secondaryHills = sampleHalf(halfBelt, x, y);
      const ridge = ridgedFbm(ridgeNoise, sx * 4.8, sy * 4.8, 4, 2.15, 0.52);
      const sharpRidge = ridge * ridge;
      const rockMicro =
        detailNoise(nx * aspect * 18, ny * 18) * 0.044 +
        detailNoise(nx * aspect * 36 + 21, ny * 36 - 13) * 0.024;

      // Relief : chaînes et plateaux tectoniques, vieux massifs érodés (arcs de l'archétype), collines douces
      const oro = Math.min(1.2, sampleHalf(orogeny, x, y));
      const plat = sampleHalf(plateau, x, y);
      const tectonic = oro * (0.3 + 0.9 * sharpRidge) * OROGENY_GAIN + plat * (0.8 + 0.3 * ridge) * PLATEAU_GAIN;
      const mRaw = beltInfluence * oldBeltWeight * (0.3 + 0.7 * sharpRidge) + secondaryHills * ridge * ROLLING_HILLS;
      const above = Math.min(1, (shifted - SEA_LEVEL) * invAboveRange);
      const inlandSpan =
        archetype === 'fjords'
          ? 0.12
          : archetype === 'archipelago'
            ? 0.17
            : archetype === 'continents'
              ? 0.18
              : 0.19;
      const inlandFade = smoothstep(0.0, inlandSpan, above);
      const plainElev = SEA_LEVEL + DMath.pow(above, 0.8) * PLAIN_RISE;

      // Les cordillères tectoniques montent presque depuis le rivage, le reste s'estompe vers la côte
      const coastFade = smoothstep(0.0, 0.035, above);
      elevation[idx] = Math.max(LAND_FLOOR, clamp01(plainElev + tectonic * coastFade + mRaw * inlandFade + rockMicro * inlandFade));
      detail[idx] = rockMicro;
      moisture[idx] = clamp01(sampleHalf(halfForest, x, y) + rockMicro * 1.1);
    }
  }

  return { elevation, moisture, detail };
}

// Distance des cases de mer à la côte (plafonnée à 14) ; renvoie le nombre de pixels terrestres
export function computeCoastDistance(width, height, elevation, coastDist, bfsQ) {
  const MAX_COAST = 14;
  coastDist.fill(255);
  let qHead = 0;
  let qTail = 0;
  let totalLandPixels = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (elevation[idx] > SEA_LEVEL) {
        totalLandPixels++;
        coastDist[idx] = 0;
        if (
          (x > 0 && elevation[idx - 1] <= SEA_LEVEL) ||
          (x < width - 1 && elevation[idx + 1] <= SEA_LEVEL) ||
          (y > 0 && elevation[idx - width] <= SEA_LEVEL) ||
          (y < height - 1 && elevation[idx + width] <= SEA_LEVEL)
        ) {
          bfsQ[qTail++] = idx;
        }
      }
    }
  }

  while (qHead < qTail) {
    const cur = bfsQ[qHead++];
    const d0 = coastDist[cur];
    if (d0 >= MAX_COAST) continue;
    const cx = cur % width;
    const cy = (cur / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d];
      const ny = cy + DY4[d];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (coastDist[nIdx] === 255 && elevation[nIdx] <= SEA_LEVEL) {
          coastDist[nIdx] = d0 + 1;
          bfsQ[qTail++] = nIdx;
        }
      }
    }
  }
  return totalLandPixels;
}

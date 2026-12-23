/**
 * Rôle : Humidité : distances à la mer et à l'eau douce, vents de pluie et ombre des reliefs, puis classement par rang sur les terres.
 * Exports : seaSideDistances, computeSeaReach, computeFreshReach, sweepRainShadow, computeRawMoisture, rankMoisture, spreadMoisture.
 * Dépendances : src/config/constants.js, src/config/map-presets.js (paramètre Climat), src/core/noise.js, climate.js, det-math.js. N'appelle jamais rng().
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { CLIMATE_SHIFTS } from '../config/map-presets.js';
import * as DMath from '../core/det-math.js';
import { clamp01 } from '../core/noise.js';
import { buildLatitudeBand, bump, latitudeOf, shoreEffect } from './climate.js';

// Climat maritime : l'humidité classée par rang est décalée vers l'humide (îles noyées d'embruns et d'averses)
const MARITIME_SKEW = { archipelago: 3.2, fjords: 1.25 };
// Poids des courants côtiers : sur un archipel toutes les terres sont littorales, l'effet de façade s'estompe
const CURRENT_GAIN = { archipelago: 0.3 };
const SEA_REACH = 60;
const FRESH_REACH = 12;
const RANKS = 1024;

// Distance BFS 4-connexe depuis les tuiles sources, plafonnée à maxDist, limitée aux tuiles où canEnter est vrai
function distanceField(width, height, queue, isSource, canEnter, maxDist) {
  const size = width * height;
  const dist = new Uint8Array(size).fill(255);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (isSource(i)) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const cur = queue[head++];
    const d0 = dist[cur];
    if (d0 >= maxDist) continue;
    const cx = cur % width;
    const cy = (cur / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d];
      const ny = cy + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const n = ny * width + nx;
      if (dist[n] !== 255 || !canEnter(n)) continue;
      dist[n] = d0 + 1;
      queue[tail++] = n;
    }
  }
  return dist;
}

/** Distance de chaque terre à la mer, sans traverser les lacs. */
export function computeSeaReach({ width, height, elevation, lakeMask }) {
  return distanceField(
    width, height, new Int32Array(width * height),
    (i) => elevation[i] <= SEA_LEVEL, (i) => elevation[i] > SEA_LEVEL && !lakeMask[i], SEA_REACH
  );
}

/** Distance de chaque terre à l'eau douce (rivières, fleuves, lacs). */
export function computeFreshReach({ width, height, elevation, riverMask, lakeMask }) {
  return distanceField(
    width, height, new Int32Array(width * height),
    (i) => riverMask[i] || (lakeMask[i] && elevation[i] > SEA_LEVEL),
    (i) => elevation[i] > SEA_LEVEL && !lakeMask[i], FRESH_REACH
  );
}

// Distance à la mer vers l'ouest et vers l'est, ligne par ligne (façades océaniques)
export function seaSideDistances(width, elevation) {
  const west = new Uint8Array(elevation.length);
  const east = new Uint8Array(elevation.length);
  for (let row = 0; row < elevation.length; row += width) {
    let d = 255;
    for (let x = 0; x < width; x++) {
      d = elevation[row + x] <= SEA_LEVEL ? 0 : Math.min(255, d + 1);
      west[row + x] = d;
    }
    d = 255;
    for (let x = width - 1; x >= 0; x--) {
      d = elevation[row + x] <= SEA_LEVEL ? 0 : Math.min(255, d + 1);
      east[row + x] = d;
    }
  }
  return { west, east };
}

// Vents dominants des 3 cellules (alizés d'est, vents d'ouest, vents polaires d'est) balayés ligne par ligne
export function sweepRainShadow({ width, height, elevation, lakeMask, seedNum, archetype }) {
  const band = buildLatitudeBand(seedNum, archetype);
  const rain = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const lat = latitudeOf(y / height, band);
    const eastward = lat >= 1 / 3 && lat < 2 / 3;
    const row = y * width;
    let h = 1;
    let prevE = SEA_LEVEL;
    for (let k = 0; k < width; k++) {
      const x = eastward ? k : width - 1 - k;
      const idx = row + x;
      const e = elevation[idx];
      if (e <= SEA_LEVEL || lakeMask[idx]) {
        h += (1 - h) * 0.06;
        prevE = SEA_LEVEL;
      } else {
        const rise = e - prevE;
        if (rise > 0) h -= rise * 3.6;
        h *= 0.9968;
        if (h < 0.04) h = 0.04;
        prevE = e;
      }
      rain[idx] = h;
    }
  }

  // Flou vertical pour fondre les balayages de lignes voisines
  const out = new Float32Array(width * height);
  const R = 6;
  // Mené ligne à ligne, une somme glissante par colonne
  const sums = new Float64Array(width);
  let n = 0;
  for (let y = 0; y < Math.min(height, R); y++) {
    for (let x = 0; x < width; x++) sums[x] += rain[y * width + x];
    n++;
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const add = y + R;
    const rem = y - R - 1;
    if (add < height) {
      for (let x = 0; x < width; x++) sums[x] += rain[add * width + x];
      n++;
    }
    if (rem >= 0) {
      for (let x = 0; x < width; x++) sums[x] -= rain[rem * width + x];
      n--;
    }
    for (let x = 0; x < width; x++) out[row + x] = sums[x] / n;
  }
  return out;
}

// Précipitations zonales terrestres : maxima à l'équateur et au front polaire, minima aux tropiques et aux pôles
function zonalRain(lat) {
  return 0.5 + 0.5 * DMath.cos(lat * Math.PI * 3);
}

/** Humidité brute d'un choix de lignes (tous les tableaux les contiennent à la suite) et sa répartition, à additionner entre bandes. */
export function computeRawMoisture({
  archetype, elevation, lakeMask, latitude, west, east, rain, baseMoisture, seaReach, freshReach,
}) {
  const currentGain = CURRENT_GAIN[archetype] ?? 1;
  const raw = new Float32Array(elevation.length);
  const bins = new Uint32Array(RANKS);
  let landCount = 0;
  for (let i = 0; i < raw.length; i++) {
    if (elevation[i] <= SEA_LEVEL || lakeMask[i]) continue;
    const coastal = 1 - Math.min(SEA_REACH, seaReach[i]) / SEA_REACH;
    const fresh = 1 - Math.min(FRESH_REACH, freshReach[i]) / FRESH_REACH;
    const lat = latitude[i];
    // Façade est chaude et humide aux tropiques (Floride, Chine du Sud), façade ouest desséchée
    const subtropic = bump(lat, 0.27, 0.15);
    const currents = (-shoreEffect(west[i]) * subtropic * 0.3 + shoreEffect(east[i]) * subtropic * 0.12) * currentGain;
    const v = clamp01(
      rain[i] * 0.34 + baseMoisture[i] * 0.24 + coastal * 0.13 + fresh * 0.1 + zonalRain(lat) * 0.26 + currents
    );
    raw[i] = v;
    bins[Math.min(RANKS - 1, (v * (RANKS - 1)) | 0)]++;
    landCount++;
  }
  return { raw, bins, landCount };
}

/** Rang de chaque niveau d'humidité parmi toutes les terres : répartition des biomes stable d'une graine à l'autre. */
export function rankMoisture(bins, landCount) {
  const rank = new Float32Array(RANKS);
  let acc = 0;
  for (let b = 0; b < RANKS; b++) {
    rank[b] = landCount > 0 ? (acc + bins[b] * 0.5) / landCount : 0.5;
    acc += bins[b];
  }
  return rank;
}

/** Humidité définitive et proximité de l'eau d'un choix de lignes, une fois les rangs de la carte entière connus. */
export function spreadMoisture({ archetype, climate, elevation, lakeMask, raw, rank, seaReach, freshReach }) {
  const skew = MARITIME_SKEW[archetype] ?? 1;
  const { dryness } = CLIMATE_SHIFTS[climate] || CLIMATE_SHIFTS.natural;
  const moisture = new Float32Array(raw.length);
  const waterNear = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    if (elevation[i] <= SEA_LEVEL || lakeMask[i]) continue;
    const m = 1 - DMath.pow(1 - rank[Math.min(RANKS - 1, (raw[i] * (RANKS - 1)) | 0)], skew);
    moisture[i] = dryness === 1 ? m : DMath.pow(m, dryness);
    waterNear[i] = Math.min(seaReach[i], freshReach[i]);
  }
  return { moisture, waterNear };
}

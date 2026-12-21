/**
 * Rôle : Climat : température (latitude, altitude, courants) et humidité (3 cellules de circulation, ombre pluviométrique, côtes, eau douce).
 * Exports : buildLatitudeBand, latitudeOf, prevailingWind, coastalCurrentAt, computeClimate.
 * Dépendances : src/config/constants.js, src/config/map-presets.js (paramètre Climat), src/config/terrain.js, src/core/noise.js. N'appelle jamais rng() : les graines existantes gardent leur relief.
 */

import { DX4, DY4, SEA_LEVEL } from '../config/constants.js';
import { CLIMATE_SHIFTS } from '../config/map-presets.js';
import { TERRAIN } from '../config/terrain.js';
import { clamp01, fbm } from '../core/noise.js';

// Bande de latitudes couverte par archétype : [centre min, centre max, étendue], 0 = équateur, 1 = pôle
const LATITUDE_BANDS = {
  continents: [0.22, 0.6, 0.85],
  pangea: [0.32, 0.5, 0.95],
  archipelago: [0.06, 0.2, 0.45],
  fjords: [0.62, 0.78, 0.42],
};
// Climat maritime : l'humidité classée par rang est décalée vers l'humide (îles noyées d'embruns et d'averses)
const MARITIME_SKEW = { archipelago: 3.2, fjords: 1.25 };
// Poids des courants côtiers : sur un archipel toutes les terres sont littorales, l'effet de façade s'estompe
const CURRENT_GAIN = { archipelago: 0.3 };
const SEA_REACH = 60;
const FRESH_REACH = 12;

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

// Bande de latitudes de la carte, dérivée de la graine sans tirage rng()
export function buildLatitudeBand(seedNum, archetype) {
  const [cMin, cMax, span] = LATITUDE_BANDS[archetype] || LATITUDE_BANDS.continents;
  return {
    center: cMin + (cMax - cMin) * ((seedNum & 0xff) / 255),
    span,
    flip: (seedNum >>> 8) & 1 ? 1 : -1,
  };
}

// Latitude absolue d'une ligne : 0 équateur, 1/3 tropiques (30°), 2/3 cercle polaire (60°), 1 pôle
export function latitudeOf(ny, band) {
  return Math.min(1, Math.abs(band.center + (ny - 0.5) * band.span * band.flip));
}

// Vent dominant d'une ligne : 3 cellules (alizés, vents d'ouest, vents polaires), calmes près des limites de cellules.
// Renvoie la direction vers laquelle souffle le vent (repère écran, y vers le bas) et sa force entre 0 et 1.
export function prevailingWind(y, height, band) {
  const ny = y / height;
  const lat = latitudeOf(ny, band);
  const poleward = Math.sign(latitudeOf(Math.min(1, ny + 0.01), band) - latitudeOf(Math.max(0, ny - 0.01), band)) || 1;
  const cell = lat < 1 / 3 ? 0 : lat < 2 / 3 ? 1 : 2;
  // Calmes : limites de cellules (30° et 60°) et pot-au-noir équatorial, plus étroit
  const edge = Math.min(Math.abs(lat - 1 / 3), Math.abs(lat - 2 / 3), lat + 0.035);
  const strength = Math.min(1, edge / 0.07) * (cell === 2 ? 0.75 : 1);
  const dx = cell === 1 ? 1 : -1;
  const dy = (cell === 1 ? 0.32 : -0.32) * poleward;
  const n = Math.hypot(dx, dy);
  return { dx: dx / n, dy: dy / n, strength, cell, lat, poleward };
}

function isOpenSea(map, idx) {
  const t = map.terrain[idx];
  return t === TERRAIN.DEEP_OCEAN || t === TERRAIN.SHALLOW_WATER;
}

// Courant côtier des basses latitudes sur une tuile de mer proche du rivage : froid le long des façades ouest
// (vers l'équateur), chaud le long des façades est (vers le pôle). Renvoie 'cold', 'warm' ou null.
export function coastalCurrentAt(map, idx, probe) {
  const band = map.latitudeBand;
  if (!band || !isOpenSea(map, idx)) return null;
  const { width, height, coastDist } = map;
  const row = (idx / width) | 0;
  const xi = idx - row * width;
  if (latitudeOf(row / height, band) > 0.46 || coastDist[idx] < 2 || coastDist[idx] > 7) return null;
  const landEast = xi + probe < width && !isOpenSea(map, idx + probe);
  const landWest = xi - probe >= 0 && !isOpenSea(map, idx - probe);
  if (landEast === landWest) return null;
  return landEast ? 'cold' : 'warm';
}

// Précipitations zonales terrestres : maxima à l'équateur et au front polaire, minima aux tropiques et aux pôles
function zonalRain(lat) {
  return 0.5 + 0.5 * Math.cos(lat * Math.PI * 3);
}

function bump(x, center, half) {
  const t = (x - center) / half;
  return t * t >= 1 ? 0 : (1 - t * t) * (1 - t * t);
}

// Distance à la mer vers l'ouest et vers l'est, ligne par ligne (façades océaniques)
function seaSideDistances(width, height, elevation) {
  const west = new Uint8Array(width * height);
  const east = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * width;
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
function sweepRainShadow(width, height, elevation, lakeMask, band) {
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
  for (let x = 0; x < width; x++) {
    let acc = 0;
    let n = 0;
    for (let y = 0; y < Math.min(height, R); y++) {
      acc += rain[y * width + x];
      n++;
    }
    for (let y = 0; y < height; y++) {
      const add = y + R;
      const rem = y - R - 1;
      if (add < height) { acc += rain[add * width + x]; n++; }
      if (rem >= 0) { acc -= rain[rem * width + x]; n--; }
      out[y * width + x] = acc / n;
    }
  }
  return out;
}

export function computeClimate({
  width,
  height,
  aspect,
  archetype,
  climate,
  seedNum,
  elevation,
  riverMask,
  lakeMask,
  baseMoisture,
  climateNoise,
  queue,
}) {
  const size = width * height;
  const band = buildLatitudeBand(seedNum, archetype);
  const { west, east } = seaSideDistances(width, height, elevation);
  const currentGain = CURRENT_GAIN[archetype] ?? 1;
  const skew = MARITIME_SKEW[archetype] ?? 1;
  const { scale, offset, dryness } = CLIMATE_SHIFTS[climate] || CLIMATE_SHIFTS.natural;

  // Courants : façade ouest froide aux tropiques (Atacama, Namib), douce aux latitudes moyennes (Europe) ;
  // façade est chaude et humide aux tropiques (Floride, Chine du Sud)
  const westCoast = (i) => Math.max(0, 1 - west[i] / 14);
  const eastCoast = (i) => Math.max(0, 1 - east[i] / 14);

  const temperature = new Float32Array(size);
  const latitude = new Float32Array(size);
  const invAbove = 1 / (1 - SEA_LEVEL);
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const wobble = fbm(climateNoise, (x / width) * aspect * 2.4, ny * 2.4, 3) * 0.08;
      const lat = Math.min(1, Math.max(0, latitudeOf(ny, band) + wobble));
      const alt = Math.max(0, elevation[idx] - SEA_LEVEL) * invAbove;
      const current = westCoast(idx) * (bump(lat, 0.55, 0.14) * 0.06 - bump(lat, 0.27, 0.14) * 0.05);
      latitude[idx] = lat;
      temperature[idx] = (1 - Math.pow(lat, 1.35) - alt * 0.75 + current) * scale + offset;
    }
  }

  const isLand = (i) => elevation[i] > SEA_LEVEL && !lakeMask[i];
  const seaDist = distanceField(width, height, queue, (i) => elevation[i] <= SEA_LEVEL, isLand, SEA_REACH);
  const freshDist = distanceField(
    width, height, queue, (i) => riverMask[i] || (lakeMask[i] && elevation[i] > SEA_LEVEL), isLand, FRESH_REACH
  );
  const rain = sweepRainShadow(width, height, elevation, lakeMask, band);

  // Humidité brute puis normalisation par rang sur les terres : répartition des biomes stable d'une graine à l'autre
  const raw = new Float32Array(size);
  const bins = new Uint32Array(1024);
  let landCount = 0;
  for (let i = 0; i < size; i++) {
    if (!isLand(i)) continue;
    const coastal = 1 - Math.min(SEA_REACH, seaDist[i]) / SEA_REACH;
    const fresh = 1 - Math.min(FRESH_REACH, freshDist[i]) / FRESH_REACH;
    const lat = latitude[i];
    const subtropic = bump(lat, 0.27, 0.15);
    const currents = (-westCoast(i) * subtropic * 0.3 + eastCoast(i) * subtropic * 0.12) * currentGain;
    const v = clamp01(
      rain[i] * 0.34 + baseMoisture[i] * 0.24 + coastal * 0.13 + fresh * 0.1 + zonalRain(lat) * 0.26 + currents
    );
    raw[i] = v;
    bins[Math.min(1023, (v * 1023) | 0)]++;
    landCount++;
  }
  const rank = new Float32Array(1024);
  let acc = 0;
  for (let b = 0; b < 1024; b++) {
    rank[b] = landCount > 0 ? (acc + bins[b] * 0.5) / landCount : 0.5;
    acc += bins[b];
  }
  const moisture = new Float32Array(size);
  const waterNear = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if (!isLand(i)) continue;
    const m = 1 - Math.pow(1 - rank[Math.min(1023, (raw[i] * 1023) | 0)], skew);
    moisture[i] = dryness === 1 ? m : Math.pow(m, dryness);
    waterNear[i] = Math.min(seaDist[i], freshDist[i]);
  }

  return { temperature, moisture, waterNear };
}

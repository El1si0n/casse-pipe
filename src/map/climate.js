/**
 * Rôle : Climat : bande de latitudes, vents dominants, courants côtiers et température (latitude, altitude, courants) sur un choix de lignes.
 * Exports : buildLatitudeBand, latitudeOf, prevailingWind, coastalCurrentAt, bump, shoreEffect, prepareLatitudes, computeTemperature.
 * Dépendances : src/config/constants.js, src/config/map-presets.js (paramètre Climat), src/config/terrain.js, src/core/noise.js, det-math.js. N'appelle jamais rng().
 */

import { SEA_LEVEL } from '../config/constants.js';
import { CLIMATE_SHIFTS } from '../config/map-presets.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { fbm } from '../core/noise.js';

// Bande de latitudes couverte par archétype : [centre min, centre max, étendue], 0 = équateur, 1 = pôle
const LATITUDE_BANDS = {
  continents: [0.22, 0.6, 0.85],
  pangea: [0.32, 0.5, 0.95],
  archipelago: [0.06, 0.2, 0.45],
  fjords: [0.62, 0.78, 0.42],
};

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
  const n = DMath.hypot(dx, dy);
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

/** Cloche à support borné, centrée sur center et nulle au-delà de half. */
export function bump(x, center, half) {
  const t = (x - center) / half;
  return t * t >= 1 ? 0 : (1 - t * t) * (1 - t * t);
}

// Courants côtiers : effet d'une façade, maximal au rivage et nul à 14 cases de la mer
export function shoreEffect(distance) {
  return Math.max(0, 1 - distance / 14);
}

/**
 * Part de la température des lignes rows qui ne dépend que de leur position : préparable avant que le relief soit définitif.
 * latitude (ondulée par un bruit), zonal (chaleur de la latitude), coastShift (courant de la façade ouest).
 */
export function prepareLatitudes({ width, height, aspect, seedNum, archetype, rows, climateNoise }) {
  const band = buildLatitudeBand(seedNum, archetype);
  const size = width * rows.length;
  const latitude = new Float32Array(size);
  const zonal = new Float64Array(size);
  const coastShift = new Float64Array(size);
  for (let r = 0; r < rows.length; r++) {
    const ny = rows[r] / height;
    const row = r * width;
    const lat0 = latitudeOf(ny, band);
    for (let x = 0; x < width; x++) {
      const wobble = fbm(climateNoise, (x / width) * aspect * 2.4, ny * 2.4, 3) * 0.08;
      const lat = Math.min(1, Math.max(0, lat0 + wobble));
      latitude[row + x] = lat;
      zonal[row + x] = 1 - DMath.pow(lat, 1.35);
      // Façade ouest froide aux tropiques (Atacama, Namib), douce aux latitudes moyennes (Europe)
      coastShift[row + x] = bump(lat, 0.55, 0.14) * 0.06 - bump(lat, 0.27, 0.14) * 0.05;
    }
  }
  return { latitude, zonal, coastShift };
}

/** Température des lignes préparées par prepareLatitudes ; elevation et west contiennent ces lignes à la suite. */
export function computeTemperature({ climate, elevation, west, zonal, coastShift }) {
  const { scale, offset } = CLIMATE_SHIFTS[climate] || CLIMATE_SHIFTS.natural;
  const temperature = new Float32Array(elevation.length);
  const invAbove = 1 / (1 - SEA_LEVEL);
  for (let i = 0; i < temperature.length; i++) {
    const alt = Math.max(0, elevation[i] - SEA_LEVEL) * invAbove;
    temperature[i] = (zonal[i] - alt * 0.75 + shoreEffect(west[i]) * coastShift[i]) * scale + offset;
  }
  return temperature;
}

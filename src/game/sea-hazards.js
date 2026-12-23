/**
 * Rôle : Mer selon ses fonds : zone de navigation, vitesse, aggravation saisonnière, tirage des tempêtes et naufrages, risque estimé d'une route.
 * Exports : seaZoneAt, seaSpeedAt, seaHazardMult, rollSeaPeril, stormLossShare, estimateRouteRisk.
 * Dépendances : src/config/ocean.js, src/config/terrain.js, src/core/noise.js, det-math.js.
 */

import {
  OPEN_SEA_DEPTH, SEA_FEATURE, SEA_HAZARD, SEA_PERIL_MULT, SEA_STORM_LOSS, SEA_ZONES, SHELF_BREAK_DEPTH,
  TRENCH_DEPTH,
} from '../config/ocean.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { smoothstep } from '../core/noise.js';

// Zone de navigation d'une case ; null hors de la mer libre (terre, banquise, lac, fleuve : eaux calmes)
export function seaZoneAt(map, idx) {
  const depth = map.seaDepth ? map.seaDepth[idx] : 0;
  if (!depth || map.terrain[idx] === TERRAIN.SEA_ICE) return null;
  if (depth > TRENCH_DEPTH || map.seaFeature[idx] === SEA_FEATURE.TRENCH) return SEA_ZONES.trench;
  if (depth > OPEN_SEA_DEPTH) return SEA_ZONES.open;
  if (depth > SHELF_BREAK_DEPTH) return SEA_ZONES.slope;
  return SEA_ZONES.shelf;
}

function tileIndex(map, x, y) {
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(map.height - 1, Math.floor(y)));
  return ty * map.width + tx;
}

// Multiplicateur de vitesse sur l'eau au point (x, y) : prudence sur le plateau, vents portants au large
export function seaSpeedAt(map, x, y) {
  const zone = seaZoneAt(map, tileIndex(map, x, y));
  return zone ? zone.speed : 1;
}

// Risque réglé pour la partie, puis coups de vent d'hiver sur les mers froides, cyclones de la saison des pluies sur les mers chaudes
export function seaHazardMult(state, idx) {
  const season = state.season;
  const temps = state.map.temperature;
  const base = SEA_PERIL_MULT[state.rules.seaPerils];
  if (base === 0 || !season || !temps) return base;
  const t = temps[idx];
  const cold = smoothstep(SEA_HAZARD.coldSeaBelow, SEA_HAZARD.coldSeaBelow - 0.15, t);
  const warm = smoothstep(SEA_HAZARD.warmSeaAbove, SEA_HAZARD.warmSeaAbove + 0.12, t);
  return base * (1 + SEA_HAZARD.winterColdGain * season.winter * cold + SEA_HAZARD.monsoonWarmGain * season.monsoon * warm);
}

/**
 * Tirage du péril pour `distance` pixels parcourus en (x, y) : 'wreck' (naufrage), 'storm' (tempête) ou null.
 * Un seul tirage du PRNG de la partie, et aucun sur les eaux sans risque.
 */
export function rollSeaPeril(state, x, y, distance) {
  if (distance <= 0) return null;
  const idx = tileIndex(state.map, x, y);
  const zone = seaZoneAt(state.map, idx);
  if (!zone || (zone.storm === 0 && zone.wreck === 0)) return null;
  const mult = seaHazardMult(state, idx) * distance;
  if (mult === 0) return null;
  const pWreck = zone.wreck * mult;
  const pStorm = zone.storm * mult;
  const r = state.rng();
  if (r < pWreck) return 'wreck';
  if (r < pWreck + pStorm) return 'storm';
  return null;
}

// Part des troupes emportée par une tempête
export function stormLossShare(state) {
  return SEA_STORM_LOSS[0] + state.rng() * (SEA_STORM_LOSS[1] - SEA_STORM_LOSS[0]);
}

// Risque d'une route maritime (liste de points) à la saison du moment : probabilités cumulées de tempête et de naufrage
export function estimateRouteRisk(state, path) {
  if (!path || path.length < 2) return { storm: 0, wreck: 0 };
  let keepStorm = 1;
  let keepWreck = 1;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const len = DMath.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(len / 3));
    for (let s = 0; s < steps; s++) {
      const k = (s + 0.5) / steps;
      const idx = tileIndex(state.map, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
      const zone = seaZoneAt(state.map, idx);
      if (!zone) continue;
      const mult = seaHazardMult(state, idx) * (len / steps);
      keepStorm *= 1 - Math.min(1, zone.storm * mult);
      keepWreck *= 1 - Math.min(1, zone.wreck * mult);
    }
  }
  return { storm: 1 - keepStorm, wreck: 1 - keepWreck };
}

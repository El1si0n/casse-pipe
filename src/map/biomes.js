/**
 * Rôle : Choix du biome d'une tuile terrestre (diagramme de Whittaker simplifié : relief, température, humidité, eau proche).
 * Exports : pickLandTerrain, isLowlandBiome.
 * Dépendances : src/config/constants.js, src/config/terrain.js.
 */

import { SEA_LEVEL } from '../config/constants.js';
import { TERRAIN } from '../config/terrain.js';

const LOWLAND = new Uint8Array(32);
[
  TERRAIN.PLAINS, TERRAIN.FOREST, TERRAIN.MARSH, TERRAIN.STEPPE,
  TERRAIN.DESERT, TERRAIN.JUNGLE, TERRAIN.TAIGA, TERRAIN.TUNDRA,
].forEach((t) => { LOWLAND[t] = 1; });

export function isLowlandBiome(tid) {
  return LOWLAND[tid] === 1;
}

// e : élévation ; t : température (altitude incluse, ~0 polaire, ~1 équatoriale) ; m : rang d'humidité 0..1 ;
// waterNear : distance à l'eau la plus proche ; slope : pente locale. Collines au-delà de 0.58 (0.565 en v1, environ 7 points de terres en moins).
export function pickLandTerrain(e, t, m, waterNear, slope) {
  if (e > 0.785) return TERRAIN.PEAK;
  if (e > 0.675) return TERRAIN.MOUNTAIN;
  if (t < 0.06) return TERRAIN.GLACIER;
  if (e > 0.58) return TERRAIN.HIGHLANDS;

  // Zones humides : basses terres plates, gorgées d'eau, au bord d'un fleuve, d'un lac ou d'un delta
  if (waterNear <= 5 && m > 0.6 && e < SEA_LEVEL + 0.07 && t > 0.2 && slope < 0.02) return TERRAIN.MARSH;

  if (t < 0.2) return m > 0.55 ? TERRAIN.TAIGA : TERRAIN.TUNDRA;
  if (t < 0.36) {
    if (m > 0.45) return TERRAIN.TAIGA;
    return m > 0.16 ? TERRAIN.PLAINS : TERRAIN.STEPPE;
  }
  if (t < 0.66) {
    if (m > 0.6) return TERRAIN.FOREST;
    if (m > 0.22) return TERRAIN.PLAINS;
    // Déserts froids d'intérieur, à l'abri des chaînes de montagnes
    return m > 0.07 || t < 0.5 ? TERRAIN.STEPPE : TERRAIN.DESERT;
  }
  if (m > 0.7) return TERRAIN.JUNGLE;
  if (m > 0.42) return TERRAIN.PLAINS;
  return m > 0.22 ? TERRAIN.STEPPE : TERRAIN.DESERT;
}

/**
 * Rôle : Orchestrateur pur du pipeline de génération v2 en étapes (relief et eaux, fonds marins, climat, biomes et rendu de base), composables en série ou en parallèle.
 * Exports : generateMap, generateLandStage, climateJob, runClimateJob, finishMap, MAP_PRESETS.
 * Dépendances : src/config/map-presets.js, src/core/noise.js, tectonics, elevation, erosion, hydrology, bathymetry, climate, classify, fertility, base-layers.
 */

import { LAND_SHARES, MAP_PRESETS } from '../config/map-presets.js';
import { TERRAIN } from '../config/terrain.js';
import { createNoise2D, createRng, hashSeed } from '../core/noise.js';
import { bakeLandscapePixels, bakePoliticalPixels } from './base-layers.js';
import { buildTectonicPrimitives } from './tectonics.js';
import { buildHalfResFields, computeCoastDistance, synthesizeElevationAndCoasts } from './elevation.js';
import { erodeTerrain } from './erosion.js';
import { computeHydrology } from './hydrology.js';
import { computeBathymetry } from './bathymetry.js';
import { buildLatitudeBand, computeClimate } from './climate.js';
import { classifyTerrainAndLandmasses } from './classify.js';
import { computeFertility } from './fertility.js';

export { MAP_PRESETS };

// Bruit propre au climat : il ne consomme aucun tirage de rng() et se recrée à l'identique dans un autre Worker
const CLIMATE_NOISE_SALT = 0x2545f491;

/**
 * Carte complète en série (repli sans Worker et Worker sans auxiliaire).
 * bakePolitical = false laisse le calque Politique à préparer plus tard (bakePoliticalPixels).
 */
export function generateMap(params = {}, { bakePolitical = true } = {}) {
  const land = generateLandStage(params);
  const sea = computeSeaStage(land);
  const climate = runClimateJob(climateJob(land));
  return finishMap(land, sea, climate, { bakePolitical });
}

/** Relief, érosion, distance côtière et hydrologie : tous les tirages rng() de la génération ont lieu ici. */
export function generateLandStage({
  width = 560,
  height = 360,
  seed = 'NORD-2026',
  archetype = 'continents',
  landShare = 'normal',
  climate = 'natural',
  soil = 'normal',
} = {}) {
  const seedNum = hashSeed(seed);
  const rng = createRng(seedNum);

  const noises = {
    warpXNoise: createNoise2D(seedNum ^ 0x1b873593),
    warpYNoise: createNoise2D(seedNum ^ 0x85ebca6b),
    coastNoise: createNoise2D(seedNum ^ 0xc2b2ae35),
    ridgeNoise: createNoise2D(seedNum ^ 0x27d4eb2f),
    beltNoise: createNoise2D(seedNum ^ 0x7f4a7c15),
    forestNoise: createNoise2D(seedNum ^ 0x165667b1),
    detailNoise: createNoise2D(seedNum ^ 0x9e3779b9),
    meanderNoise: createNoise2D(seedNum ^ 0x517cc1b7),
  };

  const aspect = width / height;
  const { spread, emerged } = LAND_SHARES[landShare] || LAND_SHARES.normal;
  const primitives = buildTectonicPrimitives(archetype, aspect, rng, spread);
  const halfFields = buildHalfResFields(width, height, aspect, noises);
  const { elevation, moisture: noiseMoisture, detail, coastDist, bfsQ, plateField, seafloor } =
    synthesizeElevationAndCoasts({
      width,
      height,
      aspect,
      archetype,
      seedNum,
      emerged,
      primitives,
      halfFields,
      noises,
    });

  // Érosion fluviale avant l'hydrologie : les rivières coulent ensuite dans les vallées creusées, fjords et rias noyés
  erodeTerrain({ width, height, elevation, seedNum, archetype });
  const totalLandPixels = computeCoastDistance(width, height, elevation, coastDist, bfsQ);

  const { riverMask, lakeMask, fleuveMask, deltaMask, riverCount } = computeHydrology({
    width,
    height,
    archetype,
    elevation,
    coastDist,
    totalLandPixels,
    sampleHalf: halfFields.sampleHalf,
    halfMeander: halfFields.halfMeander,
    detailNoise: noises.detailNoise,
    rng,
  });

  return {
    width, height, seed, archetype, climate, soil, seedNum, aspect, noises, halfFields,
    elevation, noiseMoisture, detail, coastDist, bfsQ, plateField, seafloor,
    riverMask, lakeMask, fleuveMask, deltaMask, riverCount,
  };
}

/** Fonds marins sur les côtes définitives : profondeur en mètres et reliefs remarquables, sans tirage rng(). */
export function computeSeaStage(land) {
  return computeBathymetry({
    width: land.width,
    height: land.height,
    elevation: land.elevation,
    riverMask: land.riverMask,
    fleuveMask: land.fleuveMask,
    deltaMask: land.deltaMask,
    plateField: land.plateField,
    seafloor: land.seafloor,
    sampleHalf: land.halfFields.sampleHalf,
    detailNoise: land.noises.detailNoise,
    seedNum: land.seedNum,
  });
}

/** Entrées du climat, uniquement des valeurs et tableaux typés : transmissibles telles quelles à un autre Worker. */
export function climateJob(land) {
  const { width, height, aspect, archetype, climate, seedNum, elevation, riverMask, lakeMask, noiseMoisture } = land;
  return { width, height, aspect, archetype, climate, seedNum, elevation, riverMask, lakeMask, baseMoisture: noiseMoisture };
}

/** Climat (température, humidité, eau proche) : indépendant des fonds marins, calculable en parallèle. */
export function runClimateJob(job) {
  return computeClimate({
    ...job,
    climateNoise: createNoise2D(job.seedNum ^ CLIMATE_NOISE_SALT),
    queue: new Int32Array(job.width * job.height),
  });
}

/** Biomes, fertilité, emprise des terres et calques de fond, une fois fonds marins et climat connus. */
export function finishMap(land, sea, climate, { bakePolitical = true } = {}) {
  const { width, height, seed, archetype, soil, seedNum, elevation, detail, coastDist, bfsQ, plateField } = land;
  const { riverMask, lakeMask, fleuveMask, deltaMask, riverCount } = land;
  const { seaDepth, seaFeature } = sea;
  const { temperature, moisture, waterNear } = climate;

  const { terrain, shade, landComponent, totalPassableLand } = classifyTerrainAndLandmasses({
    width,
    height,
    elevation,
    moisture,
    temperature,
    waterNear,
    detail,
    coastDist,
    seaDepth,
    riverMask,
    lakeMask,
    fleuveMask,
    deltaMask,
    bfsQ,
  });

  // Limons des crues et terres bien arrosées : poids des tuiles dans le plafond de troupes
  const fertility = computeFertility({ width, height, terrain, temperature, moisture, soil, queue: bfsQ });

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let foundLand = false;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (terrain[row + x] >= TERRAIN.RIVER) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        foundLand = true;
      }
    }
  }
  const landBounds = foundLand
    ? { minX, maxX, minY, maxY, cx: (minX + maxX + 1) * 0.5, cy: (minY + maxY + 1) * 0.5 }
    : { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1, cx: width * 0.5, cy: height * 0.5 };

  const mapData = {
    width,
    height,
    seed: String(seed),
    archetype,
    terrain,
    elevation,
    moisture,
    temperature,
    fertility,
    shade,
    coastDist,
    seaDepth,
    seaFeature,
    landComponent,
    landBounds,
    totalPassableLand,
    riverCount,
    // Bande de latitude (vents, courants) et plaques tectoniques : lectures de la vue Atlas, sans tirage rng()
    latitudeBand: buildLatitudeBand(seedNum, archetype),
    plateField: {
      hw: plateField.hw,
      hh: plateField.hh,
      ids: plateField.ids,
      plates: plateField.plates.map((p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, continental: p.continental })),
    },
  };

  mapData.landscapePixels = bakeLandscapePixels(mapData);
  mapData.politicalPixels = bakePolitical ? bakePoliticalPixels(mapData) : null;
  return mapData;
}

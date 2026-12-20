/**
 * Rôle : Orchestrateur pur du pipeline de génération procédurale de carte.
 * Exports : generateMap, MAP_PRESETS.
 * Dépendances : src/config/map-presets.js, src/core/noise.js, tectonics, elevation, hydrology, classify, base-layers.
 */

import { MAP_PRESETS } from '../config/map-presets.js';
import { TERRAIN } from '../config/terrain.js';
import { createNoise2D, createRng, hashSeed } from '../core/noise.js';
import { bakeBaseLayerBuffers } from './base-layers.js';
import { buildTectonicPrimitives } from './tectonics.js';
import { buildHalfResFields, synthesizeElevationAndCoasts } from './elevation.js';
import { computeHydrology } from './hydrology.js';
import { classifyTerrainAndLandmasses } from './classify.js';

export { MAP_PRESETS };

export function generateMap({
  width = 560,
  height = 360,
  seed = 'NORD-2026',
  archetype = 'continents',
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
  const primitives = buildTectonicPrimitives(archetype, aspect, rng);
  const halfFields = buildHalfResFields(width, height, aspect, noises);
  const { elevation, moisture, detail, coastDist, totalLandPixels, bfsQ } =
    synthesizeElevationAndCoasts({
      width,
      height,
      aspect,
      archetype,
      primitives,
      halfFields,
      noises,
    });

  const { riverMask, lakeMask, riverCount } = computeHydrology({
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

  const { terrain, shade, landComponent, totalPassableLand } = classifyTerrainAndLandmasses({
    width,
    height,
    elevation,
    moisture,
    detail,
    coastDist,
    riverMask,
    lakeMask,
    bfsQ,
  });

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
    shade,
    coastDist,
    landComponent,
    landBounds,
    totalPassableLand,
    riverCount,
  };

  const { reliefPixels, tacticalPixels } = bakeBaseLayerBuffers(mapData);
  mapData.reliefPixels = reliefPixels;
  mapData.tacticalPixels = tacticalPixels;
  return mapData;
}

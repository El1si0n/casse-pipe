/**
 * Rôle : Pipeline de génération en étapes : les bandes de lignes calculent ce qui se partage, le fil appelant ce qui demande la carte entière (érosion, rivières, masses terrestres).
 * Exports : generationSteps, generateMap, MAP_PRESETS.
 * Dépendances : src/config/map-presets.js, src/config/terrain.js, src/core/noise.js, bands, local-bands, tectonics, plates, margins, elevation, erosion, hydrology, shelf-field, bathymetry, moisture, climate, classify, fertility, base-layers, inland-water.
 */

import { LAND_SHARES, MAP_PRESETS } from '../config/map-presets.js';
import { SEA_LEVEL } from '../config/constants.js';
import { TERRAIN } from '../config/terrain.js';
import { createRng, hashSeed } from '../core/noise.js';
import { joinRows, planBands, takeRows } from './bands.js';
import { bakePoliticalPixels, smoothSeaTint } from './base-layers.js';
import { finishSeabed } from './bathymetry.js';
import { labelLandmasses, smoothIsolatedBiomes } from './classify.js';
import { buildLatitudeBand } from './climate.js';
import { computeCoastDistance, computeSeaPivot, dryPuddles } from './elevation.js';
import { erodeTerrain } from './erosion.js';
import { computeSilt } from './fertility.js';
import { createHalfSampler, halfSize } from './half-fields.js';
import { computeHydrology } from './hydrology.js';
import { blendRiverBanks } from './inland-water.js';
import { LocalBands } from './local-bands.js';
import { createMapNoises } from './map-noises.js';
import { raiseActiveMargins } from './margins.js';
import { rankMoisture } from './moisture.js';
import { buildPlates, markContinentalPlates } from './plates.js';
import { buildShelfField } from './shelf-field.js';
import { buildTectonicPrimitives } from './tectonics.js';

export { MAP_PRESETS };

/**
 * Carte complète calculée d'un trait dans le fil appelant (repli sans Worker).
 * bakePolitical = false laisse le calque Politique à préparer plus tard (bakePoliticalPixels).
 */
export function generateMap(params = {}, options = {}) {
  const steps = generationSteps(params, new LocalBands(), options);
  let step = steps.next();
  while (!step.done) step = steps.next(step.value);
  return step.value;
}

/**
 * Pipeline pas à pas : chaque yield attend le résultat d'une demande faite aux bandes (LocalBands le rend aussitôt,
 * BandPool par une promesse). Une carte devenue inutile s'abandonne en cessant d'avancer.
 */
export function* generationSteps(params, bands, { bakePolitical = true } = {}) {
  const setup = createSetup(params);
  bands.start(setup.shared, planBands(setup.width, setup.height, bands.count));
  const relief = yield* raiseRelief(setup, bands);
  const waters = yield* pourWaters(setup, relief, bands);
  return yield* finishMap(setup, relief, waters, bands, bakePolitical);
}

// Réglages communs aux bandes (shared, transmissible tel quel) et outils du fil appelant
function createSetup({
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
  const aspect = width / height;
  const { spread, emerged } = LAND_SHARES[landShare] || LAND_SHARES.normal;
  const primitives = buildTectonicPrimitives(archetype, aspect, rng, spread);
  const plates = buildPlates(seedNum, archetype, aspect);
  const { hw, hh } = halfSize(width, height);
  return {
    shared: { width, height, aspect, archetype, climate, seedNum, primitives, plates },
    width, height, seed, archetype, soil, seedNum, emerged, rng, plates, hw, hh,
    sampleHalf: createHalfSampler(hw),
    detailNoise: createMapNoises(seedNum).detailNoise,
  };
}

function joinField(results, key, bands, width) {
  return joinRows(results.map((r) => r[key]), bands.plans.map((p) => p.rows), width);
}

function joinHalfField(results, key, bands, hw) {
  return joinRows(results.map((r) => r[key]), bands.plans.map((p) => p.halfRows), hw);
}

// Répartitions partielles des bandes, additionnées niveau par niveau
function sumBins(results, key) {
  const total = results[0][key].slice();
  for (let k = 1; k < results.length; k++) {
    for (let b = 0; b < total.length; b++) total[b] += results[k][key][b];
  }
  return total;
}

// Terres et mers demi-résolution avant retouche tectonique, au niveau de mer provisoire pivot
function sampleLandHalf({ width, height, hw, hh }, baseLand, pivot) {
  const landHalf = new Uint8Array(hw * hh);
  for (let hy = 0; hy < hh; hy++) {
    const y = Math.min(height - 1, hy * 2);
    for (let hx = 0; hx < hw; hx++) {
      landHalf[hy * hw + hx] = baseLand[y * width + Math.min(width - 1, hx * 2)] > pivot ? 1 : 0;
    }
  }
  return landHalf;
}

/** Terres, plaques, niveau de la mer et relief brut, avant érosion. */
function* raiseRelief(setup, bands) {
  const { width, height, hw, hh, emerged, plates } = setup;
  const size = width * height;
  const land = yield bands.run('land');
  const landRatio = setup.shared.primitives.landRatio * emerged;

  const firstPivot = computeSeaPivot(sumBins(land, 'levels'), size, landRatio) / 255;
  const landHalf = sampleLandHalf(setup, joinField(land, 'baseLand', bands, width), firstPivot);
  dryPuddles(landHalf, hw, hh);
  const plateId = joinHalfField(land, 'plateId', bands, hw);
  markContinentalPlates(plates, plateId, landHalf);
  const reliefReady = bands.run('relief', () => ({ plates }));
  const ranges = raiseActiveMargins({ hw, hh, height, landHalf, plateId, plates });
  const retouched = yield reliefReady;

  const pivot = computeSeaPivot(sumBins(retouched, 'levels'), size, landRatio) / 255;
  const seaShift = SEA_LEVEL - pivot;
  // Les rifts creusent eux aussi des flaques : elles se cherchent une fois les terres retouchées
  const dry = dryPuddles(sampleLandHalf(setup, joinField(retouched, 'baseLand', bands, width), pivot), hw, hh);
  const raw = yield bands.run('elevation', ({ halfNeeds }) => ({
    seaShift, ranges: takeRows(ranges, hw, halfNeeds), dry: takeRows(dry, hw, halfNeeds),
  }));
  return {
    elevation: joinField(raw, 'elevation', bands, width),
    halfMeander: joinHalfField(land, 'meander', bands, hw),
    // Carte des plaques demi-résolution conservée pour la lecture Plaques de la vue Atlas et la bathymétrie
    plateField: { hw, hh, ids: plateId, plates },
  };
}

/** Érosion et rivières ici, pendant que les bandes avancent climat et distances en mer ; puis fonds marins et humidité. */
function* pourWaters(setup, { elevation, halfMeander, plateField }, bands) {
  const { width, height, archetype, seedNum, sampleHalf, detailNoise, rng } = setup;
  const size = width * height;
  bands.run('prepare');
  // Érosion fluviale avant l'hydrologie : les rivières coulent ensuite dans les vallées creusées, fjords et rias noyés
  erodeTerrain({ width, height, elevation, seedNum, archetype });
  // Laisse voir une demande plus récente avant les rivières
  yield null;

  const surface = bands.run('surface', () => ({ elevation }));
  const seaDistance = bands.solo('seaDistance');
  const coastDist = new Uint8Array(size);
  const bfsQ = new Int32Array(size);
  const totalLandPixels = computeCoastDistance(width, height, elevation, coastDist, bfsQ);
  const { riverMask, lakeMask, fleuveMask, deltaMask, riverCount } = computeHydrology({
    width, height, archetype, elevation, coastDist, totalLandPixels, sampleHalf, halfMeander, detailNoise, rng,
  });

  const seaReachReady = bands.solo('seaReach', { lakeMask }, 0);
  const freshReachReady = bands.solo('freshReach', { riverMask, lakeMask }, 1);
  const rainReady = bands.solo('rain', { lakeMask }, 2);
  const ctx = { width, height, elevation, riverMask, fleuveMask, deltaMask, plateField, sampleHalf, detailNoise, seedNum };
  const field = buildShelfField(ctx);
  const temperature = joinField(yield surface, 'temperature', bands, width);
  const reach = yield seaDistance;
  const seaReach = yield seaReachReady;
  const freshReach = yield freshReachReady;
  const rain = yield rainReady;

  const parts = yield bands.run('waters', ({ rows }) => ({
    field,
    dist: takeRows(reach.dist, width, rows),
    lakeMask: takeRows(lakeMask, width, rows),
    seaReach: takeRows(seaReach, width, rows),
    freshReach: takeRows(freshReach, width, rows),
    rain: takeRows(rain, width, rows),
  }));
  const rank = rankMoisture(sumBins(parts, 'bins'), parts.reduce((sum, r) => sum + r.landCount, 0));
  const moistureReady = bands.run('moisture', () => ({ rank }));
  const { seaDepth, seaFeature } = finishSeabed(ctx, {
    depth: joinField(parts, 'depth', bands, width),
    base: joinField(parts, 'base', bands, width),
    feature: joinField(parts, 'feature', bands, width),
  }, reach, field);
  const moisture = joinField(yield moistureReady, 'moisture', bands, width);

  return { coastDist, bfsQ, riverMask, fleuveMask, deltaMask, riverCount, temperature, moisture, seaDepth, seaFeature };
}

// Emprise des terres (rivières comprises), pour le cadrage de la caméra
function measureLandBounds(width, height, terrain) {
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
  return foundLand
    ? { minX, maxX, minY, maxY, cx: (minX + maxX + 1) * 0.5, cy: (minY + maxY + 1) * 0.5 }
    : { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1, cx: width * 0.5, cy: height * 0.5 };
}

/** Biomes, masses terrestres, fertilité et calques de fond. */
function* finishMap(setup, { elevation, plateField }, waters, bands, bakePolitical) {
  const { width, height, seed, archetype, soil, seedNum } = setup;
  const { coastDist, bfsQ, riverMask, fleuveMask, deltaMask, riverCount, temperature, moisture, seaDepth, seaFeature } = waters;

  const tilesReady = bands.run('tiles', ({ rows }) => ({
    seaDepth: takeRows(seaDepth, width, rows),
    riverMask: takeRows(riverMask, width, rows),
    fleuveMask: takeRows(fleuveMask, width, rows),
    deltaMask: takeRows(deltaMask, width, rows),
  }));
  const softDepth = smoothSeaTint({ width, height, seaDepth });
  const tiles = yield tilesReady;
  const terrain = joinField(tiles, 'terrain', bands, width);
  const shade = joinField(tiles, 'shade', bands, width);
  smoothIsolatedBiomes(terrain, width, height);

  // Limons des crues et terres bien arrosées : poids des tuiles dans le plafond de troupes
  const silt = computeSilt({ width, height, terrain, queue: bfsQ });
  const landscapeReady = bands.run('landscape', ({ rows }) => ({
    terrain,
    soil,
    silt: takeRows(silt, width, rows),
    coastDist: takeRows(coastDist, width, rows),
    softDepth: takeRows(softDepth, width, rows),
  }));
  const { landComponent, totalPassableLand } = labelLandmasses({ width, height, terrain, bfsQ });
  const landBounds = measureLandBounds(width, height, terrain);
  const landscape = yield landscapeReady;

  const mapData = {
    width,
    height,
    seed: String(seed),
    archetype,
    terrain,
    elevation,
    moisture,
    temperature,
    fertility: joinField(landscape, 'fertility', bands, width),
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
      ...plateField,
      plates: plateField.plates.map((p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, continental: p.continental })),
    },
    landscapePixels: joinField(landscape, 'pixels', bands, width),
    politicalPixels: null,
  };

  // Rivières et fleuves fondus dans le paysage ; la vue politique garde ses aplats neutres
  blendRiverBanks(mapData.landscapePixels, terrain, shade, width, height, 1);
  if (bakePolitical) mapData.politicalPixels = bakePoliticalPixels(mapData);
  return mapData;
}

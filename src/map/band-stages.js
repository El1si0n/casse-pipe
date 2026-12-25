/**
 * Rôle : Étapes de génération qu'une bande de lignes calcule seule, avec les tableaux qu'elle garde d'une étape à l'autre.
 * Exports : createBand.
 * Dépendances : src/config/constants.js, half-fields, map-noises, coastline, plates, elevation, climate, moisture, bathymetry, sea-distance, classify, fertility, base-layers, bands (takeRows).
 */

import { SEA_LEVEL } from '../config/constants.js';
import { bakeLandscapeRows } from './base-layers.js';
import { takeRows } from './bands.js';
import { profileSeabed, sampleSeaNoises } from './bathymetry.js';
import { classifyTiles } from './classify.js';
import { computeTemperature, prepareLatitudes } from './climate.js';
import { locateRaisedTiles, synthesizeBaseLand } from './coastline.js';
import { applyLandDelta, countLandLevels, raiseDryTiles, synthesizeElevation } from './elevation.js';
import { computeFertility } from './fertility.js';
import { buildHalfResFields, createHalfSampler, halfSize } from './half-fields.js';
import { createMapNoises } from './map-noises.js';
import {
  computeFreshReach, computeRawMoisture, computeSeaReach, seaSideDistances, spreadMoisture, sweepRainShadow,
} from './moisture.js';
import { assignPlates, computePlateBoundaryRelief } from './plates.js';
import { computeSeaDistance } from './sea-distance.js';

// Chaque étape reçoit la bande (réglages, bruits, lignes, tableaux gardés dans kept) et les données venues de la carte entière
const STAGES = {
  /** Champs demi-résolution, terres de base et plaque de chaque case. */
  land(band) {
    const { kept, noises, sampleHalf, rows, halfNeeds, hw } = band;
    kept.fields = buildHalfResFields({ ...band, halfRows: halfNeeds });
    kept.base = synthesizeBaseLand({ ...band, halfFields: kept.fields, noises, sampleHalf, rows });
    kept.borders = assignPlates({ ...band, ...kept.fields, detailNoise: noises.detailNoise, halfRows: halfNeeds });
    const { baseLandArr } = kept.base;
    return {
      baseLand: baseLandArr.slice(),
      levels: countLandLevels(baseLandArr),
      meander: takeRows(kept.fields.halfMeander, hw, band.halfRows),
      plateId: takeRows(kept.borders.plateId, hw, band.halfRows).slice(),
    };
  },

  /**
   * Relief des frontières de plaques et retouche des terres ; plates : plaques dont la nature est désormais connue.
   * Rend aussi les terres retouchées, pour y chercher les flaques.
   */
  relief(band, { plates }) {
    const { kept, noises } = band;
    kept.uplift = computePlateBoundaryRelief({
      ...band, ...kept.borders, plates, detailNoise: noises.detailNoise, halfRows: band.halfNeeds,
    });
    const { baseLandArr: baseLand, pnxArr, pnyArr } = kept.base;
    applyLandDelta({ ...band, baseLand, landDelta: kept.uplift.landDelta, detailNoise: noises.detailNoise });
    locateRaisedTiles({ ...band, halfFields: kept.fields, baseLand, pnxArr, pnyArr });
    kept.borders = null;
    return { levels: countLandLevels(baseLand), baseLand: baseLand.slice() };
  },

  /** Relief avant érosion ; ranges et dry : cordillères côtières et flaques asséchées des lignes halfNeeds, à la suite. */
  elevation(band, { seaShift, ranges, dry }) {
    const { kept, primitives, hw, hh, halfNeeds } = band;
    const { baseLandArr: baseLand, pnxArr, pnyArr } = kept.base;
    const { orogeny, plateau } = kept.uplift;
    halfNeeds.forEach((hy, r) => {
      for (let hx = 0; hx < hw; hx++) orogeny[hy * hw + hx] += ranges[r * hw + hx];
    });
    const puddles = new Uint8Array(hw * hh);
    halfNeeds.forEach((hy, r) => puddles.set(dry.subarray(r * hw, (r + 1) * hw), hy * hw));
    raiseDryTiles({ ...band, baseLand, dry: puddles, seaLevel: SEA_LEVEL - seaShift });
    locateRaisedTiles({ ...band, halfFields: kept.fields, baseLand, pnxArr, pnyArr });
    const { elevation, moisture, detail } = synthesizeElevation({
      ...band, mountainArcs: primitives.mountainArcs, halfFields: kept.fields,
      baseLand, pnxArr, pnyArr, orogeny, plateau, seaShift,
    });
    kept.elevation = elevation;
    kept.baseMoisture = moisture;
    kept.detail = detail;
    kept.base = null;
    kept.fields = null;
    return { elevation: elevation.slice() };
  },

  /** Avance prise pendant l'érosion et les rivières : tout ce qui ne dépend que de la position des cases. */
  prepare(band) {
    const { kept, noises } = band;
    kept.latitudes = prepareLatitudes({ ...band, climateNoise: noises.climateNoise });
    kept.seaNoises = sampleSeaNoises({ ...band, elevation: kept.elevation, detailNoise: noises.detailNoise });
    return {};
  },

  /** Relief définitif (carte entière), façades océaniques et température. */
  surface(band, { elevation }) {
    const { kept, width, rows, climate } = band;
    kept.map = elevation;
    kept.elevation = takeRows(elevation, width, rows);
    kept.facades = seaSideDistances(width, kept.elevation);
    kept.temperature = computeTemperature({ climate, elevation: kept.elevation, west: kept.facades.west, ...kept.latitudes });
    return { temperature: kept.temperature };
  },

  // Balayages de la carte entière, confiés chacun à une seule bande
  seaDistance({ kept, width, height }) {
    return computeSeaDistance(width, height, kept.map);
  },
  seaReach(band, { lakeMask }) {
    return computeSeaReach({ ...band, elevation: band.kept.map, lakeMask });
  },
  freshReach(band, { riverMask, lakeMask }) {
    return computeFreshReach({ ...band, elevation: band.kept.map, riverMask, lakeMask });
  },
  rain(band, { lakeMask }) {
    return sweepRainShadow({ ...band, elevation: band.kept.map, lakeMask });
  },

  /** Profil des fonds marins et humidité brute. */
  waters(band, { field, dist, lakeMask, seaReach, freshReach, rain }) {
    const { kept, noises } = band;
    const { elevation, facades, latitudes, baseMoisture } = kept;
    const seabed = profileSeabed({
      ...band, ...field, ...kept.seaNoises, elevation, dist,
      trench: kept.uplift.trench, ridge: kept.uplift.ridge, detailNoise: noises.detailNoise,
    });
    const { raw, bins, landCount } = computeRawMoisture({
      ...band, ...facades, elevation, lakeMask, latitude: latitudes.latitude, rain, baseMoisture, seaReach, freshReach,
    });
    kept.damp = { raw, lakeMask, seaReach, freshReach };
    kept.uplift = null;
    kept.seaNoises = null;
    kept.latitudes = null;
    return { ...seabed, bins, landCount };
  },

  moisture(band, { rank }) {
    const { kept } = band;
    const { moisture, waterNear } = spreadMoisture({ ...band, ...kept.damp, elevation: kept.elevation, rank });
    kept.moisture = moisture;
    kept.waterNear = waterNear;
    return { moisture };
  },

  tiles(band, { seaDepth, riverMask, fleuveMask, deltaMask }) {
    const { kept } = band;
    const { terrain, shade } = classifyTiles({
      ...band, ...kept, elevation: kept.map, lakeMask: kept.damp.lakeMask, seaDepth, riverMask, fleuveMask, deltaMask,
    });
    kept.shade = shade;
    return { terrain, shade };
  },

  /** Couleurs du Paysage et fertilité, dernière étape : la bande oublie ensuite toute la carte. */
  landscape(band, { terrain, coastDist, softDepth, silt, soil }) {
    const { kept, width, rows } = band;
    const pixels = bakeLandscapeRows({ ...band, ...kept, elevation: kept.map, terrain, coastDist, softDepth });
    const fertility = computeFertility({ ...kept, terrain: takeRows(terrain, width, rows), silt, soil });
    band.kept = {};
    return { pixels, fertility };
  },
};

/**
 * Bande prête à calculer ses étapes, dans l'ordre du pipeline (generator.js).
 * setup : réglages communs de la carte ; plan : lignes de cette bande (planBands).
 */
export function createBand(setup, plan) {
  const { hw, hh } = halfSize(setup.width, setup.height);
  const band = { ...setup, ...plan, hw, hh, noises: createMapNoises(setup.seedNum), sampleHalf: createHalfSampler(hw), kept: {} };
  return {
    run: (stage, args) => STAGES[stage](band, args),
    isKept: (array) => Object.values(band.kept).includes(array),
  };
}

/**
 * Rôle : Web Worker de génération : conduit le pipeline et le partage entre les cœurs disponibles, envoi zero-copy, calque Politique envoyé juste après la carte.
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/generator.js, src/map/band-pool.js, src/map/base-layers.js.
 */

import { BandPool } from './band-pool.js';

// Au-delà, les copies entre Workers coûtent plus que le calcul gagné
const MAX_BANDS = 4;

let latestJobId = 0;
const pool = createPool();
// Chargé après la création du groupe : les Workers de bande lisent leurs modules en même temps que celui-ci
const modules = Promise.all([import('./generator.js'), import('./base-layers.js')]);
// Un module introuvable doit remonter à MapService comme une erreur de Worker
modules.catch((error) => setTimeout(() => { throw error; }));

// Un cœur reste libre pour l'affichage ; null si les Workers imbriqués sont indisponibles
function createPool() {
  try {
    const cores = self.navigator?.hardwareConcurrency || 2;
    return new BandPool(Math.max(1, Math.min(MAX_BANDS, cores - 1)));
  } catch {
    return null;
  }
}

// Rend la main une fois : les demandes arrivées pendant un calcul sont lues avant d'en lancer un autre
function yieldToMessages() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Carte complète, ou null si une demande plus récente l'a rendue inutile entre deux étapes. */
async function buildMap(jobId, params, isPolitical) {
  const [{ generateMap, generationSteps }] = await modules;
  await yieldToMessages();
  if (jobId !== latestJobId) return null;
  const options = { bakePolitical: isPolitical };
  if (pool && !pool.isBroken) {
    try {
      const steps = generationSteps(params, pool, options);
      let step = steps.next();
      while (!step.done) {
        // Étape sans attente (null) : simple occasion de lire une demande plus récente
        const value = await (step.value ?? yieldToMessages());
        if (jobId !== latestJobId) return null;
        step = steps.next(value);
      }
      return step.value;
    } catch (error) {
      if (!pool.isBroken) throw error;
      if (jobId !== latestJobId) return null;
    }
  }
  return generateMap(params, options);
}

async function attachActiveBitmap(mapData, isPolitical) {
  if (typeof createImageBitmap !== 'function' || typeof ImageData !== 'function') return null;
  try {
    const src = isPolitical ? mapData.politicalPixels : mapData.landscapePixels;
    const bitmap = await createImageBitmap(new ImageData(new Uint8ClampedArray(src.buffer), mapData.width, mapData.height));
    if (isPolitical) mapData.politicalBitmap = bitmap;
    else mapData.landscapeBitmap = bitmap;
    return bitmap;
  } catch {
    return null;
  }
}

self.onmessage = async (event) => {
  const { jobId, params, isPolitical } = event.data;
  latestJobId = jobId;
  const mapData = await buildMap(jobId, params, isPolitical);
  // Une demande plus récente est arrivée pendant le calcul : cette carte ne sera jamais affichée
  if (!mapData || jobId !== latestJobId) return;

  const activeBitmap = await attachActiveBitmap(mapData, isPolitical);
  // Copie légère des entrées du fond Politique : les tampons d'origine partent sans recopie vers le thread principal
  const politicalSource = mapData.politicalPixels
    ? null
    : {
        width: mapData.width,
        height: mapData.height,
        terrain: mapData.terrain.slice(),
        shade: mapData.shade.slice(),
        coastDist: mapData.coastDist.slice(),
      };

  const transfer = [
    mapData.terrain.buffer,
    mapData.elevation.buffer,
    mapData.moisture.buffer,
    mapData.temperature.buffer,
    mapData.fertility.buffer,
    mapData.plateField.ids.buffer,
    mapData.shade.buffer,
    mapData.coastDist.buffer,
    mapData.seaDepth.buffer,
    mapData.seaFeature.buffer,
    mapData.landComponent.buffer,
    mapData.landscapePixels.buffer,
  ];
  if (mapData.politicalPixels) transfer.push(mapData.politicalPixels.buffer);
  if (activeBitmap) transfer.push(activeBitmap);
  self.postMessage({ jobId, mapData }, transfer);

  if (politicalSource) {
    const [, { bakePoliticalPixels }] = await modules;
    const politicalPixels = bakePoliticalPixels(politicalSource);
    self.postMessage({ jobId, politicalPixels }, [politicalPixels.buffer]);
  }
};

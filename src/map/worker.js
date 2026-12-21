/**
 * Rôle : Web Worker de génération : relief puis fonds marins ici et climat en parallèle dans un Worker auxiliaire, envoi zero-copy, calque Politique envoyé juste après la carte.
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/generator.js, src/map/base-layers.js, src/map/climate-worker.js.
 */

import { climateJob, computeSeaStage, finishMap, generateLandStage, runClimateJob } from './generator.js';
import { bakePoliticalPixels } from './base-layers.js';

let latestJobId = 0;
let helper = null;
const helperWaits = new Map();

// Auxiliaire de climat : en cas d'échec (Worker imbriqué indisponible), le climat est calculé ici, en série
function failHelper() {
  helper = null;
  for (const wait of helperWaits.values()) wait.reject();
  helperWaits.clear();
}

try {
  helper = new Worker(new URL('./climate-worker.js', import.meta.url), { type: 'module' });
  helper.onmessage = (event) => {
    const wait = helperWaits.get(event.data.jobId);
    if (!wait) return;
    helperWaits.delete(event.data.jobId);
    wait.resolve(event.data.climate);
  };
  helper.onerror = failHelper;
  helper.onmessageerror = failHelper;
} catch {
  helper = null;
}

/** Climat lancé dans l'auxiliaire (entrées recopiées, le relief reste utilisable ici) ; null si indisponible. */
function startClimate(jobId, job) {
  if (!helper) return null;
  return new Promise((resolve, reject) => {
    helperWaits.set(jobId, { resolve, reject });
    helper.postMessage({ jobId, job });
  });
}

// Rend la main une fois : les demandes arrivées pendant un calcul sont lues avant d'en lancer un autre
function yieldToMessages() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Carte complète, ou null si une demande plus récente l'a rendue inutile entre deux étapes. */
async function buildMap(jobId, params, isPolitical) {
  await yieldToMessages();
  if (jobId !== latestJobId) return null;
  const land = generateLandStage(params);
  await yieldToMessages();
  if (jobId !== latestJobId) return null;
  const job = climateJob(land);
  const climatePromise = startClimate(jobId, job);
  const sea = computeSeaStage(land);
  let climate = null;
  if (climatePromise) {
    try {
      climate = await climatePromise;
    } catch {
      climate = null;
    }
  }
  if (jobId !== latestJobId) return null;
  if (!climate) climate = runClimateJob(job);
  return finishMap(land, sea, climate, { bakePolitical: isPolitical });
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
    const politicalPixels = bakePoliticalPixels(politicalSource);
    self.postMessage({ jobId, politicalPixels }, [politicalPixels.buffer]);
  }
};

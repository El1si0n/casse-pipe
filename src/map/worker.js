/**
 * Rôle : Web Worker ES Module de génération procédurale et décodage ImageBitmap hors thread principal (zero-copy).
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/generator.js.
 */

import { generateMap } from './generator.js';

self.onmessage = async (event) => {
  const { jobId, params, isTactical } = event.data;
  const mapData = generateMap(params);

  let activeBitmap = null;
  if (typeof createImageBitmap === 'function' && typeof ImageData === 'function') {
    try {
      const src = isTactical ? mapData.tacticalPixels : mapData.reliefPixels;
      const bytes = new Uint8ClampedArray(src.buffer);
      activeBitmap = await createImageBitmap(new ImageData(bytes, mapData.width, mapData.height));
      if (isTactical) mapData.tacticalBitmap = activeBitmap;
      else mapData.reliefBitmap = activeBitmap;
    } catch {
      activeBitmap = null;
    }
  }

  const transfer = [
    mapData.terrain.buffer,
    mapData.elevation.buffer,
    mapData.moisture.buffer,
    mapData.shade.buffer,
    mapData.coastDist.buffer,
    mapData.landComponent.buffer,
    mapData.reliefPixels.buffer,
    mapData.tacticalPixels.buffer,
  ];
  if (activeBitmap) transfer.push(activeBitmap);

  self.postMessage({ jobId, mapData }, transfer);
};

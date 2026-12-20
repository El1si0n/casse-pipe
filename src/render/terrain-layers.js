/**
 * Rôle : Transfert rapide (sans recopie CPU) des tampons Relief et Tactique vers les canvas hors écran.
 * Exports : uploadBaseLayer, getBaseLayerPixels.
 * Dépendances : src/map/base-layers.js.
 */

import { bakeBaseLayerBuffers } from '../map/base-layers.js';

export function getBaseLayerPixels(map, isTactical) {
  if (!map.reliefPixels || !map.tacticalPixels) {
    const baked = bakeBaseLayerBuffers(map);
    map.reliefPixels = baked.reliefPixels;
    map.tacticalPixels = baked.tacticalPixels;
  }
  return isTactical ? map.tacticalPixels : map.reliefPixels;
}

export function uploadBaseLayer(map, isTactical, targetCanvas) {
  const { width, height } = map;
  const pixels = getBaseLayerPixels(map, isTactical);
  const ctx = targetCanvas.getContext('2d');
  const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const img = new ImageData(bytes, width, height);
  ctx.putImageData(img, 0, 0);
}

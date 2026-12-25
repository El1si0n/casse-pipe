/**
 * Rôle : Transfert rapide (sans recopie CPU) des tampons de fond (Paysage, Politique, lectures de l'Atlas préparées à la demande) vers les canvas hors écran.
 * Exports : BASE_LAYERS, baseLayerKey, uploadBaseLayer, getBaseLayerPixels.
 * Dépendances : src/map/base-layers.js, src/map/climate-layer.js, src/map/climate-lenses.js, src/map/plate-layer.js.
 */

import { bakeLandscapePixels, bakePoliticalPixels } from '../map/base-layers.js';
import { bakeClimateLayer } from '../map/climate-layer.js';
import { bakeAltitudeLens, bakeMoistureLens, bakeTemperatureLens, bakeWindLens } from '../map/climate-lenses.js';
import { bakePlateLens } from '../map/plate-layer.js';

export const BASE_LAYERS = [
  'landscape', 'political', 'climate',
  'climate-altitude', 'climate-temperature', 'climate-moisture', 'climate-winds', 'climate-plates',
];

// Calque de fond d'une vue : l'Atlas (clé interne 'climate') se décline en lectures, Biomes par défaut
export function baseLayerKey(viewMode, climateLens = 'biomes') {
  if (viewMode !== 'climate' || climateLens === 'biomes') return viewMode;
  return `climate-${climateLens}`;
}

const LENS_BAKERS = {
  'climate-altitude': bakeAltitudeLens,
  'climate-winds': bakeWindLens,
  'climate-temperature': bakeTemperatureLens,
  'climate-moisture': bakeMoistureLens,
  'climate-plates': bakePlateLens,
};

// La carte telle qu'elle est sans la glace du moment : un fond cuit en plein hiver sert toute l'année
function thawed(map) {
  return map.ground ? { ...map, terrain: map.ground } : map;
}

export function getBaseLayerPixels(map, layer) {
  // Repli : le Worker envoie la Politique juste après la carte, elle n'est cuite ici que si elle manque encore
  if (!map.landscapePixels) map.landscapePixels = bakeLandscapePixels(thawed(map));
  if (layer === 'political' && !map.politicalPixels) map.politicalPixels = bakePoliticalPixels(thawed(map));
  if (layer === 'climate') {
    if (!map.climatePixels) map.climatePixels = bakeClimateLayer(thawed(map));
    return map.climatePixels;
  }
  if (LENS_BAKERS[layer]) {
    if (!map.lensPixels) map.lensPixels = {};
    if (!map.lensPixels[layer]) {
      const biomes = layer === 'climate-plates' ? undefined : getBaseLayerPixels(map, 'climate');
      map.lensPixels[layer] = LENS_BAKERS[layer](thawed(map), biomes);
    }
    return map.lensPixels[layer];
  }
  return layer === 'political' ? map.politicalPixels : map.landscapePixels;
}

export function uploadBaseLayer(map, layer, targetCanvas) {
  const { width, height } = map;
  const pixels = getBaseLayerPixels(map, layer);
  const ctx = targetCanvas.getContext('2d');
  const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const img = new ImageData(bytes, width, height);
  ctx.putImageData(img, 0, 0);
}

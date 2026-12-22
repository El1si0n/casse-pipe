/**
 * Rôle : Web Worker qui cuit à l'avance les lectures de l'Atlas à partir de copies des champs de la carte.
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/climate-layer.js, src/map/climate-lenses.js, src/map/plate-layer.js.
 */

import { bakeClimateLayer } from './climate-layer.js';
import { bakeAltitudeLens, bakeMoistureLens, bakeTemperatureLens, bakeWindLens } from './climate-lenses.js';
import { bakePlateLens } from './plate-layer.js';

// Champs reçus un par un, pour ne jamais recopier toute la carte en une seule image
const map = {};

function send(layer, pixels) {
  self.postMessage({ layer, pixels }, [pixels.buffer]);
}

self.onmessage = (event) => {
  const { field, value, bake } = event.data;
  if (!bake) {
    map[field] = value;
    return;
  }
  const biomes = bakeClimateLayer(map);
  send('climate-altitude', bakeAltitudeLens(map, biomes));
  send('climate-temperature', bakeTemperatureLens(map, biomes));
  send('climate-moisture', bakeMoistureLens(map, biomes));
  send('climate-winds', bakeWindLens(map, biomes));
  send('climate-plates', bakePlateLens(map));
  // En dernier : les autres lectures reprennent ses eaux intérieures, et son arrivée clôt la préparation
  send('climate', biomes);
};

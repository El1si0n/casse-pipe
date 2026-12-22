/**
 * Rôle : Web Worker d'une bande de lignes : reçoit les réglages d'une carte puis calcule ses étapes à la demande.
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/band-stages.js.
 */

import { createBand } from './band-stages.js';

let band = null;

self.onmessage = (event) => {
  const { setup, plan, ticket, stage, args } = event.data;
  if (setup) {
    band = createBand(setup, plan);
    return;
  }
  const result = band.run(stage, args);
  // Les tableaux que la bande relira partent en copie, les autres sont cédés sans recopie
  const arrays = ArrayBuffer.isView(result) ? [result] : Object.values(result);
  const transfer = arrays.filter((a) => ArrayBuffer.isView(a) && !band.isKept(a)).map((a) => a.buffer);
  self.postMessage({ ticket, result }, transfer);
};

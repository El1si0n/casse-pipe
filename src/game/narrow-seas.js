/**
 * Rôle : Repérage des bras de mer trop étroits pour rester libres (vallées noyées, goulets), qui gèlent comme les fleuves qu'ils prolongent.
 * Exports : narrowSeaSteps.
 * Dépendances : config/seasons.js, config/terrain.js.
 */

import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';

// Lignes de carte traitées à chaque étape de la préparation
const STEP_ROWS = 160;

/**
 * Cases de mer où aucun carré d'eau libre du côté voulu ne tient (1), les autres à 0 ; zoneAt : zones de banquise déjà
 * choisies, laissées de côté. landSum : image intégrale des terres. Générateur : chaque étape dure quelques millisecondes.
 */
export function* narrowSeaSteps(map, landSum, zoneAt) {
  const { width, height, terrain } = map;
  const w1 = width + 1;
  const r = SEA_ICE.narrowReach;
  const inBox = (sum, x, y) =>
    sum[(y + r + 1) * w1 + x + r + 1] - sum[(y - r) * w1 + x + r + 1] - sum[(y + r + 1) * w1 + x - r] + sum[(y - r) * w1 + x - r];
  // Centres des carrés d'eau libre, en image intégrale eux aussi
  const openSum = new Int32Array(w1 * (height + 1));
  for (let y = 0; y < height; y++) {
    if (y % STEP_ROWS === 0) yield;
    let row = 0;
    for (let x = 0; x < width; x++) {
      const isEdge = x < r || y < r || x >= width - r || y >= height - r;
      if (isEdge || inBox(landSum, x, y) === 0) row++;
      openSum[(y + 1) * w1 + x + 1] = openSum[y * w1 + x + 1] + row;
    }
  }
  const narrow = new Uint8Array(width * height);
  for (let y = r; y < height - r; y++) {
    if (y % STEP_ROWS === 0) yield;
    for (let x = r; x < width - r; x++) {
      const idx = y * width + x;
      const tid = terrain[idx];
      if ((tid !== TERRAIN.SHALLOW_WATER && tid !== TERRAIN.DEEP_OCEAN) || zoneAt[idx] !== 0) continue;
      if (inBox(openSum, x, y) === 0) narrow[idx] = 1;
    }
  }
  return narrow;
}

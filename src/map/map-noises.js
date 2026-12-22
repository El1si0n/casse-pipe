/**
 * Rôle : Jeu de bruits d'une carte, dérivé de sa seule graine : recréé à l'identique dans chaque Worker, sans tirage du rng() de la carte.
 * Exports : createMapNoises.
 * Dépendances : src/core/noise.js.
 */

import { createNoise2D } from '../core/noise.js';

export function createMapNoises(seedNum) {
  return {
    warpXNoise: createNoise2D(seedNum ^ 0x1b873593),
    warpYNoise: createNoise2D(seedNum ^ 0x85ebca6b),
    coastNoise: createNoise2D(seedNum ^ 0xc2b2ae35),
    ridgeNoise: createNoise2D(seedNum ^ 0x27d4eb2f),
    beltNoise: createNoise2D(seedNum ^ 0x7f4a7c15),
    forestNoise: createNoise2D(seedNum ^ 0x165667b1),
    detailNoise: createNoise2D(seedNum ^ 0x9e3779b9),
    meanderNoise: createNoise2D(seedNum ^ 0x517cc1b7),
    climateNoise: createNoise2D(seedNum ^ 0x2545f491),
  };
}

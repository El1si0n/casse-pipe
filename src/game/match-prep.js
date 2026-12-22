/**
 * Rôle : Préparation d'une partie étalée sur les temps morts (grille navale, tampons de jeu, banquise, climats), pour ne rien calculer d'un bloc au lancement.
 * Exports : prepareAhead, ensureNaval.
 * Dépendances : naval-pathfinder.js, sea-ice.js, seasons.js.
 */

import { NavalNavigator } from './naval-pathfinder.js';
import { prepareSeaIce } from './sea-ice.js';
import { prepareSeasonShares } from './seasons.js';

// Avance la grille navale d'une étape ; le brouillon ne rejoint la partie qu'une fois complet
function stepNaval(world) {
  if (!world.navalDraft || world.navalDraft.grid.map !== world.map) {
    world.navalDraft = new NavalNavigator(world.map, true);
  }
  if (!world.navalDraft.prepare()) return;
  world.naval = world.navalDraft;
  world.navalDraft = null;
}

/** Navigation prête tout de suite : termine d'un bloc ce que les temps morts n'ont pas pu faire. */
export function ensureNaval(world) {
  while (world.map && !world.naval) stepNaval(world);
}

// Une étape de quelques millisecondes ; true quand tout est prêt
function step(world) {
  if (!world.naval) stepNaval(world);
  else if (world._playBuffersDirty) world.ensurePlayBuffers();
  else if (!world.seasonShares) prepareSeasonShares(world);
  else return prepareSeaIce(world.map);
  return false;
}

/** Travaille au plus budgetMs (à une étape près) ; true quand il ne reste rien à préparer. */
export function prepareAhead(world, budgetMs) {
  if (!world.map) return true;
  const end = performance.now() + budgetMs;
  while (!step(world)) {
    if (performance.now() >= end) return false;
  }
  return true;
}

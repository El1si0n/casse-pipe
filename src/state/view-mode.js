/**
 * Rôle : Vue affichée de la carte (Paysage, Politique, Géographie) et lecture de l'Atlas en cours : choix direct ou cycle.
 * Exports : setViewMode, cycleViewMode, setClimateLens, cycleClimateLens.
 * Dépendances : aucune (GameState reçu en paramètre).
 */

// Géographie porte la clé interne 'climate'
const VIEW_MODES = ['landscape', 'political', 'climate'];
const CLIMATE_LENSES = ['biomes', 'altitude', 'temperature', 'moisture', 'winds', 'plates'];

const following = (list, current) => list[(list.indexOf(current) + 1) % list.length];

export function setViewMode(state, mode) {
  if (!VIEW_MODES.includes(mode)) return;
  state.viewMode = mode;
  state.territoryDirty = true;
}

export function cycleViewMode(state) {
  setViewMode(state, following(VIEW_MODES, state.viewMode));
  return state.viewMode;
}

/** Choisir une lecture ouvre l'Atlas si besoin. */
export function setClimateLens(state, lens) {
  if (!CLIMATE_LENSES.includes(lens)) return;
  state.climateLens = lens;
  setViewMode(state, 'climate');
}

/** Lecture suivante ; le premier appel ouvre l'Atlas sur la dernière lecture consultée. */
export function cycleClimateLens(state) {
  if (state.viewMode !== 'climate') setViewMode(state, 'climate');
  else setClimateLens(state, following(CLIMATE_LENSES, state.climateLens));
  return state.climateLens;
}

/**
 * Rôle : Paix d'ouverture (paramètre de partie) : annonce de son début et de sa fin. L'interdiction d'attaquer est dans canAttackEntity.
 * Exports : announceOpeningPeace.
 * Dépendances : src/config/constants.js, src/state/diplomacy-store.js (openingPeaceLeft).
 */

import { TICK_STEP } from '../config/constants.js';
import { openingPeaceLeft } from '../state/diplomacy-store.js';

/** Appelé à chaque pas : prévient au premier, puis au moment où la guerre redevient possible. */
export function announceOpeningPeace(state, toast) {
  const { openingPeace } = state.rules;
  if (openingPeace === 'none') return;
  if (state._simTick === 1) {
    toast(`Paix d’ouverture : aucune guerre entre nations pendant ${openingPeace} min`, { icon: 'truce', tone: 'neutral' });
    return;
  }
  const left = openingPeaceLeft(state);
  if (left <= 0 && left + TICK_STEP > 0) toast('Fin de la paix d’ouverture : les nations peuvent s’attaquer', { icon: 'truce', tone: 'warning', important: true });
}

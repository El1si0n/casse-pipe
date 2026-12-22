/**
 * Rôle : Clic du joueur sur l'une de ses unités en route (bateau, contingent, émissaire ou espion) : demi-tour ou reprise de la route.
 * Exports : recallPlayerUnitAt.
 * Dépendances : contingent-fate.js, diplomacy-aid.js, emissaries.js, emissary-transit.js, naval-arrival.js, ships.js.
 */

import { toggleContingentCourse } from './contingent-fate.js';
import { getContingentAt } from './diplomacy-aid.js';
import { getEmissaryAt } from './emissaries.js';
import { toggleEmissaryCourse } from './emissary-transit.js';
import { toggleShipCourse } from './naval-arrival.js';
import { getShipAt } from './ships.js';

const MESSAGES = { return: 'Demi-tour', resume: 'Reprise de la route', icebound: 'Pris dans les glaces' };

/** Demi-tour vers la terre la plus proche, ou reprise de la route au clic suivant ; true si le clic a visé une unité du joueur. */
export function recallPlayerUnitAt(state, wx, wy, toast) {
  const playerId = state.player.id;
  const feedback = (res) => {
    toast(MESSAGES[res] || 'Retour imposé', { tone: 'neutral', feedback: true });
  };
  const ship = getShipAt(state, wx, wy, 3.2);
  if (ship && ship.ownerId === playerId) {
    feedback(toggleShipCourse(state, ship, toast));
    return true;
  }
  const c = getContingentAt(state, wx, wy, 3.2);
  if (c && c.fromId === playerId) {
    feedback(toggleContingentCourse(state, c, toast));
    return true;
  }
  const envoy = getEmissaryAt(state, wx, wy, 3.6);
  if (envoy && envoy.fromId === playerId) {
    feedback(toggleEmissaryCourse(state, envoy));
    return true;
  }
  return false;
}

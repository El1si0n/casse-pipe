/**
 * Rôle : Unités d'un humain en route (bateau, contingent, émissaire ou espion) : repérage sous le curseur, demi-tour ou reprise de la route.
 * Exports : findPlayerUnitAt, recallUnit.
 * Dépendances : contingent-fate.js, diplomacy-aid.js, emissaries.js, emissary-transit.js, naval-arrival.js, ships.js.
 */

import { toggleContingentCourse } from './contingent-fate.js';
import { getContingentAt } from './diplomacy-aid.js';
import { getEmissaryAt } from './emissaries.js';
import { toggleEmissaryCourse } from './emissary-transit.js';
import { toggleShipCourse } from './naval-arrival.js';
import { getShipAt } from './ships.js';

const MESSAGES = { return: 'Demi-tour', resume: 'Reprise de la route', icebound: 'Pris dans les glaces' };

/** Unité du joueur de cet écran en route sous un point de la carte : { unit, id }, ou null. reach : portée élargie (tuiles), pour un doigt. */
export function findPlayerUnitAt(state, wx, wy, reach = 0) {
  const playerId = state.player.id;
  const ship = getShipAt(state, wx, wy, Math.max(3.2, reach));
  if (ship && ship.ownerId === playerId) return { unit: 'ship', id: ship.id };
  const c = getContingentAt(state, wx, wy, Math.max(3.2, reach));
  if (c && c.fromId === playerId) return { unit: 'contingent', id: c.id };
  const envoy = getEmissaryAt(state, wx, wy, Math.max(3.6, reach));
  if (envoy && envoy.fromId === playerId) return { unit: 'emissary', id: envoy.id };
  return null;
}

/** Demi-tour vers la terre la plus proche, ou reprise de la route à l'ordre suivant ; false si l'unité n'est plus en route. */
export function recallUnit(state, human, unit, id, toast) {
  const mine = (list, ownerKey) => list.find((u) => u.id === id && u[ownerKey] === human.id);
  let res;
  if (unit === 'ship') {
    const ship = mine(state.ships, 'ownerId');
    if (!ship) return false;
    res = toggleShipCourse(state, ship, toast);
  } else if (unit === 'contingent') {
    const contingent = mine(state.diplomacy.contingents, 'fromId');
    if (!contingent) return false;
    res = toggleContingentCourse(state, contingent, toast);
  } else {
    const envoy = mine(state.diplomacy.emissaries, 'fromId');
    if (!envoy) return false;
    res = toggleEmissaryCourse(state, envoy);
  }
  if (human.isPlayer) toast(MESSAGES[res] || 'Retour imposé', { tone: 'neutral', feedback: true });
  return true;
}

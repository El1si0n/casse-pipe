/**
 * Rôle : Vitesse maximale d'un front : une case prise se tient un court instant avant de servir de départ vers la suivante.
 * Exports : frontReachTick, holdTile.
 * Dépendances : constants.js.
 */

import { FRONT_MAX_SPEED, TICK_STEP } from '../config/constants.js';

// Pas de simulation pour franchir une case, tout droit et en diagonale (même vitesse dans toutes les directions)
const STEP_TICKS = 1 / (TICK_STEP * FRONT_MAX_SPEED);
const DIAGONAL_TICKS = STEP_TICKS * Math.SQRT2;

/** Pas de simulation à partir duquel les troupes de cette faction atteignent la case (x, y), depuis ses cases voisines. */
export function frontReachTick(state, x, y, entityId) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const held = state.heldSince;
  let reach = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= height) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if ((dx === 0 && dy === 0) || nx < 0 || nx >= width) continue;
      const nIdx = ny * width + nx;
      if (owner[nIdx] !== entityId) continue;
      const tick = held[nIdx] + (dx !== 0 && dy !== 0 ? DIAGONAL_TICKS : STEP_TICKS);
      if (tick < reach) reach = tick;
    }
  }
  return reach;
}

/** Date la prise d'une case ; une arrivée entre deux pas garde sa fraction, pour que la vitesse tenue soit exacte. */
export function holdTile(state, idx, reachTick) {
  if (reachTick > state._simTick - 1) state.heldSince[idx] = reachTick;
}

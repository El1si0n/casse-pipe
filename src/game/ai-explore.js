/**
 * Rôle : Expéditions des nations IA (brouillard de guerre) : une nation riche en hommes et pauvre en connaissances envoie de temps à autre des explorateurs, pour trouver des alliés ou des rivales.
 * Exports : tryAIExpedition.
 * Dépendances : config/fog.js, config/terrain.js, contacts.js, expeditions.js.
 */

import { EXPEDITIONS, FOG_AI, SIGHT_RANGE } from '../config/fog.js';
import { isPassableTerrain } from '../config/terrain.js';
import { hasMet } from './contacts.js';
import { distanceFromLand, expeditionRange, sendExpedition } from './expeditions.js';

const TRIES = 12;

export function tryAIExpedition(state, nation) {
  if (!state.rules.fog || state.elapsedSeconds < FOG_AI.from || state.rng() >= FOG_AI.chance) return false;
  if (nation.troops < FOG_AI.minTroops || nation.troops < nation.maxTroops * FOG_AI.minCap || nation.incomingFrom.size > 0) return false;
  if (state.diplomacy.contingents.some((c) => c.scout && c.fromId === nation.id)) return false;
  const known = state.entities.filter((e) => e.alive && e.type !== 'bot' && e !== nation && hasMet(state, nation, e)).length;
  if (known >= FOG_AI.enough) return false;

  // Tailles que le pays peut s'offrir, de la plus petite à la plus grande, et leur portée du moment
  const sizes = EXPEDITIONS.filter((e) => nation.troops >= FOG_AI.minTroops * FOG_AI.sizes[e.id]);
  const ranges = sizes.map((e) => expeditionRange(state, nation, e));
  const { width, height, terrain } = state.map;
  const nearest = SIGHT_RANGE[state.rules.sight] * FOG_AI.near;
  const farthest = Math.min(ranges[ranges.length - 1], Math.max(width, height) * FOG_AI.far);

  // Une terre au hasard alentour, hors de vue et à portée : la plus petite troupe qui l'atteint s'y rend
  for (let i = 0; i < TRIES; i++) {
    const x = Math.floor(nation.minX - farthest + state.rng() * (nation.maxX - nation.minX + 2 * farthest));
    const y = Math.floor(nation.minY - farthest + state.rng() * (nation.maxY - nation.minY + 2 * farthest));
    if (x < 0 || x >= width || y < 0 || y >= height || !isPassableTerrain(terrain[y * width + x])) continue;
    const reach = distanceFromLand(state, nation, x, y);
    if (reach < nearest || reach > farthest) continue;
    return sendExpedition(state, nation, sizes[ranges.findIndex((r) => reach <= r)].id, x, y).ok;
  }
  return false;
}

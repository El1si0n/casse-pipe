/**
 * Rôle : Encerclement d'une nation ou d'une tribu réduite à une poche : siège (plus de renforts, troupes qui s'usent), puis capitulation.
 * Exports : holdsWhenEncircled, updateSieges.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, enclaves.js.
 */

import {
  DX4, DY4, MAX_ENCIRCLED_POCKET, SIEGE_CHECK_TICKS, SIEGE_SURRENDER_BASE, SIEGE_SURRENDER_PER_TILE,
} from '../config/constants.js';
import { isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { assignTile } from '../state/entity-store.js';
import { handleElimination } from './enclaves.js';

/** Vrai tant que la garnison a de quoi tenir ses murs : une poche trop faible tombe aussitôt encerclée. */
export function holdsWhenEncircled(ent) {
  return ent.troops > SIEGE_SURRENDER_BASE + ent.tileCount * SIEGE_SURRENDER_PER_TILE;
}

// Rend l'unique voisin qui enferme ent, ou null : terre libre, second voisin ou accès à la mer (même gelée) laissent une issue
function findBesieger(state, ent) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  let besiegerId = 0;
  for (let y = Math.max(0, ent.minY); y <= Math.min(height - 1, ent.maxY); y++) {
    for (let x = Math.max(0, ent.minX); x <= Math.min(width - 1, ent.maxX); x++) {
      if (owner[y * width + x] !== ent.id) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const nOwner = owner[nIdx];
        if (nOwner === ent.id) continue;
        const tid = terrain[nIdx];
        if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER || tid === TERRAIN.SEA_ICE) return null;
        if (!isPassableTerrain(tid)) continue;
        if (nOwner === 0 || (besiegerId !== 0 && nOwner !== besiegerId)) return null;
        besiegerId = nOwner;
      }
    }
  }
  return besiegerId !== 0 ? state.getEntity(besiegerId) : null;
}

function surrender(state, ent, besieger, toast) {
  const { width } = state.map;
  const { minX, maxX, minY, maxY } = ent;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (state.ownerGrid[idx] !== ent.id) continue;
      assignTile(state, idx, x, y, besieger);
      state.clashGrid[idx] = 0;
      state.heat.setFront(idx, 255);
    }
  }
  handleElimination(state, ent, besieger, true, toast);
}

function announceSiege(ent, besieger, toast) {
  if (!toast) return;
  if (ent.isPlayer) {
    toast(`${besieger.name} vous encercle : plus aucun renfort, vos troupes s’épuisent`, {
      icon: 'danger', tone: 'danger', group: `siege:${besieger.id}`, focus: { entityId: besieger.id, x: ent.labelX, y: ent.labelY },
    });
  } else if (besieger.isPlayer && ent.type !== 'bot') {
    toast(`${ent.name} est ${ent.isHuman ? 'encerclé' : 'encerclée'} : ses troupes s’épuisent`, { logOnly: true });
  }
}

/** Ouvre, lève ou conclut les sièges ; renvoie true si une poche a capitulé (tuiles changées de mains). */
export function updateSieges(state, toast) {
  if (state._simTick % SIEGE_CHECK_TICKS !== 0) return false;
  let tilesChanged = false;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive || (ent.besiegedBy === 0 && ent.incomingFrom.size === 0)) continue;

    const besieger = ent.tileCount <= MAX_ENCIRCLED_POCKET ? findBesieger(state, ent) : null;
    // Un voisin en paix peut entourer une poche sans l'assiéger : il faut une attaque pour ouvrir le siège
    const sieging =
      besieger && besieger.alive && canAttackEntity(state, besieger.id, ent.id).ok &&
      (ent.besiegedBy === besieger.id || ent.incomingFrom.has(besieger.id));
    if (!sieging) {
      ent.besiegedBy = 0;
    } else if (!holdsWhenEncircled(ent)) {
      surrender(state, ent, besieger, toast);
      tilesChanged = true;
    } else if (ent.besiegedBy !== besieger.id) {
      ent.besiegedBy = besieger.id;
      announceSiege(ent, besieger, toast);
    }
  }
  return tilesChanged;
}

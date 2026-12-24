/**
 * Rôle : Rencontres entre factions (brouillard de guerre) : terres à portée de vue, unités de passage et connaissances partagées entre alliés. Une faction jamais rencontrée ne peut être ni visée au loin, ni contactée.
 * Exports : hasMet, columnSight, updateContacts.
 * Dépendances : config/constants.js, config/fog.js, state/diplomacy-store.js, state/contact-store.js (par state.diplomacy.contacts), expeditions.js.
 */

import { TICK_STEP } from '../config/constants.js';
import { CONTACT_MARGIN, SIGHT_RANGE, UNIT_SIGHT } from '../config/fog.js';
import { areAllied } from '../state/diplomacy-store.js';
import { scoutReach } from './expeditions.js';

// Secondes entre deux relevés complets des terres, étalés par bandes
const SCAN_SECONDS = 3;
const UNIT_PERIOD = 8; // en pas
const SHARE_PERIOD = 30;

/** Ces deux factions se connaissent-elles ? Toujours vrai sans brouillard. */
export function hasMet(state, a, b) {
  if (!state.rules.fog || a === b) return true;
  return state.diplomacy.contacts.has(a.id, b.id) || areAllied(state.diplomacy, a.id, b.id);
}

// Points relevés autour d'une case, vers l'avant seulement : l'autre moitié est vue depuis la case d'en face
const reaches = new Map();
function reachOffsets(range) {
  let reach = reaches.get(range);
  if (!reach) {
    const step = Math.max(4, Math.round(range / 6));
    const n = Math.floor(range / step);
    const offsets = [];
    for (let dy = 0; dy <= n; dy++) {
      for (let dx = -n; dx <= n; dx++) {
        if ((dy === 0 && dx <= 0) || (dx * dx + dy * dy) * step * step > range * range) continue;
        offsets.push([dx * step, dy * step]);
      }
    }
    reach = { step, offsets };
    reaches.set(range, reach);
  }
  return reach;
}

function scanLands(state, contacts) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const { step, offsets } = reachOffsets(SIGHT_RANGE[state.rules.sight] * CONTACT_MARGIN);
  const rows = Math.ceil(height / step);
  const end = Math.min(rows, contacts.scanRow + Math.ceil((rows * TICK_STEP) / SCAN_SECONDS));
  for (let r = contacts.scanRow; r < end; r++) {
    const y = r * step;
    for (let x = 0; x < width; x += step) {
      const id = owner[y * width + x];
      if (id === 0) continue;
      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        if (nx < 0 || nx >= width || ny >= height) continue;
        const other = owner[ny * width + nx];
        if (other !== 0 && other !== id) contacts.note(id, other);
      }
    }
  }
  contacts.scanRow = end < rows ? end : 0;
}

// Une unité rencontre les pays dont elle longe les terres, et s'en fait connaître
function scanAround(state, contacts, ownerId, x, y, range) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const n = 3;
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      if (i * i + j * j > n * n) continue;
      const tx = Math.floor(x + (i * range) / n);
      const ty = Math.floor(y + (j * range) / n);
      if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
      const other = owner[ty * width + tx];
      if (other !== 0 && other !== ownerId) contacts.note(ownerId, other);
    }
  }
}

/** Portée de vue d'une colonne : celle d'une unité ordinaire, ou celle de l'expédition selon ses hommes. */
export function columnSight(c) {
  return c.scout ? scoutReach(c) : UNIT_SIGHT;
}

export function updateContacts(state) {
  if (!state.rules.fog) return;
  const { diplomacy } = state;
  const { contacts } = diplomacy;
  if (contacts.size === 0) contacts.reserve(state.entities.reduce((max, e) => Math.max(max, e.id), 0));
  scanLands(state, contacts);
  if (state._simTick % UNIT_PERIOD === 0) {
    for (const s of state.ships) scanAround(state, contacts, s.ownerId, s.x, s.y, UNIT_SIGHT);
    for (const c of diplomacy.contingents) scanAround(state, contacts, c.fromId, c.x, c.y, columnSight(c));
    for (const e of diplomacy.emissaries) if (e.kind !== 'spy') scanAround(state, contacts, e.fromId, e.x, e.y, UNIT_SIGHT);
  }
  if (state._simTick % SHARE_PERIOD === 0) {
    for (const { a, b } of diplomacy.alliances.values()) contacts.share(a, b);
  }
}

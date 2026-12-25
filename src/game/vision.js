/**
 * Rôle : Calcul de la vue du joueur de cet écran (brouillard de guerre) : environs de ses terres, de celles de ses alliés et de leurs unités, souvenir de ce qui sort de la vue. Rien ici ne change le cours de la partie.
 * Exports : openVision, updateVision, refreshShown.
 * Dépendances : config/fog.js, state/diplomacy-store.js, state/vision-store.js, camps.js, contacts.js.
 */

import { SIGHT_RANGE, SIGHT_WOBBLE, UNIT_SIGHT } from '../config/fog.js';
import { areAllied } from '../state/diplomacy-store.js';
import { CELL_SHIFT, VisionStore } from '../state/vision-store.js';
import { isCampAlly } from './camps.js';
import { columnSight } from './contacts.js';

const CELL = 1 << CELL_SHIFT;
const FAR = 0xffff;
// Pas droit et diagonal de la carte des distances, en tiers de cellule
const STRAIGHT = 3;
const DIAGONAL = 4;

export function openVision(state) {
  state.vision = state.rules.fog ? new VisionStore(state.map) : null;
}

// Distance de chaque cellule aux terres amies, en deux passes
function measureReach(state, isFriend) {
  const { cols, rows, reach, width, height } = state.vision;
  const owner = state.ownerGrid;
  for (let r = 0; r < rows; r++) {
    const y0 = Math.min(height - 1, r * CELL + 1);
    const y1 = Math.min(height - 1, r * CELL + 3);
    for (let c = 0; c < cols; c++) {
      const x0 = Math.min(width - 1, c * CELL + 1);
      const x1 = Math.min(width - 1, c * CELL + 3);
      const near = isFriend[owner[y0 * width + x0]] || isFriend[owner[y0 * width + x1]]
        || isFriend[owner[y1 * width + x0]] || isFriend[owner[y1 * width + x1]];
      reach[r * cols + c] = near ? 0 : FAR;
    }
  }
  const relax = (i, j, cost) => {
    const d = reach[j] + cost;
    if (d < reach[i]) reach[i] = d;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c > 0) relax(i, i - 1, STRAIGHT);
      if (r === 0) continue;
      relax(i, i - cols, STRAIGHT);
      if (c > 0) relax(i, i - cols - 1, DIAGONAL);
      if (c < cols - 1) relax(i, i - cols + 1, DIAGONAL);
    }
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (c < cols - 1) relax(i, i + 1, STRAIGHT);
      if (r === rows - 1) continue;
      relax(i, i + cols, STRAIGHT);
      if (c < cols - 1) relax(i, i + cols + 1, DIAGONAL);
      if (c > 0) relax(i, i + cols - 1, DIAGONAL);
    }
  }
}

function seeAround(vision, x, y, range) {
  const { cols, rows, nextLive, wobble } = vision;
  const cx = x / CELL - 0.5;
  const cy = y / CELL - 0.5;
  const max = (range * (1 + SIGHT_WOBBLE)) / CELL;
  for (let r = Math.max(0, Math.ceil(cy - max)); r <= Math.min(rows - 1, cy + max); r++) {
    for (let c = Math.max(0, Math.ceil(cx - max)); c <= Math.min(cols - 1, cx + max); c++) {
      const i = r * cols + c;
      const limit = (range * (1 + SIGHT_WOBBLE * wobble[i])) / CELL;
      if ((c - cx) * (c - cx) + (r - cy) * (r - cy) <= limit * limit) nextLive[i] = 1;
    }
  }
}

// Recopie les propriétaires réels d'une cellule dans la carte connue du joueur
function copyCell(state, c, r) {
  const { shown, width, height } = state.vision;
  const x0 = c * CELL;
  const x1 = Math.min(width, x0 + CELL);
  for (let y = r * CELL; y < Math.min(height, (r + 1) * CELL); y++) {
    for (let i = y * width + x0; i < y * width + x1; i++) shown[i] = state.ownerGrid[i];
  }
}

// Vue nouvelle ou perdue : la cellule est relevée une dernière fois et sera repeinte
function applyLive(state) {
  const { vision } = state;
  const { cols, rows, live, nextLive, explored, width, height } = vision;
  let changed = false;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (live[i] === nextLive[i]) continue;
      changed = true;
      live[i] = nextLive[i];
      if (live[i]) explored[i] = 1;
      copyCell(state, c, r);
      state.markDirtyTile(c * CELL, r * CELL);
      state.markDirtyTile(Math.min(width - 1, c * CELL + CELL - 1), Math.min(height - 1, r * CELL + CELL - 1));
    }
  }
  if (changed) vision.version++;
}

// Place des noms : cœur de la partie connue de chaque pays, en vue de préférence
function placeAnchors(vision) {
  const { cols, rows, shown, live, explored, width, height } = vision;
  const sums = new Map();
  const ownerOf = (c, r) => shown[Math.min(height - 1, r * CELL + 2) * width + Math.min(width - 1, c * CELL + 2)];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const id = explored[i] ? ownerOf(c, r) : 0;
      if (id === 0) continue;
      let s = sums.get(id);
      if (!s) sums.set(id, (s = { cells: 0, seen: 0, x: 0, y: 0, vx: 0, vy: 0, best: Infinity, bx: 0, by: 0 }));
      s.cells++;
      s.x += c;
      s.y += r;
      if (live[i]) {
        s.seen++;
        s.vx += c;
        s.vy += r;
      }
    }
  }
  for (const s of sums.values()) {
    const n = s.seen || s.cells;
    s.mx = (s.seen ? s.vx : s.x) / n;
    s.my = (s.seen ? s.vy : s.y) / n;
  }
  // Un barycentre peut tomber hors du pays : on retient sa cellule la plus proche
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const id = explored[i] ? ownerOf(c, r) : 0;
      if (id === 0) continue;
      const s = sums.get(id);
      if (s.seen > 0 && !live[i]) continue;
      const d = (c - s.mx) * (c - s.mx) + (r - s.my) * (r - s.my);
      if (d < s.best) {
        s.best = d;
        s.bx = c;
        s.by = r;
      }
    }
  }
  vision.anchors.clear();
  for (const [id, s] of sums) {
    vision.anchors.set(id, { x: s.bx * CELL + 2, y: s.by * CELL + 2, tiles: s.cells * CELL * CELL, isLive: s.seen > 0 });
  }
}

/** Refait la vue du joueur ; appelé à la pose de sa capitale puis plusieurs fois par seconde de partie. */
export function updateVision(state) {
  const { vision, player, diplomacy } = state;
  if (!vision || vision.revealed) return;
  const isFriend = new Uint8Array(state.entities.reduce((max, e) => Math.max(max, e.id), 0) + 1);
  for (const ent of state.entities) {
    if (ent === player || isCampAlly(ent, player) || areAllied(diplomacy, ent.id, player.id)) isFriend[ent.id] = 1;
  }
  measureReach(state, isFriend);
  const range = SIGHT_RANGE[state.rules.sight];
  const { reach, nextLive, wobble } = vision;
  for (let i = 0; i < nextLive.length; i++) {
    nextLive[i] = reach[i] * CELL <= range * STRAIGHT * (1 + SIGHT_WOBBLE * wobble[i]) ? 1 : 0;
  }
  for (const s of state.ships) if (isFriend[s.ownerId]) seeAround(vision, s.x, s.y, UNIT_SIGHT);
  for (const c of diplomacy.contingents) if (isFriend[c.fromId]) seeAround(vision, c.x, c.y, columnSight(c));
  for (const e of diplomacy.emissaries) if (e.fromId === player.id) seeAround(vision, e.x, e.y, UNIT_SIGHT);
  applyLive(state);
  refreshShown(state);
  placeAnchors(vision);
  // Hors de vue, un pays garde le titre que le joueur lui a connu
  for (const [id, at] of vision.anchors) {
    const ent = state.getEntity(id);
    if (ent && (at.isLive || !vision.names.has(id))) vision.names.set(id, { name: ent.name, title: ent.title });
  }
}

/** Met à jour les propriétaires en vue dans les blocs modifiés depuis la dernière image ; la fin de partie lève le nuage. */
export function refreshShown(state) {
  const { vision } = state;
  if (!vision || vision.revealed) return;
  if (state.matchOutcome || state.player.hasResigned) {
    vision.revealed = true;
    vision.version++;
    state.territoryDirty = true;
    return;
  }
  if (!state.territoryDirty && !state.territoryPartialDirty) return;
  const { cols, rows, live } = vision;
  const region = state.getDirtyRegion();
  const shift = region ? region.shift - CELL_SHIFT : 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!live[r * cols + c]) continue;
      if (region && !region.blocks[(r >> shift) * region.cols + (c >> shift)]) continue;
      copyCell(state, c, r);
    }
  }
}

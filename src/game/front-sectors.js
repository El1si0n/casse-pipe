/**
 * Rôle : Fronts entre deux entités : relevé des cases de contact, partage en secteurs suivis d'un tick à l'autre, rattachement des vagues.
 * Exports : computeFrontSectors, getCanonicalSectors, trackFrontSectors, getTrackedSectors, pruneFrontTracks, assignWaveToSector.
 * Dépendances : src/config/constants.js, src/config/terrain.js, front-split.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { partitionFront } from './front-split.js';

// Grille fine 3 px : sépare les vrais fronts multiples tout en pontant les rivières fines
const CELL = 3;
// Un éclat de front plus petit que cela rejoint le front voisin s'il est à moins de FOLD_CELLS cellules
const FRAGMENT_POINTS = 6;
const FOLD_CELLS = 3;
// Au-delà, le repère d'un ancien front ne désigne plus les cases relevées
const ANCHOR_REACH_SQ = 30 * 30;
// Ticks pendant lesquels un front sans combat garde son identité
const TRACK_TTL = 45;

const pairKey = (lowId, highId) => lowId * 65536 + highId;

// Cases de a au contact de b, rangées par cellule
function collectContactCells(state, a, b) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const cells = new Map();
  const ix0 = Math.max(0, Math.max(a.minX, b.minX) - 1);
  const ix1 = Math.min(width - 1, Math.min(a.maxX, b.maxX) + 1);
  const iy0 = Math.max(0, Math.max(a.minY, b.minY) - 1);
  const iy1 = Math.min(height - 1, Math.min(a.maxY, b.maxY) + 1);
  // Clé décalée de FOLD_CELLS : les voisins hors carte ne se confondent avec aucune cellule réelle
  const stride = Math.ceil(width / CELL) + 2 * FOLD_CELLS + 1;
  const keyOf = (cx, cy) => (cy + FOLD_CELLS) * stride + cx + FOLD_CELLS;

  for (let y = iy0; y <= iy1; y++) {
    const row = y * width;
    for (let x = ix0; x <= ix1; x++) {
      const idx = row + x;
      if (owner[idx] !== a.id || !isPassableTerrain(terrain[idx])) continue;
      let touches = false;
      for (let d = 0; d < 4 && !touches; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        touches = owner[nIdx] === b.id && isPassableTerrain(terrain[nIdx]);
      }
      if (!touches) continue;
      const cx = (x / CELL) | 0;
      const cy = (y / CELL) | 0;
      const key = keyOf(cx, cy);
      let cell = cells.get(key);
      if (!cell) {
        cell = { cx, cy, points: [], group: null };
        cells.set(key, cell);
      }
      cell.points.push({ x, y });
    }
  }
  return { cells, keyOf };
}

// Regroupe les cellules voisines, puis rattache les éclats isolés au front le plus proche
function groupCells({ cells, keyOf }) {
  const groups = [];
  for (const start of cells.values()) {
    if (start.group) continue;
    const group = { cells: [], count: 0 };
    groups.push(group);
    start.group = group;
    const stack = [start];
    while (stack.length > 0) {
      const cur = stack.pop();
      group.cells.push(cur);
      group.count += cur.points.length;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = cells.get(keyOf(cur.cx + dx, cur.cy + dy));
          if (!next || next.group) continue;
          next.group = group;
          stack.push(next);
        }
      }
    }
  }

  for (let g = 0; g < groups.length && groups.length > 1; g++) {
    const group = groups[g];
    if (group.count === 0 || group.count >= FRAGMENT_POINTS) continue;
    let host = null;
    let bestD2 = Infinity;
    for (let c = 0; c < group.cells.length; c++) {
      const { cx, cy } = group.cells[c];
      for (let dy = -FOLD_CELLS; dy <= FOLD_CELLS; dy++) {
        for (let dx = -FOLD_CELLS; dx <= FOLD_CELLS; dx++) {
          const near = cells.get(keyOf(cx + dx, cy + dy));
          if (!near || near.group === group) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; host = near.group; }
        }
      }
    }
    if (!host) continue;
    for (let c = 0; c < group.cells.length; c++) {
      group.cells[c].group = host;
      host.cells.push(group.cells[c]);
    }
    host.count += group.count;
    group.count = 0;
  }

  return groups
    .filter((group) => group.count > 0)
    .map((group) => ({ pts: group.cells.flatMap((cell) => cell.points), anchors: [] }));
}

// Confie chaque repère du tick précédent au front qui passe le plus près de lui
function attachAnchors(fronts, anchors) {
  for (let i = 0; i < anchors.length; i++) {
    let best = null;
    let bestD2 = ANCHOR_REACH_SQ;
    for (let f = 0; f < fronts.length; f++) {
      const pts = fronts[f].pts;
      for (let p = 0; p < pts.length; p++) {
        const d2 = DMath.sq(pts[p].x - anchors[i].x) + DMath.sq(pts[p].y - anchors[i].y);
        if (d2 < bestD2) { bestD2 = d2; best = fronts[f]; }
      }
    }
    if (best) best.anchors.push(anchors[i]);
  }
}

// Cases de b face au secteur : relevées secteur par secteur, un secteur a donc toujours un vis-à-vis
function collectEnemyPoints(state, pts, enemyId) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const seen = new Set();
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    for (let d = 0; d < 4; d++) {
      const x = pts[i].x + DX4[d];
      const y = pts[i].y + DY4[d];
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      const idx = y * width + x;
      if (owner[idx] !== enemyId || !isPassableTerrain(terrain[idx]) || seen.has(idx)) continue;
      seen.add(idx);
      out.push({ x, y });
    }
  }
  return out;
}

function buildSector(state, id, pts, enemyId) {
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < pts.length; i++) { sumX += pts[i].x; sumY += pts[i].y; }
  const avgX = sumX / pts.length;
  const avgY = sumY / pts.length;
  let center = pts[0];
  let bestD2 = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d2 = DMath.sq(pts[i].x - avgX) + DMath.sq(pts[i].y - avgY);
    if (d2 < bestD2) { bestD2 = d2; center = pts[i]; }
  }
  return {
    id, x: center.x, y: center.y, count: pts.length,
    points: pts, enemyPoints: collectEnemyPoints(state, pts, enemyId),
  };
}

/** Tous les secteurs entre a et b, du plus long au plus court ; id vaut 0 tant que le secteur n'est pas suivi. */
export function computeFrontSectors(state, a, b) {
  const fronts = groupCells(collectContactCells(state, a, b));
  if (fronts.length === 0) return [];
  const track = state.frontTracks.get(pairKey(a.id, b.id));
  if (track) attachAnchors(fronts, track.sectors);

  const sectors = [];
  for (let f = 0; f < fronts.length; f++) {
    const parts = partitionFront(fronts[f].pts, fronts[f].anchors);
    for (let p = 0; p < parts.length; p++) sectors.push(buildSector(state, parts[p].id, parts[p].pts, b.id));
  }
  return sectors.sort((s1, s2) => s2.count - s1.count);
}

export function getCanonicalSectors(state, a, b) {
  const aIsSideA = a.id <= b.id;
  return { sectors: aIsSideA ? computeFrontSectors(state, a, b) : computeFrontSectors(state, b, a), aIsSideA };
}

/** Relève les secteurs d'une paire en guerre et mémorise leur identité pour les ticks suivants (une fois par tick). */
export function trackFrontSectors(state, a, b) {
  const { sectors, aIsSideA } = getCanonicalSectors(state, a, b);
  for (let s = 0; s < sectors.length; s++) {
    if (sectors[s].id === 0) sectors[s].id = state._nextFrontId++;
  }
  const key = aIsSideA ? pairKey(a.id, b.id) : pairKey(b.id, a.id);
  state.frontTracks.set(key, { tick: state._simTick, sectors });
  return sectors;
}

/** Secteurs déjà relevés pendant ce tick, ou null. */
export function getTrackedSectors(state, a, b) {
  const aIsSideA = a.id <= b.id;
  const track = state.frontTracks.get(aIsSideA ? pairKey(a.id, b.id) : pairKey(b.id, a.id));
  return track && track.tick === state._simTick ? { sectors: track.sectors, aIsSideA } : null;
}

export function pruneFrontTracks(state) {
  for (const [key, track] of state.frontTracks) {
    if (state._simTick - track.tick > TRACK_TTL) state.frontTracks.delete(key);
  }
}

/**
 * Secteur d'une vague : elle garde le sien (wave.sectorId) tant que son assaut n'a pas nettement basculé
 * vers un autre, sinon celui que couvre le mieux sa file d'assaut, sinon le plus proche.
 */
export function assignWaveToSector(wave, sectors, waveIsSideA, mapWidth) {
  if (!sectors || sectors.length === 0) return -1;
  if (sectors.length === 1) return 0;

  let ownIdx = -1;
  let ownOverlap = 0;
  let bestIdx = -1;
  let bestOverlap = 0;
  for (let s = 0; s < sectors.length; s++) {
    const targetPts = waveIsSideA ? sectors[s].enemyPoints : sectors[s].points;
    let overlap = 0;
    for (let p = 0; p < targetPts.length; p++) {
      if (wave.queued.has(targetPts[p].y * mapWidth + targetPts[p].x)) overlap++;
    }
    if (wave.sectorId && sectors[s].id === wave.sectorId) {
      ownIdx = s;
      ownOverlap = overlap;
    }
    if (overlap > bestOverlap) { bestOverlap = overlap; bestIdx = s; }
  }
  if (ownIdx >= 0 && bestOverlap <= ownOverlap * 1.6 + 8) return ownIdx;
  if (bestIdx >= 0) return bestIdx;

  bestIdx = 0;
  let bestD2 = Infinity;
  for (let s = 0; s < sectors.length; s++) {
    const pts = sectors[s].points;
    for (let p = 0; p < pts.length; p++) {
      const d2 = DMath.sq(pts[p].x - wave.frontX) + DMath.sq(pts[p].y - wave.frontY);
      if (d2 < bestD2) { bestD2 = d2; bestIdx = s; }
    }
  }
  return bestIdx;
}

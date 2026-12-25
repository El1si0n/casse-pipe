/**
 * Rôle : Gel et dégel des eaux au fil de l'hiver (banquise, lacs, fleuves, rivières), une zone à la fois, avec mise à jour locale du terrain, des masses terrestres et de la grille navale.
 * Exports : prepareSeaIce, openSeaIce, updateSeaIce, resetSeaIce, measureIceReach.
 * Dépendances : config/terrain.js, state/entity-store.js, game/fresh-ice.js, game/ice-fronts.js, game/ice-zones.js, game/narrow-seas.js, game/ice-units.js.
 */

import { isIceSheet, TERRAIN } from '../config/terrain.js';
import { releaseTile } from '../state/entity-store.js';
import { followRiverIce, freshIceSteps } from './fresh-ice.js';
import { frozenCount } from './ice-fronts.js';
import { settleUnitsOnIceChange } from './ice-units.js';
import { iceZoneSteps } from './ice-zones.js';
import { narrowSeaSteps } from './narrow-seas.js';

// Lignes de carte traitées à chaque étape de la préparation
const STEP_ROWS = 160;
// Numéro commun des bras de mer étroits dans zoneAt
const NARROW_ZONE = 255;

// Annonces du journal, par famille d'eaux
const NEWS = {
  sea: {
    frozen: 'Les glaces prennent dans les eaux froides : détroits fermés aux navires, ouverts à la marche',
    thawing: 'La débâcle commence : la banquise se disloque',
  },
  fresh: {
    frozen: 'Les eaux douces gèlent dans les terres froides : lacs et fleuves se traversent à pied',
    thawing: 'Le dégel gagne les eaux douces : la glace des lacs et des fleuves cède',
  },
};

// Étendue des masses terrestres sur les cases from à to (exclue), complétée dans lands
function measureLands(lands, baseComponent, width, from, to) {
  for (let i = from; i < to; i++) {
    const comp = baseComponent[i];
    if (comp === 0) continue;
    const x = i % width;
    const y = (i / width) | 0;
    const land = lands[comp] || (lands[comp] = { size: 0, minX: x, maxX: x, minY: y, maxY: y });
    land.size++;
    if (x < land.minX) land.minX = x;
    if (x > land.maxX) land.maxX = x;
    land.maxY = y;
  }
}

// Préparation unique par carte, par étapes : eaux qui gèleront, étendue de chaque masse terrestre et données d'origine
function* iceSteps(map) {
  const { width, landComponent } = map;
  // Terrain sans glace, à lire pour tout ce qui ne dépend pas de la saison (fonds de carte, climat)
  map.ground = map.terrain.slice();
  const { zones, zoneAt, landSum } = yield* iceZoneSteps(map);
  const narrow = landSum ? yield* narrowSeaSteps(map, landSum, zoneAt) : null;
  const fresh = yield* freshIceSteps(map, narrow);
  for (const zone of fresh.zones) {
    if (zone.kind === 'sea') for (const idx of zone.tiles) zoneAt[idx] = NARROW_ZONE;
  }
  const baseComponent = landComponent.slice();
  const lands = [null];
  for (let i = 0; i < baseComponent.length; i += width * STEP_ROWS) {
    measureLands(lands, baseComponent, width, i, Math.min(baseComponent.length, i + width * STEP_ROWS));
    yield;
  }
  const labels = lands.map((_, i) => i);
  return {
    zones: zones.concat(fresh.zones), rivers: fresh.rivers, zoneAt, lands, baseComponent, baseLand: map.totalPassableLand,
    // Masse terrestre en vigueur pour chaque masse d'origine (elle-même hors des zones gelées), et la même en ne comptant que les fleuves gelés
    labels, fordLabels: labels,
    // Zones gelées et dernière annonce faite, par famille d'eaux
    frozen: { sea: 0, fresh: 0 }, told: { sea: null, fresh: null },
    isActive: false,
  };
}

/** Avance la préparation des glaces d'une étape, sur des eaux encore libres ; true une fois prête. */
export function prepareSeaIce(map) {
  if (map.ice) return true;
  if (!map.iceDraft) map.iceDraft = iceSteps(map);
  const step = map.iceDraft.next();
  if (!step.done) return false;
  map.ice = step.value;
  map.iceDraft = null;
  return true;
}

// Terres reliées par la glace des zones données : chaque groupe prend le nom de sa plus grande masse, seules les petites sont à renommer
function computeLabels(ice, zones) {
  const parent = ice.lands.map((_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a];
    return a;
  };
  for (const zone of zones) {
    for (const linked of zone.stages[zone.level].lands) {
      for (let i = 1; i < linked.length; i++) {
        const a = find(linked[0]);
        const b = find(linked[i]);
        if (a === b) continue;
        if (ice.lands[a].size >= ice.lands[b].size) parent[b] = a;
        else parent[a] = b;
      }
    }
  }
  return parent.map((_, i) => find(i));
}

// Change la masse terrestre d'une case et les possessions de son occupant
function relabelTile(state, idx, label) {
  const { landComponent } = state.map;
  const ownerId = state.ownerGrid[idx];
  if (ownerId !== 0) {
    const counts = state.getEntity(ownerId)?.compCounts;
    if (counts) {
      const old = landComponent[idx];
      const left = (counts.get(old) || 0) - 1;
      if (left > 0) counts.set(old, left);
      else counts.delete(old);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
  }
  landComponent[idx] = label;
}

function updateLabels(state) {
  const { map } = state;
  const { ice, width } = map;
  const labels = computeLabels(ice, ice.zones);
  ice.fordLabels = computeLabels(ice, ice.zones.filter((zone) => zone.ice === TERRAIN.FROZEN_FLEUVE));
  for (let comp = 1; comp < labels.length; comp++) {
    if (labels[comp] === ice.labels[comp]) continue;
    const land = ice.lands[comp];
    for (let y = land.minY; y <= land.maxY; y++) {
      for (let i = y * width + land.minX; i <= y * width + land.maxX; i++) {
        if (ice.baseComponent[i] === comp) relabelTile(state, i, labels[comp]);
      }
    }
  }
  ice.labels = labels;
  // Chaque morceau de glace prend le nom des terres qu'il touche
  for (const { tiles, stages, level } of ice.zones) {
    const { lands, pieceOf } = stages[level];
    for (let i = 0; i < pieceOf.length; i++) {
      const label = labels[lands[pieceOf[i] - 1][0]];
      if (map.landComponent[tiles[i]] !== label) relabelTile(state, tiles[i], label);
    }
  }
}

// Gèle ou dégèle les cases d'une zone jusqu'au palier level ; rend les cases rendues à l'eau, ou null. Les masses terrestres et la grille navale suivent à part.
function turnTiles(state, zone, level) {
  const { map } = state;
  const { terrain, ground, landComponent, width, ice } = map;
  const from = frozenCount(zone, zone.level);
  const to = frozenCount(zone, level);
  for (let i = from; i < to; i++) terrain[zone.tiles[i]] = zone.ice;
  for (let i = to; i < from; i++) {
    const idx = zone.tiles[i];
    // La tuile est rendue avant de redevenir de l'eau : ses poids sont retirés tels qu'ils avaient été comptés
    if (state.ownerGrid[idx] !== 0) {
      releaseTile(state, idx, idx % width, (idx / width) | 0);
      map.totalPassableLand--;
    }
    terrain[idx] = ground[idx];
    landComponent[idx] = 0;
  }
  if (zone.level === 0) ice.frozen[zone.kind]++;
  if (level === 0) ice.frozen[zone.kind]--;
  zone.level = level;
  return to < from ? new Set(zone.tiles.subarray(to, from)) : null;
}

// Palier que l'hiver réclame : la simulation le bascule quand ses cases sont à demi prises à l'image
function wantedLevel(zone) {
  return Math.floor(zone.front * zone.steps + 0.5);
}

// Fait suivre l'hiver aux rivières et à l'image de chaque zone, en continu
function followWinter(map, winter) {
  const { ice } = map;
  followRiverIce(map, ice.rivers, winter);
  ice.isActive = ice.rivers.frozen > 0;
  for (const zone of ice.zones) {
    zone.front = Math.max(0, Math.min(1, (winter - zone.winterStart) / zone.winterSpan));
    if (zone.front > 0 || zone.level > 0) ice.isActive = true;
  }
}

function tell(ice, kind, news, toast) {
  if (ice.told[kind] === news) return;
  ice.told[kind] = news;
  if (toast) toast(NEWS[kind][news], { logOnly: true, scope: 'world' });
}

/** Prend d'un coup toutes les eaux que la saison d'ouverture gèle : le monde se montre tel qu'il est dès le choix des capitales. */
export function openSeaIce(state) {
  const { map } = state;
  if (!state.season || state.season.winter === 0 || !state.rules.seaIce) return;
  while (!prepareSeaIce(map));
  followWinter(map, state.season.winter);
  const turned = map.ice.zones.filter((zone) => wantedLevel(zone) !== zone.level);
  if (turned.length === 0) return;
  for (const zone of turned) turnTiles(state, zone, wantedLevel(zone));
  updateLabels(state);
  if (state.naval) state.naval.refreshAreas(turned);
}

/** Suit l'hiver zone par zone (une seule bascule par tick). Retourne true si des cases ont gelé ou dégelé ce tick. */
export function updateSeaIce(state, toast) {
  const { map } = state;
  if (state.state !== 'PLAYING' || !map || !state.season || !state.rules.seaIce) return false;
  while (!prepareSeaIce(map));
  const { ice } = map;
  if (state.season.winter === 0 && !ice.isActive) return false;
  followWinter(map, state.season.winter);
  const due = ice.zones.find((zone) => wantedLevel(zone) !== zone.level);
  let thawed = null;
  if (due) {
    const level = wantedLevel(due);
    if (level < due.level) tell(ice, due.kind, 'thawing', toast);
    thawed = turnTiles(state, due, level);
    updateLabels(state);
    if (state.naval) state.naval.refreshAreas([due]);
  }
  for (const kind in ice.frozen) {
    if (ice.frozen[kind] === 0) ice.told[kind] = null;
    else if (!ice.told[kind]) tell(ice, kind, 'frozen', toast);
  }
  if (!due) return false;
  settleUnitsOnIceChange(state, { zone: due, thawed }, toast);
  return true;
}

/** Rétablit les eaux libres sans toucher aux entités (retour au menu, carte rechargée). Retourne true si la carte était gelée. */
export function resetSeaIce(map) {
  const ice = map && map.ice;
  if (!ice) return false;
  const wasFrozen = ice.frozen.sea + ice.frozen.fresh > 0;
  map.terrain.set(map.ground);
  map.landComponent.set(ice.baseComponent);
  map.totalPassableLand = ice.baseLand;
  map.ice = null;
  return wasFrozen;
}

// La ligne droite d'une case à une autre passe-t-elle sur la glace d'une mer ou d'un lac ?
function crossesIce(map, fromIdx, toX, toY) {
  const { width, terrain } = map;
  const x = fromIdx % width;
  const y = (fromIdx / width) | 0;
  const steps = Math.max(Math.abs(toX - x), Math.abs(toY - y));
  for (let s = 1; s < steps; s++) {
    const px = x + Math.round(((toX - x) * s) / steps);
    const py = y + Math.round(((toY - y) * s) / steps);
    if (isIceSheet(terrain[py * width + px])) return true;
  }
  return false;
}

/**
 * Distance d'une expansion à son but si elle a de quoi s'aventurer sur la glace des mers et des lacs, sinon 0 : elle vise
 * cette glace, la trouve en travers de sa route, ou veut une terre que l'attaquant n'atteint pas autrement (un fleuve
 * gelé se passe sans détour). Dans tous les autres cas, ses troupes s'y perdraient pour rien.
 */
export function measureIceReach(state, ent, focusX, focusY) {
  const { map } = state;
  if (!map.ice || map.ice.frozen.sea + map.ice.frozen.fresh === 0 || focusX < 0 || focusY < 0) return 0;
  const { width, terrain } = map;
  const { baseComponent, fordLabels } = map.ice;
  const toX = Math.floor(focusX);
  const toY = Math.floor(focusY);
  const goal = toY * width + toX;
  const target = fordLabels[baseComponent[goal]];
  // Cases de l'attaquant les plus proches du but : parmi toutes, et parmi celles d'où l'on y va à pied sec
  let bestD2 = Infinity;
  let dry = -1;
  let dryD2 = Infinity;
  for (let y = ent.minY; y <= ent.maxY; y++) {
    for (let x = ent.minX; x <= ent.maxX; x++) {
      const i = y * width + x;
      if (state.ownerGrid[i] !== ent.id) continue;
      const d2 = (x - toX) * (x - toX) + (y - toY) * (y - toY);
      if (d2 < bestD2) bestD2 = d2;
      if (d2 < dryD2 && target && fordLabels[baseComponent[i]] === target) {
        dryD2 = d2;
        dry = i;
      }
    }
  }
  if (bestD2 === Infinity) return 0;
  const isCrossing = isIceSheet(terrain[goal]) || (target && (dry < 0 || crossesIce(map, dry, toX, toY)));
  return isCrossing ? Math.max(1, Math.sqrt(bestD2)) : 0;
}

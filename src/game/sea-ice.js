/**
 * Rôle : Banquise saisonnière : gel et dégel des petites zones prévues, une à la fois, avec mise à jour locale du terrain, des masses terrestres et de la grille navale.
 * Exports : prepareSeaIce, updateSeaIce, resetSeaIce, wantsIceCrossing.
 * Dépendances : config/seasons.js, config/terrain.js, state/entity-store.js, game/ice-zones.js, game/ice-units.js.
 */

import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import { releaseTile } from '../state/entity-store.js';
import { settleUnitsOnIceChange } from './ice-units.js';
import { iceZoneSteps } from './ice-zones.js';

// Lignes de carte traitées à chaque étape de la préparation
const STEP_ROWS = 160;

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

// Préparation unique par carte, par étapes : zones de gel, étendue de chaque masse terrestre et données d'origine
function* iceSteps(map) {
  const { width, landComponent } = map;
  const { zones, zoneAt } = yield* iceZoneSteps(map);
  const baseComponent = landComponent.slice();
  const lands = [null];
  for (let i = 0; i < baseComponent.length; i += width * STEP_ROWS) {
    measureLands(lands, baseComponent, width, i, Math.min(baseComponent.length, i + width * STEP_ROWS));
    yield;
  }
  return {
    zones, zoneAt, lands, baseComponent, baseLand: map.totalPassableLand,
    // Masse terrestre en vigueur pour chaque masse d'origine (elle-même hors des zones gelées)
    labels: lands.map((_, i) => i),
    frozenZones: 0, front: 0, thawing: false,
  };
}

/** Avance la préparation de la banquise d'une étape, sur une mer encore libre ; true une fois prête. */
export function prepareSeaIce(map) {
  if (map.ice) return true;
  if (!map.iceDraft) map.iceDraft = iceSteps(map);
  const step = map.iceDraft.next();
  if (!step.done) return false;
  map.ice = step.value;
  map.iceDraft = null;
  return true;
}

function frozenCount(zone, level) {
  return Math.ceil((zone.tiles.length * level) / SEA_ICE.zoneSteps);
}

// Terres reliées par la glace : chaque groupe prend le nom de sa plus grande masse, seules les petites sont à renommer
function computeLabels(ice) {
  const parent = ice.lands.map((_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a];
    return a;
  };
  for (const zone of ice.zones) {
    const linked = zone.lands[zone.level];
    for (let i = 1; i < linked.length; i++) {
      const a = find(linked[0]);
      const b = find(linked[i]);
      if (a === b) continue;
      if (ice.lands[a].size >= ice.lands[b].size) parent[b] = a;
      else parent[a] = b;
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
  const labels = computeLabels(ice);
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
  for (const zone of ice.zones) {
    if (zone.level === 0) continue;
    const label = labels[zone.lands[zone.level][0]];
    const n = frozenCount(zone, zone.level);
    // Cases tout juste prises (sans masse) ou zone entière quand son groupe change de nom
    for (let i = zone.label === label ? zone.labelled : 0; i < n; i++) relabelTile(state, zone.tiles[i], label);
    zone.label = label;
    zone.labelled = n;
  }
}

function setZoneLevel(state, zone, level) {
  const { map } = state;
  const { terrain, landComponent, width } = map;
  const from = frozenCount(zone, zone.level);
  const to = frozenCount(zone, level);
  for (let i = from; i < to; i++) terrain[zone.tiles[i]] = TERRAIN.SEA_ICE;
  for (let i = to; i < from; i++) {
    const idx = zone.tiles[i];
    // La tuile est rendue avant de redevenir de l'eau : ses poids sont retirés tels qu'ils avaient été comptés
    if (state.ownerGrid[idx] !== 0) {
      releaseTile(state, idx, idx % width, (idx / width) | 0);
      map.totalPassableLand--;
    }
    terrain[idx] = zone.original[i];
    landComponent[idx] = 0;
  }
  if (zone.level === 0) map.ice.frozenZones++;
  if (level === 0) {
    map.ice.frozenZones--;
    zone.label = 0;
  }
  zone.labelled = Math.min(from, to);
  zone.level = level;
  updateLabels(state);
  if (state.naval) state.naval.refreshArea(zone.minX, zone.minY, zone.maxX, zone.maxY);
  return to < from ? new Set(zone.tiles.subarray(to, from)) : null;
}

function announce(ice, zone, level, toast) {
  if (level > zone.level && ice.frozenZones === 0) {
    ice.thawing = false;
    if (toast) toast('Les glaces prennent dans les eaux froides : détroits fermés aux navires, ouverts à la marche', { logOnly: true, scope: 'world' });
  } else if (level < zone.level && !ice.thawing) {
    ice.thawing = true;
    if (toast) toast('La débâcle commence : la banquise se disloque', { logOnly: true, scope: 'world' });
  }
}

/** Suit l'hiver zone par zone (une seule bascule par tick). Retourne true si des cases ont gelé ou dégelé ce tick. */
export function updateSeaIce(state, toast) {
  const { map } = state;
  if (state.state !== 'PLAYING' || !map || !state.season || !state.rules.seaIce) return false;
  while (!prepareSeaIce(map));
  const { ice } = map;
  const front = Math.max(0, Math.min(1, (state.season.winter - SEA_ICE.startWinter) / (SEA_ICE.fullWinter - SEA_ICE.startWinter)));
  if (front === 0 && ice.frozenZones === 0 && ice.front === 0) return false;
  ice.front = front;
  // L'image suit zone.front en continu ; la simulation bascule un palier quand ses cases sont à demi prises
  let due = null;
  let dueLevel = 0;
  for (const zone of ice.zones) {
    zone.front = Math.max(0, Math.min(1, (front - zone.start) / SEA_ICE.zoneSpan));
    if (due) continue;
    const level = Math.floor(zone.front * SEA_ICE.zoneSteps + 0.5);
    if (level === zone.level) continue;
    due = zone;
    dueLevel = level;
  }
  if (!due) return false;
  announce(ice, due, dueLevel, toast);
  const thawed = setZoneLevel(state, due, dueLevel);
  settleUnitsOnIceChange(state, { zone: due, thawed }, toast);
  return true;
}

/** Rétablit la mer libre sans toucher aux entités (retour au menu, carte rechargée). Retourne true si la carte était gelée. */
export function resetSeaIce(map) {
  const ice = map && map.ice;
  if (!ice) return false;
  const wasFrozen = ice.frozenZones > 0;
  for (const zone of ice.zones) {
    for (let i = 0; i < frozenCount(zone, zone.level); i++) map.terrain[zone.tiles[i]] = zone.original[i];
  }
  map.landComponent.set(ice.baseComponent);
  map.totalPassableLand = ice.baseLand;
  map.ice = null;
  return wasFrozen;
}

/**
 * Une expansion ne s'aventure sur la glace que si elle vise la banquise elle-même ou une terre que
 * l'attaquant n'atteint pas autrement : sinon ses troupes s'y perdraient pour rien.
 */
export function wantsIceCrossing(state, ent, focusX, focusY) {
  const { map } = state;
  if (!map.ice || map.ice.frozenZones === 0 || focusX < 0 || focusY < 0) return false;
  const { width, terrain } = map;
  const idx = Math.floor(focusY) * width + Math.floor(focusX);
  if (terrain[idx] === TERRAIN.SEA_ICE) return true;
  const base = map.ice.baseComponent;
  const target = base[idx];
  if (!target) return false;
  for (let y = ent.minY; y <= ent.maxY; y++) {
    for (let i = y * width + ent.minX; i <= y * width + ent.maxX; i++) {
      if (state.ownerGrid[i] === ent.id && base[i] === target) return false;
    }
  }
  return true;
}

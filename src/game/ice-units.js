/**
 * Rôle : Sort des unités quand la mer gèle ou dégèle : navires pris ou déroutés, colonnes et vagues surprises par la débâcle, nations sans terre.
 * Exports : settleUnitsOnIceChange.
 * Dépendances : config/seasons.js, config/terrain.js, core/format.js, enclaves.js, contingent-endpoints.js, naval-arrival.js, det-math.js.
 */

import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { formatTroops } from '../core/format.js';
import { isWaterTile } from './contingent-endpoints.js';
import { handleElimination } from './enclaves.js';
import { findNearbyCoast, rerouteShip } from './naval-arrival.js';

function tileAt(map, x, y) {
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(map.height - 1, Math.floor(y)));
  return ty * map.width + tx;
}

function log(isPlayer, toast, msg) {
  if (isPlayer && toast) toast(msg, { logOnly: true });
}

function routeHitsIce(map, ship) {
  let ax = ship.x;
  let ay = ship.y;
  for (let i = ship.segIdx + 1; i < ship.path.length; i++) {
    const b = ship.path[i];
    const steps = Math.max(1, Math.ceil(DMath.hypot(b.x - ax, b.y - ay)));
    for (let s = 1; s <= steps; s++) {
      const idx = tileAt(map, ax + ((b.x - ax) * s) / steps, ay + ((b.y - ay) * s) / steps);
      if (map.terrain[idx] === TERRAIN.SEA_ICE) return true;
    }
    ax = b.x;
    ay = b.y;
  }
  return false;
}

// Nouvelle route vers la même côte, sinon vers une côte voisine de la cible restée libre de glace
function rerouteToTarget(state, ship, comp) {
  if (ship.returning) return false;
  const last = ship.path[ship.path.length - 1];
  if (isWaterTile(state.map.terrain[tileAt(state.map, last.x, last.y)])) {
    if (rerouteShip(state, ship, Math.floor(last.x), Math.floor(last.y))) return true;
  }
  const coast = findNearbyCoast(state, ship.targetOwnerId, ship.landX, ship.landY, comp);
  if (!coast || !rerouteShip(state, ship, coast.seaX, coast.seaY)) return false;
  ship.landX = coast.landX;
  ship.landY = coast.landY;
  return true;
}

function rerouteHome(state, ship, owner, comp) {
  const home = state.naval.findDepartureCoast(owner, ship.x, ship.y, state.ownerGrid, comp);
  if (!home || !rerouteShip(state, ship, home.seaX, home.seaY)) return false;
  ship.returning = true;
  ship.landX = home.landX;
  ship.landY = home.landY;
  return true;
}

// Un navire pris attend le dégel sur place ; les autres contournent la glace, rentrent, ou attendent à défaut de passage
function settleShips(state, toast) {
  const { map } = state;
  for (const ship of state.ships) {
    const owner = state.getEntity(ship.ownerId);
    if (!owner || !owner.alive) continue;
    const wasBound = Boolean(ship.icebound);
    const inIce = map.terrain[tileAt(map, ship.x, ship.y)] === TERRAIN.SEA_ICE;
    let free = false;
    if (!inIce) {
      if (!routeHitsIce(map, ship)) {
        free = true;
      } else {
        const comp = state.naval.getOceanComponentAt(Math.floor(ship.x), Math.floor(ship.y));
        const wasReturning = ship.returning;
        if (comp && (rerouteToTarget(state, ship, comp) || rerouteHome(state, ship, owner, comp))) {
          free = true;
          if (!wasReturning && ship.returning) log(ship.isPlayer, toast, 'Route fermée par les glaces : le bateau fait demi-tour');
        }
      }
    }
    ship.icebound = !free;
    if (!free && !wasBound) {
      log(ship.isPlayer, toast, `Bateau pris dans les glaces · ${formatTroops(ship.troops)} hommes attendent le dégel`);
    } else if (free && wasBound) {
      log(ship.isPlayer, toast, 'Les glaces libèrent votre bateau');
    }
  }
}

// Le trajet restant d'une colonne traverse-t-il les abords de la zone qui vient de changer ?
function routeNearZone(c, zone) {
  const path = c.path || [];
  let ax = c.x;
  let ay = c.y;
  for (let i = c.segIdx || 0; i <= path.length; i++) {
    const b = i < path.length ? path[i] : { x: ax, y: ay };
    if (
      Math.max(ax, b.x) >= zone.minX - 3 && Math.min(ax, b.x) <= zone.maxX + 3 &&
      Math.max(ay, b.y) >= zone.minY - 3 && Math.min(ay, b.y) <= zone.maxY + 3
    ) return true;
    ax = b.x;
    ay = b.y;
  }
  return false;
}

// Colonnes à pied sur une glace qui cède : une part se noie, le reste poursuit en mer. Seules celles dont la route passe par là la recalculent.
function settleContingents(state, zone, justThawed, toast) {
  for (const c of state.diplomacy.contingents) {
    if (!routeNearZone(c, zone)) continue;
    c.iceReplan = true;
    c.replanTimer = 0;
    if (c.mode === 'sea' || !justThawed(tileAt(state.map, c.x, c.y))) continue;
    const lost = Math.floor(c.troops * SEA_ICE.breakupLoss);
    c.troops -= lost;
    c.mode = 'sea';
    c.gather = 0;
    const isPlayerSide = Boolean(state.player) && (c.fromId === state.player.id || c.toId === state.player.id);
    log(isPlayerSide, toast, `La glace cède sous le contingent vers ${c.toName} · ${formatTroops(lost)} perdus`);
  }
}

// Masse terrestre d'une expansion après recalcul : celle du but si l'attaquant y est présent, sinon la sienne la plus vaste
function componentForWave(state, ent, wave, remap) {
  const next = remap[wave.onlyComp] || 0;
  if (next && ent.compCounts.has(next)) return next;
  if (wave.focusX >= 0) {
    const atFocus = state.map.landComponent[tileAt(state.map, wave.focusX, wave.focusY)];
    if (atFocus && ent.compCounts.has(atFocus)) return atFocus;
  }
  let best = 0;
  let bestCount = 0;
  for (const [comp, count] of ent.compCounts) {
    if (count > bestCount) {
      best = comp;
      bestCount = count;
    }
  }
  return best;
}

function settleWaves(state, remap, justThawed, toast) {
  for (const ent of state.entities) {
    if (!ent.alive) continue;
    for (const wave of ent.waves) {
      if (wave.onlyComp > 0) wave.onlyComp = componentForWave(state, ent, wave, remap);
      if (!justThawed(tileAt(state.map, wave.frontX, wave.frontY))) continue;
      const lost = Math.floor(wave.remainingTroops * SEA_ICE.breakupLoss);
      wave.remainingTroops -= lost;
      if (lost > 0) log(ent.isPlayer, toast, `La glace cède sous votre offensive · ${formatTroops(lost)} perdus`);
    }
  }
}

// Une nation qui ne tenait plus que la glace disparaît avec elle
function dropLandlessEntities(state, toast) {
  for (const ent of state.entities) {
    if (!ent.alive || ent.tileCount > 0) continue;
    handleElimination(state, ent, null);
    if (!toast) continue;
    if (ent.isPlayer) toast('Vos dernières terres ont sombré avec la banquise', { icon: 'danger', tone: 'danger' });
    else if (ent.type !== 'bot') toast(`${ent.name} a disparu avec la banquise`, { logOnly: true, scope: 'world' });
  }
}

/** À appeler après chaque bascule d'une zone, une fois terrain, masses terrestres et grille navale à jour (thawed : cases dégelées ou null). */
export function settleUnitsOnIceChange(state, { zone, thawed }, toast) {
  const justThawed = (idx) => thawed !== null && thawed.has(idx);
  if (thawed) dropLandlessEntities(state, toast);
  settleShips(state, toast);
  settleContingents(state, zone, justThawed, toast);
  settleWaves(state, state.map.ice.labels, justThawed, toast);
}

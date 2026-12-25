/**
 * Rôle : Devenir d'un navire à l'arrivée (cible revérifiée, renfort de tête de pont, accostage voisin) et retours visibles au port le plus proche.
 * Exports : rerouteShip, findNearbyCoast, resolveShipArrival, startShipReturn, completeShipReturn, toggleShipCourse.
 * Dépendances : constants.js, terrain.js, core/format.js, french.js, diplomacy-store.js, frontiers.js, amphibious.js, diplomacy.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { isIceSheet, isNavigableOcean, isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { theName } from '../core/french.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { landShip } from './amphibious.js';
import { isActivelyAtWar } from './diplomacy.js';
import { buildSharedFrontier } from './frontiers.js';

const RELAND_RADIUS = 36;
const MAX_RETARGETS = 2;
const MAX_RETURN_ATTEMPTS = 3;

function logPlayer(ship, toast, msg) {
  if (ship.isPlayer && toast) toast(msg, { logOnly: true });
}

function addTroops(ent, troops) {
  ent.troops = Math.min(ent.maxTroops, ent.troops + troops);
}

function shipOceanComp(state, ship) {
  return state.naval.getOceanComponentAt(Math.floor(ship.x), Math.floor(ship.y));
}

// Remplace la route du navire par une route partant de sa position exacte (pas de saut visuel).
export function rerouteShip(state, ship, seaX, seaY) {
  const path = state.naval.findSeaPath(Math.floor(ship.x), Math.floor(ship.y), seaX, seaY);
  if (!path || path.length < 1) return false;
  path[0] = { x: ship.x, y: ship.y };
  if (path.length === 1) path.push({ x: seaX + 0.5, y: seaY + 0.5 });
  ship.path = path;
  ship.segIdx = 0;
  const p1 = path[1];
  if (DMath.hypot(p1.x - ship.x, p1.y - ship.y) > 0.001) ship.heading = DMath.atan2(p1.y - ship.y, p1.x - ship.x);
  return true;
}

// Case côtière la plus proche appartenant à ownerId, bordant le bassin du navire.
export function findNearbyCoast(state, ownerId, cx, cy, comp) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  for (let r = 0; r <= RELAND_RADIUS; r++) {
    let best = null;
    let bestD2 = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= height) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const x = cx + dx;
        if (x < 0 || x >= width) continue;
        const idx = y * width + x;
        if (owner[idx] !== ownerId || !isPassableTerrain(terrain[idx])) continue;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX4[d];
          const ny = y + DY4[d];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          if (!isNavigableOcean(terrain[ny * width + nx])) continue;
          if (state.naval.getOceanComponentAt(nx, ny) !== comp) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; best = { landX: x, landY: y, seaX: nx, seaY: ny }; }
          break;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// Troupes débarquées sur une côte déjà à soi : elles poursuivent l'offensive contre la cible si elle touche la tête de pont.
function reinforceFromBeachhead(state, ship, attacker, toast) {
  const targetId = ship.targetOwnerId;
  const targetOk = targetId === 0 || (state.getEntity(targetId)?.alive && canAttackEntity(state, attacker.id, targetId).ok);
  if (targetOk) {
    let best = null;
    let bestD2 = 30 * 30;
    for (let i = 0; i < attacker.waves.length; i++) {
      const w = attacker.waves[i];
      if (w.targetOwnerId !== targetId) continue;
      const d2 = DMath.sq(w.frontX - ship.landX) + DMath.sq(w.frontY - ship.landY);
      if (d2 < bestD2) { bestD2 = d2; best = w; }
    }
    if (best) {
      best.remainingTroops += ship.troops;
      logPlayer(ship, toast, `Renforts débarqués sur la tête de pont${GAP}${formatTroops(ship.troops)}`);
      return;
    }
    const { landComponent, terrain, width } = state.map;
    const iceReach = targetId === 0 && isIceSheet(terrain[ship.landY * width + ship.landX]) ? 1 : 0;
    const onlyComp = targetId === 0 && landComponent ? landComponent[ship.landY * width + ship.landX] : 0;
    const frontier = buildSharedFrontier(state, attacker, targetId, ship.landX, ship.landY, onlyComp, iceReach);
    const near = frontier.count > 0 && DMath.hypot(frontier.midX - ship.landX, frontier.midY - ship.landY) < 30;
    if (near) {
      attacker.waves.push({
        id: state._nextWaveId++, targetOwnerId: targetId, onlyComp, iceReach,
        focusX: ship.landX, focusY: ship.landY, remainingTroops: ship.troops,
        heap: frontier.heap, queued: frontier.queued, frontWidth: frontier.count,
        frontX: frontier.midX, frontY: frontier.midY,
        inClash: false, clashOpponent: null, clashDef: 1.0, ticks: 0, captureAccum: 0,
      });
      logPlayer(ship, toast, `Renforts débarqués sur la tête de pont${GAP}${formatTroops(ship.troops)}`);
      return;
    }
  }
  addTroops(attacker, ship.troops);
  logPlayer(ship, toast, `Bateau débarqué sur vos terres${GAP}${formatTroops(ship.troops)}`);
}

function describeBlock(state, attacker, ownerId) {
  const ent = state.getEntity(ownerId);
  const name = ent ? theName(ent) : 'une autre nation';
  const check = canAttackEntity(state, attacker.id, ownerId);
  if (check.blockedBy === 'ally') return `Côte alliée (${name}) : le bateau fait demi-tour`;
  if (check.blockedBy === 'peace') return `Paix d’ouverture avec ${name} : le bateau fait demi-tour`;
  if (check.blockedBy === 'truce') return `Trêve avec ${name} : le bateau fait demi-tour`;
  return `Côte prise par ${name} : le bateau fait demi-tour`;
}

/**
 * Retourne true si le navire doit rester en mer (demi-tour ou nouvel accostage), false s'il a fini sa course.
 * `changed.value` passe à true si des tuiles ont changé de main.
 */
export function resolveShipArrival(state, ship, attacker, toast, changed) {
  const { width, terrain } = state.map;
  const landIdx = ship.landY * width + ship.landX;
  const curOwnerId = state.ownerGrid[landIdx];
  const targetId = ship.targetOwnerId;

  if (curOwnerId === attacker.id) {
    reinforceFromBeachhead(state, ship, attacker, toast);
    return false;
  }

  const attackOk = curOwnerId === 0 || canAttackEntity(state, attacker.id, curOwnerId).ok;
  const curEnt = curOwnerId !== 0 ? state.getEntity(curOwnerId) : null;
  const intended = curOwnerId === targetId || curOwnerId === 0;
  const alreadyAtWar = curEnt && curEnt.alive && isActivelyAtWar(attacker, curEnt);

  if (isPassableTerrain(terrain[landIdx]) && attackOk && (intended || alreadyAtWar)) {
    if (landShip(state, ship, attacker, toast)) changed.value = true;
    return false;
  }

  // La côte visée a changé de main : chercher un autre point d'accostage chez la cible, tout proche.
  const targetEnt = targetId !== 0 ? state.getEntity(targetId) : null;
  const targetValid = targetId === 0 || (targetEnt && targetEnt.alive && canAttackEntity(state, attacker.id, targetId).ok);
  if (targetValid && (ship.retargets || 0) < MAX_RETARGETS) {
    const comp = shipOceanComp(state, ship);
    const coast = comp ? findNearbyCoast(state, targetId, ship.landX, ship.landY, comp) : null;
    if (coast && rerouteShip(state, ship, coast.seaX, coast.seaY)) {
      ship.retargets = (ship.retargets || 0) + 1;
      ship.landX = coast.landX;
      ship.landY = coast.landY;
      const who = curEnt ? theName(curEnt) : 'un tiers';
      logPlayer(ship, toast, `Côte prise par ${who} : accostage déplacé`);
      return true;
    }
  }

  const reason = curOwnerId === 0 ? 'Côte inaccessible : le bateau fait demi-tour' : describeBlock(state, attacker, curOwnerId);
  return startShipReturn(state, ship, attacker, toast, reason);
}

/**
 * Fait rentrer le navire vers la côte de son pays la plus proche de sa position. Retourne true s'il reste en mer.
 * Sans côte joignable dans son bassin, les troupes rejoignent la réserve (repli rare).
 */
export function startShipReturn(state, ship, owner, toast, reason = null) {
  ship.returning = true;
  ship.returnAttempts = (ship.returnAttempts || 0) + 1;
  const comp = shipOceanComp(state, ship);
  const home = comp && ship.returnAttempts <= MAX_RETURN_ATTEMPTS
    ? state.naval.findDepartureCoast(owner, ship.x, ship.y, state.ownerGrid, comp)
    : null;
  if (reason) logPlayer(ship, toast, reason);

  if (home) {
    ship.landX = home.landX;
    ship.landY = home.landY;
    const nearHome = DMath.hypot(home.seaX + 0.5 - ship.x, home.seaY + 0.5 - ship.y) < 1.2;
    if (nearHome) {
      ship.path = [{ x: ship.x, y: ship.y }, { x: home.seaX + 0.5, y: home.seaY + 0.5 }];
      ship.segIdx = 0;
      return true;
    }
    if (rerouteShip(state, ship, home.seaX, home.seaY)) return true;
  }

  addTroops(owner, ship.troops);
  logPlayer(ship, toast, `Aucun port joignable : troupes rapatriées${GAP}${formatTroops(ship.troops)}`);
  return false;
}

/** Arrivée d'un navire en retour. Retourne true s'il doit repartir (port perdu entre-temps). */
export function completeShipReturn(state, ship, owner, toast) {
  const idx = ship.landY * state.map.width + ship.landX;
  if (state.ownerGrid[idx] !== owner.id && ship.returnAttempts < MAX_RETURN_ATTEMPTS) {
    return startShipReturn(state, ship, owner, toast, null);
  }
  addTroops(owner, ship.troops);
  logPlayer(ship, toast, `Bateau rentré au port${GAP}${formatTroops(ship.troops)}`);
  return false;
}

/**
 * Clic du joueur sur son navire : demi-tour, ou reprise de la route d'origine si le demi-tour venait
 * d'un clic précédent (rattrapage d'un clic malencontreux).
 * Retourne 'return', 'resume', 'icebound' (pris dans les glaces) ou null (retour imposé).
 */
export function toggleShipCourse(state, ship, toast) {
  const owner = state.getEntity(ship.ownerId);
  if (!owner || !owner.alive) return null;
  if (ship.icebound) return 'icebound';

  if (ship.returning) {
    const m = ship.mission;
    if (!ship.recalled || !m) return null;
    if (!rerouteShip(state, ship, m.seaX, m.seaY)) return null;
    ship.returning = false;
    ship.recalled = false;
    ship.landX = m.landX;
    ship.landY = m.landY;
    ship.returnAttempts = m.returnAttempts;
    return 'resume';
  }

  const last = ship.path[ship.path.length - 1];
  ship.mission = {
    landX: ship.landX, landY: ship.landY,
    seaX: Math.floor(last.x), seaY: Math.floor(last.y),
    returnAttempts: ship.returnAttempts || 0,
  };
  if (!startShipReturn(state, ship, owner, toast, null)) {
    const i = state.ships.indexOf(ship);
    if (i !== -1) state.ships.splice(i, 1);
    return 'return';
  }
  ship.recalled = true;
  return 'return';
}

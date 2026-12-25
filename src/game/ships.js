/**
 * Rôle : Inspection côtière, lancement des navires (vitesse selon charge) et transit maritime (aller et retour, vitesse selon les fonds, tempêtes et naufrages).
 * Exports : computeShipSpeed, countActiveShips, canLaunchShip, getShipAt, inspectNavalTarget, launchNavalInvasion, updateShips.
 * Dépendances : constants.js, seasons.js, terrain.js, core/format.js, french.js, diplomacy-store.js, naval-arrival.js, sea-hazards.js, det-math.js.
 */

import { MIN_NAVAL_TROOPS, SHIP_SPEED } from '../config/constants.js';
import { SEA_ICE } from '../config/seasons.js';
import { isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { ofName, TheName, theName } from '../core/french.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { completeShipReturn, resolveShipArrival } from './naval-arrival.js';
import { estimateRouteRisk, rollSeaPeril, seaSpeedAt, stormLossShare } from './sea-hazards.js';

export function computeShipSpeed(troops) {
  const t = Math.max(MIN_NAVAL_TROOPS, troops || MIN_NAVAL_TROOPS);
  const load = DMath.log10(t / MIN_NAVAL_TROOPS);
  return Math.max(6.2, SHIP_SPEED * (1.28 - load * 0.2));
}

export function countActiveShips(state, entityId) {
  let count = 0;
  for (let i = 0; i < state.ships.length; i++) {
    if (state.ships[i].ownerId === entityId) count++;
  }
  return count;
}

// Navire encore disponible (aucun quand les paramètres de partie interdisent les débarquements)
export function canLaunchShip(state, entityId) {
  return countActiveShips(state, entityId) < state.rules.shipsMax;
}

export function getShipAt(state, wx, wy, maxDist = 3.2) {
  if (!state.ships || state.ships.length === 0) return null;
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < state.ships.length; i++) {
    const s = state.ships[i];
    const d2 = DMath.sq(s.x - wx) + DMath.sq(s.y - wy);
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = s;
    }
  }
  return best;
}

export function inspectNavalTarget(state, rawX, rawY) {
  if (!state.map || !state.naval || state.state !== 'PLAYING' || !state.player || !state.player.alive || !state.player.isHuman) {
    return { ok: false, shortReason: 'Indisponible' };
  }
  const { width, height, terrain } = state.map;
  if (rawX < 0 || rawX >= width || rawY < 0 || rawY >= height) {
    return { ok: false, shortReason: 'Hors carte' };
  }

  let tx = rawX;
  let ty = rawY;
  if (!isPassableTerrain(terrain[ty * width + tx])) {
    let bestX = -1;
    let bestY = -1;
    let bestD2 = 25;
    for (let dy = -4; dy <= 4; dy++) {
      const ny = rawY + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -4; dx <= 4; dx++) {
        const nx = rawX + dx;
        if (nx < 0 || nx >= width) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2 && isPassableTerrain(terrain[ny * width + nx])) {
          bestD2 = d2;
          bestX = nx;
          bestY = ny;
        }
      }
    }
    if (bestX === -1) return { ok: false, shortReason: 'Haute mer' };
    tx = bestX;
    ty = bestY;
  }

  const targetOwnerId = state.ownerGrid[ty * width + tx];
  if (targetOwnerId === state.player.id) {
    return { ok: false, shortReason: 'Votre côte', targetOwnerId, targetX: tx, targetY: ty };
  }
  if (targetOwnerId !== 0) {
    const dipCheck = canAttackEntity(state, state.player.id, targetOwnerId);
    if (!dipCheck.ok) {
      return { ok: false, shortReason: dipCheck.shortReason, targetOwnerId, targetX: tx, targetY: ty };
    }
  }

  if (state.rules.shipsMax === 0) return { ok: false, shortReason: 'Interdit', targetOwnerId, targetX: tx, targetY: ty };
  if (!canLaunchShip(state, state.player.id)) {
    return { ok: false, shortReason: `Max ${state.rules.shipsMax}`, targetX: tx, targetY: ty };
  }

  const budget = Math.floor(state.player.troops * state.attackRatio);
  if (budget < MIN_NAVAL_TROOPS) {
    return { ok: false, shortReason: `${MIN_NAVAL_TROOPS} min`, targetX: tx, targetY: ty };
  }

  const attackerOceanComps = state.naval.getEntityOceanComponents(state.player, state.ownerGrid);
  if (attackerOceanComps.size === 0) {
    return { ok: false, shortReason: 'Accès mer', targetX: tx, targetY: ty };
  }

  const targetEnt = targetOwnerId !== 0 ? state.getEntity(targetOwnerId) : null;
  const landing = state.naval.findLandingCoast(
    tx, ty, targetOwnerId, state.ownerGrid, attackerOceanComps,
    state.player.labelX, state.player.labelY, targetEnt
  );
  if (!landing) return { ok: false, shortReason: 'Inaccessible', targetX: tx, targetY: ty };

  const departure = state.naval.findDepartureCoast(
    state.player, landing.seaX, landing.seaY, state.ownerGrid, landing.oceanComp
  );
  if (!departure) return { ok: false, shortReason: 'Inaccessible', targetX: tx, targetY: ty };

  const path = state.naval.findSeaPath(departure.seaX, departure.seaY, landing.seaX, landing.seaY, departure.cells);
  if (!path || path.length < 2) return { ok: false, shortReason: 'Inaccessible', targetX: tx, targetY: ty };

  return { ok: true, targetX: tx, targetY: ty, targetOwnerId, landX: landing.landX, landY: landing.landY, budget };
}

// maxRisk : part des troupes qu'on accepte de perdre en moyenne en mer (IA prudente) ; le joueur juge seul
export function launchNavalInvasion(state, attacker, targetOwnerId, targetX, targetY, ratio, toast, maxRisk = Infinity) {
  if (!state.naval || !attacker || !attacker.alive) return { ok: false };

  if (targetOwnerId !== 0) {
    const dipCheck = canAttackEntity(state, attacker.id, targetOwnerId);
    if (!dipCheck.ok) return { ok: false, reason: dipCheck.reason };
  }

  if (!canLaunchShip(state, attacker.id)) {
    const { shipsMax } = state.rules;
    const reason = shipsMax > 0 ? `Maximum ${shipsMax} navire${shipsMax > 1 ? 's' : ''} en mer` : 'Débarquements interdits dans cette partie';
    return { ok: false, reason: attacker.isPlayer ? reason : null };
  }

  const budget = Math.floor(attacker.troops * ratio);
  if (budget < MIN_NAVAL_TROOPS) {
    return { ok: false, reason: `Au moins ${MIN_NAVAL_TROOPS} troupes requises pour un débarquement` };
  }

  const attackerOceanComps = state.naval.getEntityOceanComponents(attacker, state.ownerGrid);
  if (attackerOceanComps.size === 0) {
    return { ok: false, reason: 'Accès maritime requis pour traverser la mer' };
  }

  const targetEnt = targetOwnerId !== 0 ? state.getEntity(targetOwnerId) : null;
  const landing = state.naval.findLandingCoast(
    targetX, targetY, targetOwnerId, state.ownerGrid, attackerOceanComps,
    attacker.labelX, attacker.labelY, targetEnt
  );
  if (!landing) {
    return {
      ok: false,
      reason: targetEnt ? `${TheName(targetEnt)} n’a aucun accès maritime` : 'Aucune côte accessible vers cette zone',
    };
  }

  const departure = state.naval.findDepartureCoast(
    attacker, landing.seaX, landing.seaY, state.ownerGrid, landing.oceanComp
  );
  if (!departure) return { ok: false, reason: 'Aucun accès maritime vers cette côte' };

  const path = state.naval.findSeaPath(departure.seaX, departure.seaY, landing.seaX, landing.seaY, departure.cells);
  if (!path || path.length < 2) return { ok: false, reason: 'Route maritime bloquée' };
  if (maxRisk < Infinity) {
    const risk = estimateRouteRisk(state, path);
    if (risk.wreck + risk.storm * 0.2 > maxRisk) return { ok: false, reason: null, risky: true };
  }

  if (path.length === 2 && DMath.hypot(path[1].x - path[0].x, path[1].y - path[0].y) < 0.01) {
    path[0] = {
      x: (departure.landX + departure.seaX + 1) * 0.5,
      y: (departure.landY + departure.seaY + 1) * 0.5,
    };
    path[1] = {
      x: (landing.landX + landing.seaX + 1) * 0.5,
      y: (landing.landY + landing.seaY + 1) * 0.5,
    };
  }

  attacker.troops -= budget;
  const p0 = path[0];
  const p1 = path[1];
  state.ships.push({
    id: state._nextShipId++,
    ownerId: attacker.id,
    isPlayer: attacker.isPlayer,
    palette: attacker.palette,
    targetOwnerId,
    troops: budget,
    path,
    segIdx: 0,
    x: p0.x,
    y: p0.y,
    heading: DMath.atan2(p1.y - p0.y, p1.x - p0.x),
    landX: landing.landX,
    landY: landing.landY,
    speed: computeShipSpeed(budget),
  });

  if (toast) {
    if (!attacker.isPlayer && targetOwnerId === state.player.id) {
      // Dans le brouillard, l'alerte attend que le navire soit en vue (player-alerts.js)
      if (state.vision && !state.vision.isLive(p0.x, p0.y)) state.ships[state.ships.length - 1].unseen = true;
      else toast(`Bateau ${ofName(attacker)} en approche`, { icon: 'ship', tone: 'danger', important: true });
    } else if (attacker.isPlayer) {
      toast(
        `Bateau envoyé vers ${targetEnt ? theName(targetEnt) : 'une côte libre'}${GAP}${formatTroops(budget)}`,
        { logOnly: true }
      );
    }
  }
  return { ok: true };
}

function shipDestination(state, ship) {
  if (ship.returning) return 'sur le chemin du retour';
  const target = ship.targetOwnerId ? state.getEntity(ship.targetOwnerId) : null;
  return target ? `vers ${theName(target)}` : 'vers une côte libre';
}

// Tempête : une part des troupes passe par-dessus bord ; naufrage : navire et équipage perdus. Renvoie true si le navire disparaît.
function applyShipPeril(state, ship, peril, toast) {
  const lost = peril === 'wreck' ? ship.troops : Math.max(1, Math.floor(ship.troops * stormLossShare(state)));
  ship.troops -= lost;
  const sunk = peril === 'wreck' || ship.troops < 1;
  if (!toast) return sunk;
  const where = shipDestination(state, ship);
  if (ship.isPlayer) {
    if (sunk) toast(`Votre navire ${where} a sombré au large${GAP}${formatTroops(lost)}\u00a0perdus`, { icon: 'ship', tone: 'danger', important: true });
    else toast(`Tempête : votre navire ${where} perd ${formatTroops(lost)} hommes`, { logOnly: true });
  } else if (state.player && ship.targetOwnerId === state.player.id && sunk && !ship.unseen) {
    toast(`Le navire ${ofName(state.getEntity(ship.ownerId))} a sombré au large`, { logOnly: true });
  }
  return sunk;
}

export function updateShips(state, stepDt, toast) {
  if (state.ships.length === 0) return false;
  const changed = { value: false };
  // Arrivées différées : un débarquement peut éliminer une nation ou déclarer une guerre,
  // ce qui réaffecte ou raccourcit state.ships pendant le parcours.
  let arrivals = null;

  for (let i = state.ships.length - 1; i >= 0; i--) {
    const ship = state.ships[i];
    const ownerEnt = state.getEntity(ship.ownerId);
    if (!ownerEnt || !ownerEnt.alive) {
      state.ships.splice(i, 1);
      continue;
    }

    if (ship.icebound) {
      ship.troops -= ship.troops * SEA_ICE.trappedAttrition * stepDt;
      continue;
    }

    const budget = ship.speed * seaSpeedAt(state.map, ship.x, ship.y) * stepDt;
    let moveLeft = budget;
    let arrived = false;
    while (moveLeft > 0) {
      const nextPt = ship.path[ship.segIdx + 1];
      if (!nextPt) { arrived = true; break; }
      const dx = nextPt.x - ship.x;
      const dy = nextPt.y - ship.y;
      const dist = DMath.hypot(dx, dy);
      if (dist > 0.001) ship.heading = DMath.atan2(dy, dx);

      if (dist <= moveLeft) {
        ship.x = nextPt.x;
        ship.y = nextPt.y;
        moveLeft -= dist;
        ship.segIdx++;
        if (ship.segIdx >= ship.path.length - 1) { arrived = true; break; }
      } else {
        ship.x += (dx / dist) * moveLeft;
        ship.y += (dy / dist) * moveLeft;
        moveLeft = 0;
      }
    }

    if (arrived) {
      state.ships.splice(i, 1);
      if (!arrivals) arrivals = [];
      arrivals.push(ship);
      continue;
    }

    // Péril en mer sur la distance parcourue ce pas-ci
    const peril = rollSeaPeril(state, ship.x, ship.y, budget - moveLeft);
    if (peril && applyShipPeril(state, ship, peril, toast)) state.ships.splice(i, 1);
  }

  if (arrivals) {
    for (let k = 0; k < arrivals.length; k++) {
      const ship = arrivals[k];
      const ownerEnt = state.getEntity(ship.ownerId);
      if (!ownerEnt || !ownerEnt.alive) continue;
      const stayAtSea = ship.returning
        ? completeShipReturn(state, ship, ownerEnt, toast)
        : resolveShipArrival(state, ship, ownerEnt, toast, changed);
      if (stayAtSea) state.ships.push(ship);
    }
  }
  return changed.value;
}

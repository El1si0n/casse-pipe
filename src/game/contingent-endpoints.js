/**
 * Rôle : Matrice d'hostilité territoriale, départ heuristique de repli (frontière/côte) et point d'arrivée des contingents, dans une poche encerclée s'ils la visent.
 * Exports : isWaterTile, classifyTileHostility, buildOwnerCostLUT, findContingentDeparture, findAimedPocket, findContingentDestination.
 * Dépendances : config/terrain.js, state/diplomacy-store.js, game/diplomacy.js, det-math.js.
 */

import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { areAllied, getAllyIds, getRelation } from '../state/diplomacy-store.js';
import { isActivelyAtWar } from './diplomacy.js';

export function isWaterTile(tid) {
  return tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER || tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE;
}

export function classifyTileHostility(state, sender, receiver, tileOwnerId) {
  if (!tileOwnerId) return { level: 'free', pathMult: 1.0, speedMult: 1.0, dpsRate: 0, flatDps: 0, relPenalty: false };
  if (tileOwnerId === sender.id || tileOwnerId === receiver.id) {
    return { level: 'friendly', pathMult: 0.82, speedMult: 1.12, dpsRate: 0, flatDps: 0, relPenalty: false };
  }
  const tileEnt = state.getEntity(tileOwnerId);
  if (!tileEnt || !tileEnt.alive) {
    return { level: 'free', pathMult: 1.0, speedMult: 1.0, dpsRate: 0, flatDps: 0, relPenalty: false };
  }

  const warWithEither = isActivelyAtWar(sender, tileEnt) || isActivelyAtWar(receiver, tileEnt);
  if (tileEnt.type === 'bot') {
    return warWithEither
      ? { level: 'enemy', pathMult: 11.0, speedMult: 0.55, dpsRate: 0.08, flatDps: 12, relPenalty: false }
      : { level: 'tribe', pathMult: 2.3, speedMult: 0.85, dpsRate: 0.014, flatDps: 4, relPenalty: false };
  }

  if (warWithEither) {
    return { level: 'enemy', pathMult: 18.0, speedMult: 0.48, dpsRate: 0.125, flatDps: 18, relPenalty: false };
  }

  const dip = state.diplomacy;
  if (areAllied(dip, tileEnt.id, sender.id) || areAllied(dip, tileEnt.id, receiver.id)) {
    return { level: 'ally', pathMult: 0.95, speedMult: 1.04, dpsRate: 0, flatDps: 0, relPenalty: false };
  }

  const alliesOfTile = getAllyIds(dip, tileEnt.id);
  for (let i = 0; i < alliesOfTile.length; i++) {
    const aEnt = state.getEntity(alliesOfTile[i]);
    if (aEnt && aEnt.alive && (isActivelyAtWar(sender, aEnt) || isActivelyAtWar(receiver, aEnt))) {
      return { level: 'enemy_ally', pathMult: 13.0, speedMult: 0.62, dpsRate: 0.075, flatDps: 12, relPenalty: false };
    }
  }

  const minRel = Math.min(getRelation(dip, sender.id, tileEnt.id), getRelation(dip, receiver.id, tileEnt.id));
  if (minRel <= -35) {
    return { level: 'hostile', pathMult: 9.0, speedMult: 0.72, dpsRate: 0.042, flatDps: 7, relPenalty: true };
  }
  if (minRel < -15) {
    return { level: 'wary', pathMult: 3.6, speedMult: 0.9, dpsRate: 0, flatDps: 0, relPenalty: true };
  }
  return { level: 'neutral', pathMult: 1.55, speedMult: 0.96, dpsRate: 0, flatDps: 0, relPenalty: false };
}

export function buildOwnerCostLUT(state, sender, receiver) {
  let maxId = Math.max(sender.id, receiver.id);
  for (let i = 0; i < state.entities.length; i++) {
    if (state.entities[i].id > maxId) maxId = state.entities[i].id;
  }
  const lut = new Float32Array(maxId + 1);
  lut[0] = 1.0;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    lut[ent.id] = classifyTileHostility(state, sender, receiver, ent.id).pathMult;
  }
  return lut;
}

function snapToEntityTile(state, entityId, rawX, rawY) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const cx = Math.max(0, Math.min(width - 1, Math.round(rawX)));
  const cy = Math.max(0, Math.min(height - 1, Math.round(rawY)));
  if (owner[cy * width + cx] === entityId && !isWaterTile(terrain[cy * width + cx])) return { x: cx, y: cy };

  let bestX = cx, bestY = cy, bestD2 = Infinity;
  for (let r = 1; r <= 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= height) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const x = cx + dx;
        if (x < 0 || x >= width) continue;
        const idx = y * width + x;
        if (owner[idx] === entityId && !isWaterTile(terrain[idx])) {
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; bestX = x; bestY = y; }
        }
      }
    }
    if (bestD2 < Infinity) return { x: bestX, y: bestY };
  }
  return { x: cx, y: cy };
}

/** Poche encerclée de receiver visée en aim (case { x, y }), même si le front a bougé un peu ; null s'il n'y en a pas ou plus. */
export function findAimedPocket(state, receiver, aim) {
  if (!aim || receiver.cutTiles === 0) return null;
  const tile = snapToEntityTile(state, receiver.id, aim.x, aim.y);
  const garrison = state.pockets.garrisonAt(receiver, tile.y * state.map.width + tile.x);
  return garrison === receiver ? null : garrison;
}

// Case de la poche la plus proche de (refX, refY)
function nearestPocketTile(state, receiver, pocket, refX, refY) {
  const { width } = state.map;
  const { grid } = state.pockets;
  let best = null;
  let bestD2 = Infinity;
  for (let y = receiver.minY; y <= receiver.maxY; y++) {
    for (let x = receiver.minX; x <= receiver.maxX; x++) {
      if (grid[y * width + x] !== pocket.id) continue;
      const d2 = DMath.sq(x - refX) + DMath.sq(y - refY);
      if (d2 < bestD2) { bestD2 = d2; best = { x, y }; }
    }
  }
  return best;
}

// aim : case visée par l'envoyeur, qui ne compte que si elle est dans une poche encerclée
export function findContingentDestination(state, receiver, refX, refY, aim = null) {
  const pocket = findAimedPocket(state, receiver, aim);
  if (pocket) return nearestPocketTile(state, receiver, pocket, refX, refY);

  let bestX = receiver.labelX || receiver.centerX;
  let bestY = receiver.labelY || receiver.centerY;
  let bestD2 = Infinity;

  for (const alert of receiver.incomingFrom.values()) {
    const d2 = DMath.sq(alert.x - refX) + DMath.sq(alert.y - refY);
    if (d2 < bestD2) { bestD2 = d2; bestX = alert.x; bestY = alert.y; }
  }
  for (let i = 0; i < receiver.waves.length; i++) {
    const w = receiver.waves[i];
    if (w.targetOwnerId === 0) continue;
    const d2 = DMath.sq(w.frontX - refX) + DMath.sq(w.frontY - refY);
    if (d2 < bestD2) { bestD2 = d2; bestX = w.frontX; bestY = w.frontY; }
  }
  if (bestD2 < Infinity) return snapToEntityTile(state, receiver.id, bestX, bestY);
  if (!state.map || !state.ownerGrid || receiver.tileCount <= 0) return { x: bestX, y: bestY };

  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const minX = Math.max(0, receiver.minX), maxX = Math.min(width - 1, receiver.maxX);
  const minY = Math.max(0, receiver.minY), maxY = Math.min(height - 1, receiver.maxY);
  const step = Math.max(1, Math.floor(Math.max(maxX - minX, maxY - minY) / 48));
  let enemyD2 = Infinity, ex = bestX, ey = bestY;
  let anyD2 = Infinity, ax = bestX, ay = bestY;

  for (let y = minY; y <= maxY; y += step) {
    const row = y * width;
    for (let x = minX; x <= maxX; x += step) {
      const idx = row + x;
      if (owner[idx] !== receiver.id) continue;
      const nb = [
        x > 0 ? owner[idx - 1] : 0, x < width - 1 ? owner[idx + 1] : 0,
        y > 0 ? owner[idx - width] : 0, y < height - 1 ? owner[idx + width] : 0,
      ];
      if (nb[0] === receiver.id && nb[1] === receiver.id && nb[2] === receiver.id && nb[3] === receiver.id) continue;
      const d2 = DMath.sq(x - refX) + DMath.sq(y - refY);
      if (d2 < anyD2) { anyD2 = d2; ax = x; ay = y; }
      if (nb.some((n) => n !== 0 && n !== receiver.id && !areAllied(state.diplomacy, receiver.id, n)) && d2 < enemyD2) {
        enemyD2 = d2; ex = x; ey = y;
      }
    }
  }
  return enemyD2 < Infinity ? { x: ex, y: ey } : anyD2 < Infinity ? { x: ax, y: ay } : { x: bestX, y: bestY };
}

export function findContingentDeparture(state, sender, receiver, destX, destY) {
  const fallback = { x: sender.labelX || sender.centerX, y: sender.labelY || sender.centerY };
  if (!state.map || !state.ownerGrid || sender.tileCount <= 0) return fallback;

  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;
  const lut = buildOwnerCostLUT(state, sender, receiver);
  const destComp = landComponent ? landComponent[Math.max(0, Math.min(height - 1, Math.round(destY))) * width + Math.max(0, Math.min(width - 1, Math.round(destX)))] : 0;
  const minX = Math.max(0, sender.minX), maxX = Math.min(width - 1, sender.maxX);
  const minY = Math.max(0, sender.minY), maxY = Math.min(height - 1, sender.maxY);
  const step = Math.max(1, Math.floor(Math.max(maxX - minX, maxY - minY) / 72));

  let sharedScore = Infinity, shX = -1, shY = -1, shNx = 0, shNy = 0;
  let borderScore = Infinity, bdX = -1, bdY = -1, bdNx = 0, bdNy = 0;

  for (let y = minY; y <= maxY; y += step) {
    const row = y * width;
    for (let x = minX; x <= maxX; x += step) {
      const idx = row + x;
      if (owner[idx] !== sender.id || isWaterTile(terrain[idx])) continue;
      const nIdx = [x > 0 ? idx - 1 : -1, x < width - 1 ? idx + 1 : -1, y > 0 ? idx - width : -1, y < height - 1 ? idx + width : -1];
      let isBorder = false, touchesAlly = false, touchesCoast = false;
      let minNbCost = Infinity, maxNbCost = 0, inDx = 0, inDy = 0;

      for (let d = 0; d < 4; d++) {
        const ni = nIdx[d];
        if (ni < 0) continue;
        const nOwner = owner[ni];
        if (nOwner === sender.id) continue;
        isBorder = true;
        inDx += d === 0 ? 1 : d === 1 ? -1 : 0;
        inDy += d === 2 ? 1 : d === 3 ? -1 : 0;
        if (nOwner === receiver.id) touchesAlly = true;
        if (terrain[ni] === TERRAIN.SHALLOW_WATER || terrain[ni] === TERRAIN.DEEP_OCEAN) {
          touchesCoast = true;
          if (minNbCost > 1.35) minNbCost = 1.35;
        } else {
          const c = lut[nOwner] || 1.0;
          if (c < minNbCost) minNbCost = c;
          if (c > maxNbCost) maxNbCost = c;
        }
      }
      if (!isBorder) continue;

      const dist = DMath.hypot(x - destX, y - destY);
      if (touchesAlly) {
        const score = dist + (maxNbCost >= 8 ? 10 : 0);
        if (score < sharedScore) { sharedScore = score; shX = x; shY = y; shNx = inDx; shNy = inDy; }
      } else {
        const sameLand = destComp > 0 && landComponent && landComponent[idx] === destComp;
        const coastBonus = !sameLand && touchesCoast ? -28 : sameLand && touchesCoast ? 6 : 0;
        const penalty = minNbCost >= 8 ? 95 : minNbCost >= 3 ? 32 : 0;
        const score = dist + penalty + coastBonus + (sameLand ? 0 : 18);
        if (score < borderScore) { borderScore = score; bdX = x; bdY = y; bdNx = inDx; bdNy = inDy; }
      }
    }
  }

  const useShared = shX !== -1;
  let bx = useShared ? shX : bdX !== -1 ? bdX : fallback.x;
  let by = useShared ? shY : bdX !== -1 ? bdY : fallback.y;
  let nx = useShared ? shNx : bdNx;
  let ny = useShared ? shNy : bdNy;
  if (nx === 0 && ny === 0) {
    nx = fallback.x - bx;
    ny = fallback.y - by;
  }
  const mag = DMath.hypot(nx, ny);
  if ((useShared || bdX !== -1) && mag > 0.001) {
    const ux = nx / mag, uy = ny / mag;
    const depth = useShared ? 5 : 4;
    const ox = bx, oy = by;
    for (let k = 1; k <= depth; k++) {
      const ix = Math.max(0, Math.min(width - 1, Math.round(ox + ux * k)));
      const iy = Math.max(0, Math.min(height - 1, Math.round(oy + uy * k)));
      if (owner[iy * width + ix] !== sender.id || isWaterTile(terrain[iy * width + ix])) break;
      bx = ix; by = iy;
    }
  }
  return { x: bx, y: by };
}

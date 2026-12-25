/**
 * Rôle : Pathfinding A* pondéré terre (biome et saison) + mer (vitesse selon les fonds) + diplomatie, lissage qui garde les détours utiles, et point de départ le plus proche par ce trajet.
 * Exports : findContingentPath, findContingentOrigin.
 * Dépendances : config/constants.js, config/terrain.js, core/min-heap.js, game/contingent-endpoints.js, game/sea-hazards.js, game/seasons.js, det-math.js.
 */

import { NAVAL_COST8, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { getTerrainMeta, TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { buildOwnerCostLUT, findContingentDeparture, isWaterTile } from './contingent-endpoints.js';
import { seaZoneAt } from './sea-hazards.js';
import { seasonalAttrition, seasonalMarchMult } from './seasons.js';

const CELL = 3;
const EMBARK_PENALTY = 8.0;
// Usure de saison (part perdue par seconde) ramenée à un coût de route, à la même échelle que routeCost
const WEAR_COST = 30;
// Terre assez facile pour aller tout droit sans chercher de détour, et perte admise quand une ligne droite remplace un détour
const EASY_COST = 1.65;
const STRAIGHT_TOLERANCE = 1.12;

function octile(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  return dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx;
}

// Coût A* par biome (table de config) et par saison : les colonnes contournent marais, déserts, glaciers et terres enneigées
// quand un détour existe ; en mer, le temps de traversée dépend des fonds (le large porte, le plateau ralentit)
function terrainPathCost(state, tid, idx) {
  const zone = seaZoneAt(state.map, idx);
  const { routeCost } = getTerrainMeta(tid);
  if (zone) return routeCost / zone.speed;
  return routeCost / seasonalMarchMult(state, idx) + WEAR_COST * seasonalAttrition(state, idx);
}

// Coût d'un pas de la cellule (cx, cy) vers sa voisine (nx, ny) : terrain, hostilité, coins diagonaux et embarquement
function routeStepCost(state, lut, cx, cy, nx, ny, d) {
  const owner = state.ownerGrid;
  const { width, height, terrain } = state.map;
  const cwx = Math.min(width - 1, cx * CELL + 1), cwy = Math.min(height - 1, cy * CELL + 1);
  const nwx = Math.min(width - 1, nx * CELL + 1), nwy = Math.min(height - 1, ny * CELL + 1);
  const curWater = isWaterTile(terrain[cwy * width + cwx]);
  const tIdx = nwy * width + nwx;
  const nTid = terrain[tIdx];
  const nWater = isWaterTile(nTid);
  let diagExtra = 0;
  if (d >= 4) {
    const iA = cwy * width + nwx;
    const iB = nwy * width + cwx;
    const cA = isWaterTile(terrain[iA]) ? 1 : lut[owner[iA]] || 1;
    const cB = isWaterTile(terrain[iB]) ? 1 : lut[owner[iB]] || 1;
    if (cA > 2.5 || cB > 2.5) diagExtra = Math.max(cA, cB) * 0.55;
  }
  const stepCost = NAVAL_COST8[d] * terrainPathCost(state, nTid, tIdx) * (nWater ? 1.0 : lut[owner[tIdx]] || 1.0) + diagExtra;
  return stepCost + (curWater !== nWater ? EMBARK_PENALTY : 0);
}

function ensureRouter(state, cSize) {
  const dip = state.diplomacy;
  if (!dip._router || dip._router.size !== cSize) {
    dip._router = {
      size: cSize, stamp: 1,
      gScore: new Float32Array(cSize), parent: new Int32Array(cSize),
      closed: new Uint32Array(cSize), opened: new Uint32Array(cSize),
      heap: new TypedMinHeap(cSize),
    };
  }
  const r = dip._router;
  r.stamp++;
  if (r.stamp >= 0xfffffff0) { r.closed.fill(0); r.opened.fill(0); r.stamp = 1; }
  return r;
}

// Ligne droite sans changer d'élément ni entrer en pays plus hostile ; à terre, son coût ne dépasse pas landBudget et aucune case tileMax
function segmentSafe(state, lut, p0, p1, landBudget, tileMax) {
  const owner = state.ownerGrid;
  const { width, height, terrain } = state.map;
  const dist = DMath.hypot(p1.x - p0.x, p1.y - p0.y);
  const steps = Math.max(2, Math.ceil(dist * 1.1));
  const i0 = Math.max(0, Math.min(height - 1, Math.round(p0.y))) * width + Math.max(0, Math.min(width - 1, Math.round(p0.x)));
  const i1 = Math.max(0, Math.min(height - 1, Math.round(p1.y))) * width + Math.max(0, Math.min(width - 1, Math.round(p1.x)));
  const w0 = isWaterTile(terrain[i0]);
  if (w0 !== isWaterTile(terrain[i1])) return false;
  const c0 = lut[owner[i0]] || 1;
  const c1 = lut[owner[i1]] || 1;
  if (!w0 && (c0 > 2.0 || c1 > 2.0)) return false;
  const maxCost = Math.min(2.2, Math.max(c0, c1) * 1.18 + 0.05);
  const stride = dist / steps;
  let landCost = 0;

  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = Math.max(0, Math.min(width - 1, Math.round(p0.x + (p1.x - p0.x) * t)));
    const y = Math.max(0, Math.min(height - 1, Math.round(p0.y + (p1.y - p0.y) * t)));
    const idx = y * width + x;
    const tid = terrain[idx];
    if (isWaterTile(tid) !== w0 || tid === TERRAIN.PEAK) return false;
    if (w0) continue;
    if ((lut[owner[idx]] || 1) > maxCost) return false;
    const cost = terrainPathCost(state, tid, idx);
    landCost += cost * stride;
    if (cost > tileMax || landCost > landBudget) return false;
  }
  return true;
}

export function findContingentPath(state, sender, receiver, startX, startY, goalX, goalY) {
  const { width, height } = state.map;
  const lut = buildOwnerCostLUT(state, sender, receiver);
  const pStart = { x: startX, y: startY };
  const pGoal = { x: goalX, y: goalY };
  if (segmentSafe(state, lut, pStart, pGoal, Infinity, EASY_COST)) return [pStart, pGoal];

  const cw = Math.ceil(width / CELL);
  const ch = Math.ceil(height / CELL);
  const r = ensureRouter(state, cw * ch);
  const { gScore, parent, closed, opened, heap, stamp } = r;

  const sCX = Math.max(0, Math.min(cw - 1, Math.floor(startX / CELL)));
  const sCY = Math.max(0, Math.min(ch - 1, Math.floor(startY / CELL)));
  const gCX = Math.max(0, Math.min(cw - 1, Math.floor(goalX / CELL)));
  const gCY = Math.max(0, Math.min(ch - 1, Math.floor(goalY / CELL)));
  const startCell = sCY * cw + sCX;
  const goalCell = gCY * cw + gCX;

  heap.clear();
  gScore[startCell] = 0;
  parent[startCell] = -1;
  opened[startCell] = stamp;
  heap.push(startCell, octile(sCX, sCY, gCX, gCY) * 0.82);

  let found = false, expansions = 0;
  const maxExp = Math.min(cw * ch, 26000);
  while (heap.size > 0 && expansions < maxExp) {
    const cur = heap.pop();
    if (closed[cur] === stamp) continue;
    closed[cur] = stamp;
    expansions++;
    if (cur === goalCell) { found = true; break; }

    const cx = cur % cw, cy = (cur / cw) | 0;
    const curG = gScore[cur];

    for (let d = 0; d < 8; d++) {
      const nx = cx + NAVAL_DX8[d], ny = cy + NAVAL_DY8[d];
      if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
      const nIdx = ny * cw + nx;
      if (closed[nIdx] === stamp) continue;
      const tentativeG = curG + routeStepCost(state, lut, cx, cy, nx, ny, d);

      if (opened[nIdx] !== stamp || tentativeG < gScore[nIdx]) {
        opened[nIdx] = stamp;
        gScore[nIdx] = tentativeG;
        parent[nIdx] = cur;
        heap.push(nIdx, tentativeG + octile(nx, ny, gCX, gCY) * 0.82);
      }
    }
  }

  if (!found) return [pStart, pGoal];

  const raw = [];
  for (let c = goalCell; c !== -1; c = parent[c]) {
    raw.push({ x: Math.min(width - 1, (c % cw) * CELL + 1), y: Math.min(height - 1, ((c / cw) | 0) * CELL + 1) });
  }
  raw.reverse();
  if (raw.length < 2) return [pStart, pGoal];
  raw[0] = pStart;
  raw[raw.length - 1] = pGoal;

  // Coût du terrain cumulé le long du tracé : une ligne droite ne remplace un détour que si elle ne coûte guère plus
  const spent = [0];
  for (let k = 1; k < raw.length; k++) {
    const idx = Math.round(raw[k].y) * width + Math.round(raw[k].x);
    spent.push(spent[k - 1] + DMath.hypot(raw[k].x - raw[k - 1].x, raw[k].y - raw[k - 1].y) * terrainPathCost(state, state.map.terrain[idx], idx));
  }

  const smooth = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let furthest = i + 1;
    const maxLook = Math.min(raw.length - 1, i + 26);
    for (let j = maxLook; j > i + 1; j--) {
      if (segmentSafe(state, lut, raw[i], raw[j], (spent[j] - spent[i]) * STRAIGHT_TOLERANCE + 1, Infinity)) { furthest = j; break; }
    }
    smooth.push(raw[furthest]);
    i = furthest;
  }
  return smooth;
}

/**
 * Point de départ du contingent : recherche à rebours depuis la destination jusqu'à la première case
 * terrestre de l'expéditeur, au coût réel du trajet (terre, mer, diplomatie). Un port de l'autre côté
 * d'une baie n'est plus choisi parce qu'il est proche à vol d'oiseau. Repli sur l'heuristique frontalière.
 */
export function findContingentOrigin(state, sender, receiver, destX, destY) {
  if (!state.map || !state.ownerGrid || sender.tileCount <= 0) {
    return findContingentDeparture(state, sender, receiver, destX, destY);
  }
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const lut = buildOwnerCostLUT(state, sender, receiver);
  const cw = Math.ceil(width / CELL);
  const ch = Math.ceil(height / CELL);
  const r = ensureRouter(state, cw * ch);
  const { gScore, parent, closed, opened, heap, stamp } = r;

  // Heuristique : distance à la boîte englobante de l'expéditeur, à l'échelle de findContingentPath
  const bx0 = Math.floor(Math.max(0, sender.minX) / CELL), bx1 = Math.floor(Math.min(width - 1, sender.maxX) / CELL);
  const by0 = Math.floor(Math.max(0, sender.minY) / CELL), by1 = Math.floor(Math.min(height - 1, sender.maxY) / CELL);
  const toBox = (x, y) => octile(x, y, Math.max(bx0, Math.min(bx1, x)), Math.max(by0, Math.min(by1, y))) * 0.82;

  const gCX = Math.max(0, Math.min(cw - 1, Math.floor(destX / CELL)));
  const gCY = Math.max(0, Math.min(ch - 1, Math.floor(destY / CELL)));
  const goalCell = gCY * cw + gCX;
  heap.clear();
  gScore[goalCell] = 0;
  parent[goalCell] = -1;
  opened[goalCell] = stamp;
  heap.push(goalCell, toBox(gCX, gCY));

  let found = -1, expansions = 0;
  const maxExp = Math.min(cw * ch, 26000);
  while (heap.size > 0 && expansions < maxExp) {
    const cur = heap.pop();
    if (closed[cur] === stamp) continue;
    closed[cur] = stamp;
    expansions++;
    const cx = cur % cw, cy = (cur / cw) | 0;
    const tIdx = Math.min(height - 1, cy * CELL + 1) * width + Math.min(width - 1, cx * CELL + 1);
    if (owner[tIdx] === sender.id && !isWaterTile(terrain[tIdx])) { found = cur; break; }

    const curG = gScore[cur];
    for (let d = 0; d < 8; d++) {
      const nx = cx + NAVAL_DX8[d], ny = cy + NAVAL_DY8[d];
      if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
      const nIdx = ny * cw + nx;
      if (closed[nIdx] === stamp) continue;
      // Trajet inversé : on paie le pas réel, de la voisine vers la cellule courante
      const tentativeG = curG + routeStepCost(state, lut, nx, ny, cx, cy, d);
      if (opened[nIdx] !== stamp || tentativeG < gScore[nIdx]) {
        opened[nIdx] = stamp;
        gScore[nIdx] = tentativeG;
        parent[nIdx] = cur;
        heap.push(nIdx, tentativeG + toBox(nx, ny));
      }
    }
  }
  if (found === -1) return findContingentDeparture(state, sender, receiver, destX, destY);

  // Recul de quelques cases à l'intérieur du pays, à l'opposé du trajet, pour un départ visible
  let x = Math.min(width - 1, (found % cw) * CELL + 1);
  let y = Math.min(height - 1, ((found / cw) | 0) * CELL + 1);
  const next = parent[found];
  if (next !== -1) {
    const dx = x - Math.min(width - 1, (next % cw) * CELL + 1);
    const dy = y - Math.min(height - 1, ((next / cw) | 0) * CELL + 1);
    const mag = DMath.hypot(dx, dy);
    const ox = x, oy = y;
    for (let k = 1; mag > 0 && k <= 4; k++) {
      const ix = Math.max(0, Math.min(width - 1, Math.round(ox + (dx / mag) * k)));
      const iy = Math.max(0, Math.min(height - 1, Math.round(oy + (dy / mag) * k)));
      if (owner[iy * width + ix] !== sender.id || isWaterTile(terrain[iy * width + ix])) break;
      x = ix; y = iy;
    }
  }
  return { x, y };
}

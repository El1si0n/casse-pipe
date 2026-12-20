/**
 * Rôle : Pathfinding A* pondéré terre + mer + diplomatie avec lissage sécurisé pour les contingents alliés.
 * Exports : findContingentPath.
 * Dépendances : config/constants.js, config/terrain.js, core/min-heap.js, game/contingent-endpoints.js.
 */

import { NAVAL_COST8, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { TERRAIN } from '../config/terrain.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { buildOwnerCostLUT, isWaterTile } from './contingent-endpoints.js';

const CELL = 3;
const EMBARK_PENALTY = 8.0;

function octile(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  return dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx;
}

function terrainPathCost(tid) {
  if (tid === TERRAIN.PEAK) return 24.0;
  if (tid === TERRAIN.MOUNTAIN) return 2.6;
  if (tid === TERRAIN.RIVER) return 1.6;
  if (tid === TERRAIN.HIGHLANDS) return 1.45;
  if (tid === TERRAIN.VALLEY) return 1.18;
  if (tid === TERRAIN.LAKE) return 4.5;
  if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER) return 1.35;
  return 1.0;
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

function segmentSafe(map, owner, lut, p0, p1) {
  const { width, height, terrain } = map;
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const steps = Math.max(2, Math.ceil(dist * 1.1));
  const i0 = Math.max(0, Math.min(height - 1, Math.round(p0.y))) * width + Math.max(0, Math.min(width - 1, Math.round(p0.x)));
  const i1 = Math.max(0, Math.min(height - 1, Math.round(p1.y))) * width + Math.max(0, Math.min(width - 1, Math.round(p1.x)));
  const w0 = isWaterTile(terrain[i0]);
  if (w0 !== isWaterTile(terrain[i1])) return false;
  const c0 = lut[owner[i0]] || 1;
  const c1 = lut[owner[i1]] || 1;
  if (!w0 && (c0 > 2.0 || c1 > 2.0)) return false;
  const maxCost = Math.min(2.2, Math.max(c0, c1) * 1.18 + 0.05);

  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = Math.max(0, Math.min(width - 1, Math.round(p0.x + (p1.x - p0.x) * t)));
    const y = Math.max(0, Math.min(height - 1, Math.round(p0.y + (p1.y - p0.y) * t)));
    const idx = y * width + x;
    const tid = terrain[idx];
    if (isWaterTile(tid) !== w0 || tid === TERRAIN.PEAK) return false;
    if (!w0 && (lut[owner[idx]] || 1) > maxCost) return false;
  }
  return true;
}

export function findContingentPath(state, sender, receiver, startX, startY, goalX, goalY) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const lut = buildOwnerCostLUT(state, sender, receiver);
  const pStart = { x: startX, y: startY };
  const pGoal = { x: goalX, y: goalY };
  if (segmentSafe(state.map, owner, lut, pStart, pGoal)) return [pStart, pGoal];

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
    const cwx = Math.min(width - 1, cx * CELL + 1), cwy = Math.min(height - 1, cy * CELL + 1);
    const curWater = isWaterTile(terrain[cwy * width + cwx]);
    const curG = gScore[cur];

    for (let d = 0; d < 8; d++) {
      const nx = cx + NAVAL_DX8[d], ny = cy + NAVAL_DY8[d];
      if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
      const nIdx = ny * cw + nx;
      if (closed[nIdx] === stamp) continue;

      const nwx = Math.min(width - 1, nx * CELL + 1), nwy = Math.min(height - 1, ny * CELL + 1);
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
      const stepCost = NAVAL_COST8[d] * terrainPathCost(nTid) * (nWater ? 1.0 : lut[owner[tIdx]] || 1.0) + diagExtra;
      const transCost = curWater !== nWater ? EMBARK_PENALTY : 0;
      const tentativeG = curG + stepCost + transCost;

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

  const smooth = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let furthest = i + 1;
    const maxLook = Math.min(raw.length - 1, i + 26);
    for (let j = maxLook; j > i + 1; j--) {
      if (segmentSafe(state.map, owner, lut, raw[i], raw[j])) { furthest = j; break; }
    }
    smooth.push(raw[furthest]);
    i = furthest;
  }
  return smooth;
}

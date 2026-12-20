/**
 * Rôle : Pathfinding océanique A* lissé (string-pulling) et façade unifiée NavalNavigator.
 * Exports : NavalNavigator.
 * Dépendances : src/config/constants.js, src/core/min-heap.js, src/game/naval-grid.js.
 */

import { NAVAL_COST8, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { NavalGrid } from './naval-grid.js';

function octile(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  return dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx;
}

export class NavalNavigator {
  constructor(mapData) {
    this.grid = new NavalGrid(mapData);
    const cSize = this.grid.cw * this.grid.ch;

    this._gScore = new Float32Array(cSize);
    this._parent = new Int32Array(cSize);
    this._closed = new Uint32Array(cSize);
    this._opened = new Uint32Array(cSize);
    this._stamp = 1;
    this._heap = new TypedMinHeap(cSize);
  }

  getOceanComponentAt(seaX, seaY) {
    return this.grid.getOceanComponentAt(seaX, seaY);
  }

  getEntityOceanComponents(ent, ownerGrid) {
    return this.grid.getEntityOceanComponents(ent, ownerGrid);
  }

  findDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp) {
    return this.grid.findDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp);
  }

  findLandingCoast(targetX, targetY, targetOwnerId, ownerGrid, allowedOceanComps, fromX, fromY, targetEntity = null) {
    return this.grid.findLandingCoast(
      targetX,
      targetY,
      targetOwnerId,
      ownerGrid,
      allowedOceanComps,
      fromX,
      fromY,
      targetEntity
    );
  }

  findSeaPath(startSeaX, startSeaY, endSeaX, endSeaY) {
    const g = this.grid;
    if (g.lineIsOcean(startSeaX, startSeaY, endSeaX, endSeaY)) {
      return [
        { x: startSeaX + 0.5, y: startSeaY + 0.5 },
        { x: endSeaX + 0.5, y: endSeaY + 0.5 },
      ];
    }

    const startCell = g.nearestNavCell(startSeaX, startSeaY);
    const goalCell = g.nearestNavCell(endSeaX, endSeaY);
    if (startCell === -1 || goalCell === -1) return null;
    if (g.oceanComp[startCell] !== g.oceanComp[goalCell]) return null;

    const { cw, ch, nav, coastPenalty, anchorX, anchorY } = g;
    const gScore = this._gScore;
    const parent = this._parent;
    const closed = this._closed;
    const opened = this._opened;
    const heap = this._heap;

    this._stamp++;
    if (this._stamp >= 0xfffffff0) {
      closed.fill(0);
      opened.fill(0);
      this._stamp = 1;
    }
    const stamp = this._stamp;

    const goalCX = goalCell % cw;
    const goalCY = (goalCell / cw) | 0;

    heap.clear();
    gScore[startCell] = 0;
    parent[startCell] = -1;
    opened[startCell] = stamp;
    heap.push(startCell, octile(startCell % cw, (startCell / cw) | 0, goalCX, goalCY));

    let found = false;
    let expansions = 0;
    const maxExpansions = cw * ch;

    while (heap.size > 0 && expansions < maxExpansions) {
      const cur = heap.pop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      expansions++;

      if (cur === goalCell) {
        found = true;
        break;
      }

      const cx = cur % cw;
      const cy = (cur / cw) | 0;
      const ax = anchorX[cur];
      const ay = anchorY[cur];
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = cx + NAVAL_DX8[d];
        const ny = cy + NAVAL_DY8[d];
        if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
        const nIdx = ny * cw + nx;
        if (!nav[nIdx] || closed[nIdx] === stamp) continue;

        // Interdit de couper les coins terrestres sur les diagonales
        if (d >= 4 && (!nav[cy * cw + nx] || !nav[ny * cw + cx])) continue;
        if (!g.lineIsOcean(ax, ay, anchorX[nIdx], anchorY[nIdx])) continue;

        const tentativeG = curG + NAVAL_COST8[d] + coastPenalty[nIdx];
        if (opened[nIdx] !== stamp || tentativeG < gScore[nIdx]) {
          opened[nIdx] = stamp;
          gScore[nIdx] = tentativeG;
          parent[nIdx] = cur;
          heap.push(nIdx, tentativeG + octile(nx, ny, goalCX, goalCY));
        }
      }
    }

    if (!found) return null;

    const raw = [];
    let c = goalCell;
    while (c !== -1) {
      raw.push({ x: anchorX[c], y: anchorY[c] });
      c = parent[c];
    }
    raw.reverse();

    const full = [{ x: startSeaX, y: startSeaY }];
    for (let i = 0; i < raw.length; i++) {
      const last = full[full.length - 1];
      if (raw[i].x !== last.x || raw[i].y !== last.y) full.push(raw[i]);
    }
    const lastPt = full[full.length - 1];
    if (lastPt.x !== endSeaX || lastPt.y !== endSeaY) {
      full.push({ x: endSeaX, y: endSeaY });
    }

    const smooth = [full[0]];
    let i = 0;
    while (i < full.length - 1) {
      let furthest = i + 1;
      const maxLook = Math.min(full.length - 1, i + 45);
      for (let j = maxLook; j > i + 1; j--) {
        if (g.lineIsOcean(full[i].x, full[i].y, full[j].x, full[j].y)) {
          furthest = j;
          break;
        }
      }
      smooth.push(full[furthest]);
      i = furthest;
    }

    return smooth.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  }
}

/**
 * Rôle : Pathfinding océanique A* lissé (string-pulling, coût selon les fonds), port de départ le plus proche par la mer et façade NavalNavigator.
 * Exports : NavalNavigator.
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/core/min-heap.js, src/game/naval-coasts.js, src/game/naval-grid.js.
 */

import { NAVAL_COST8, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { SEA_ZONES } from '../config/ocean.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { collectDepartureCoasts } from './naval-coasts.js';
import { NavalGrid } from './naval-grid.js';

// Coût minimal d'une cellule (mer la plus rapide) : garde l'heuristique admissible
const MIN_SEA_COST = 1 / Math.max(...Object.values(SEA_ZONES).map((z) => z.speed));

function octile(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  return (dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx) * MIN_SEA_COST;
}

// Coût du pas de la cellule cur (cx, cy) vers sa voisine d ; -1 si le passage est bloqué par la terre
function seaStepCost(g, cur, cx, cy, d) {
  const nx = cx + NAVAL_DX8[d];
  const ny = cy + NAVAL_DY8[d];
  if (nx < 0 || nx >= g.cw || ny < 0 || ny >= g.ch) return -1;
  const nIdx = ny * g.cw + nx;
  if (!g.nav[nIdx]) return -1;
  // Interdit de couper les coins terrestres sur les diagonales
  if (d >= 4 && (!g.nav[cy * g.cw + nx] || !g.nav[ny * g.cw + cx])) return -1;
  if (!g.lineIsOcean(g.anchorX[cur], g.anchorY[cur], g.anchorX[nIdx], g.anchorY[nIdx])) return -1;
  return NAVAL_COST8[d] * (g.seaCost[cur] + g.seaCost[nIdx]) * 0.5 + g.coastPenalty[nIdx];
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

  /** Met à jour la grille après un gel ou un dégel limité à un rectangle de tuiles. */
  refreshArea(minX, minY, maxX, maxY) {
    this.grid.refreshArea(minX, minY, maxX, maxY);
  }

  getOceanComponentAt(seaX, seaY) {
    return this.grid.getOceanComponentAt(seaX, seaY);
  }

  getEntityOceanComponents(ent, ownerGrid) {
    return this.grid.getEntityOceanComponents(ent, ownerGrid);
  }

  /**
   * Côte d'embarquement de l'attaquant la plus proche par la mer du point visé (targetX, targetY, en mer
   * de préférence) : un port de l'autre côté d'une péninsule n'est plus choisi parce qu'il est proche à vol d'oiseau.
   */
  findDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp) {
    const coasts = collectDepartureCoasts(this.grid, attacker, targetX, targetY, ownerGrid, requiredOceanComp);
    if (coasts.size === 0) return null;
    let closest = null;
    for (const c of coasts.values()) if (!closest || c.d2 < closest.d2) closest = c;
    // Ligne de mer directe depuis la côte la plus proche : trajet déjà optimal
    const tx = Math.floor(targetX);
    const ty = Math.floor(targetY);
    if (this.grid.lineIsOcean(closest.seaX, closest.seaY, tx, ty)) return closest;

    const seed = this.grid.nearestNavCell(tx, ty);
    const cell = seed === -1 ? -1 : this._nearestCoastBySea(seed, coasts);
    return cell !== -1 ? coasts.get(cell) : closest;
  }

  // Dijkstra depuis seed sur la grille navale : première cellule portant une côte candidate atteinte
  _nearestCoastBySea(seed, coasts) {
    const g = this.grid;
    const gScore = this._gScore;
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

    heap.clear();
    gScore[seed] = 0;
    opened[seed] = stamp;
    heap.push(seed, 0);
    while (heap.size > 0) {
      const cur = heap.pop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      if (coasts.has(cur)) return cur;

      const cx = cur % g.cw;
      const cy = (cur / g.cw) | 0;
      const curG = gScore[cur];
      for (let d = 0; d < 8; d++) {
        const cost = seaStepCost(g, cur, cx, cy, d);
        if (cost < 0) continue;
        const nIdx = (cy + NAVAL_DY8[d]) * g.cw + cx + NAVAL_DX8[d];
        if (closed[nIdx] === stamp) continue;
        const tentativeG = curG + cost;
        if (opened[nIdx] !== stamp || tentativeG < gScore[nIdx]) {
          opened[nIdx] = stamp;
          gScore[nIdx] = tentativeG;
          heap.push(nIdx, tentativeG);
        }
      }
    }
    return -1;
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

    const { cw, ch, anchorX, anchorY } = g;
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
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = cx + NAVAL_DX8[d];
        const ny = cy + NAVAL_DY8[d];
        const nIdx = ny * cw + nx;
        if (nx < 0 || nx >= cw || ny < 0 || ny >= ch || closed[nIdx] === stamp) continue;
        const cost = seaStepCost(g, cur, cx, cy, d);
        if (cost < 0) continue;

        const tentativeG = curG + cost;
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

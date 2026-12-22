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

// Temps de traversée minimal pour franchir dx et dy cellules
function octile(dx, dy) {
  return (dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx) * MIN_SEA_COST;
}

// Coût du pas de la cellule cur (cx, cy) vers sa voisine d ; -1 si le passage est bloqué par la terre
function seaStepCost(g, cur, cx, cy, d) {
  if ((g.links[cur] & (1 << d)) === 0) return -1;
  const nIdx = (cy + NAVAL_DY8[d]) * g.cw + cx + NAVAL_DX8[d];
  return NAVAL_COST8[d] * (g.seaCost[cur] + g.seaCost[nIdx]) * 0.5 + g.coastPenalty[nIdx];
}

export class NavalNavigator {
  // deferred : grille laissée vide, à remplir par appels successifs à prepare()
  constructor(mapData, deferred = false) {
    this.grid = new NavalGrid(mapData);
    const cSize = this.grid.cw * this.grid.ch;

    this._gScore = new Float32Array(cSize);
    this._parent = new Int32Array(cSize);
    this._closed = new Uint32Array(cSize);
    this._opened = new Uint32Array(cSize);
    this._goal = new Uint32Array(cSize);
    this._stamp = 1;
    this._heap = new TypedMinHeap(cSize);
    // Décalage d'index vers chacune des huit cellules voisines
    this._steps = NAVAL_DX8.map((dx, d) => NAVAL_DY8[d] * this.grid.cw + dx);

    // Dernières réponses par entité, valables tant que ni ses terres ni la mer n'ont changé (voir _memoOf)
    this._memo = new WeakMap();
    this._seaRev = 0;

    this._build = this.grid.buildSteps();
    while (!deferred && !this.prepare());
  }

  /** Avance la préparation de la grille d'une étape ; true quand le navigateur est utilisable. */
  prepare() {
    if (this._build && this._build.next().done) this._build = null;
    return this._build === null;
  }

  // L'IA pose souvent deux fois la même question dans une décision, ou la repose peu après : même réponse, sans recalcul
  _memoOf(ent) {
    let memo = this._memo.get(ent);
    if (!memo || memo.landRev !== ent.landRev || memo.seaRev !== this._seaRev) {
      memo = { landRev: ent.landRev, seaRev: this._seaRev, comps: null, coastKey: '', coast: null };
      this._memo.set(ent, memo);
    }
    return memo;
  }

  // Nouvelle marque de visite : évite d'effacer les tableaux de recherche à chaque appel
  _nextStamp() {
    this._stamp++;
    if (this._stamp >= 0xfffffff0) {
      this._closed.fill(0);
      this._opened.fill(0);
      this._goal.fill(0);
      this._stamp = 1;
    }
    return this._stamp;
  }

  /** Met à jour la grille après un gel ou un dégel limité à un rectangle de tuiles. */
  refreshArea(minX, minY, maxX, maxY) {
    this.grid.refreshArea(minX, minY, maxX, maxY);
    this._seaRev++;
  }

  getOceanComponentAt(seaX, seaY) {
    return this.grid.getOceanComponentAt(seaX, seaY);
  }

  getEntityOceanComponents(ent, ownerGrid) {
    const memo = this._memoOf(ent);
    if (!memo.comps) memo.comps = this.grid.getEntityOceanComponents(ent, ownerGrid);
    return memo.comps;
  }

  /**
   * Côte d'embarquement de l'attaquant la plus proche par la mer du point visé (targetX, targetY, en mer
   * de préférence) : un port de l'autre côté d'une péninsule n'est plus choisi parce qu'il est proche à vol d'oiseau.
   * La côte renvoyée porte dans cells la route trouvée, à passer à findSeaPath pour ne pas la chercher deux fois.
   */
  findDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp) {
    const memo = this._memoOf(attacker);
    const key = `${targetX}:${targetY}:${requiredOceanComp}`;
    if (memo.coastKey !== key) {
      memo.coast = this._searchDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp);
      memo.coastKey = key;
    }
    return memo.coast;
  }

  _searchDepartureCoast(attacker, targetX, targetY, ownerGrid, requiredOceanComp) {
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
    if (cell === -1) return closest;
    const port = coasts.get(cell);
    port.cells = this._traceCells(cell);
    return port;
  }

  // Cellules de la dernière recherche, de cell jusqu'à son point de départ
  _traceCells(cell) {
    const cells = [];
    for (let c = cell; c !== -1; c = this._parent[c]) cells.push(c);
    return cells;
  }

  // Recherche depuis seed, orientée vers le rectangle des côtes candidates : première de leurs cellules atteinte, donc la plus proche par la mer
  // Boucle la plus chaude de l'IA navale : même calcul que seaStepCost, déroulé sur place
  _nearestCoastBySea(seed, coasts) {
    const g = this.grid;
    const { cw, links, seaCost, coastPenalty } = g;
    const goal = this._goal;
    const steps = this._steps;
    const gScore = this._gScore;
    const parent = this._parent;
    const closed = this._closed;
    const opened = this._opened;
    const heap = this._heap;
    const stamp = this._nextStamp();

    let minX = cw;
    let maxX = 0;
    let minY = g.ch;
    let maxY = 0;
    for (const cell of coasts.keys()) {
      goal[cell] = stamp;
      const x = cell % cw;
      const y = (cell / cw) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    heap.clear();
    gScore[seed] = 0;
    parent[seed] = -1;
    opened[seed] = stamp;
    heap.push(seed, 0);
    while (heap.size > 0) {
      const cur = heap.pop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      if (goal[cur] === stamp) return cur;

      const cx = cur % cw;
      const cy = (cur / cw) | 0;
      const curG = gScore[cur];
      const curCost = seaCost[cur];
      const bits = links[cur];
      for (let d = 0; d < 8; d++) {
        if ((bits & (1 << d)) === 0) continue;
        const nIdx = cur + steps[d];
        if (closed[nIdx] === stamp) continue;
        const tentativeG = curG + (NAVAL_COST8[d] * (curCost + seaCost[nIdx]) * 0.5 + coastPenalty[nIdx]);
        if (opened[nIdx] !== stamp || tentativeG < gScore[nIdx]) {
          const nx = cx + NAVAL_DX8[d];
          const ny = cy + NAVAL_DY8[d];
          opened[nIdx] = stamp;
          gScore[nIdx] = tentativeG;
          parent[nIdx] = cur;
          const dx = nx < minX ? minX - nx : nx > maxX ? nx - maxX : 0;
          const dy = ny < minY ? minY - ny : ny > maxY ? ny - maxY : 0;
          heap.push(nIdx, tentativeG + octile(dx, dy));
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

  // knownCells : route déjà trouvée par findDepartureCoast entre ces deux mêmes points
  findSeaPath(startSeaX, startSeaY, endSeaX, endSeaY, knownCells = null) {
    const g = this.grid;
    if (g.lineIsOcean(startSeaX, startSeaY, endSeaX, endSeaY)) {
      return [
        { x: startSeaX + 0.5, y: startSeaY + 0.5 },
        { x: endSeaX + 0.5, y: endSeaY + 0.5 },
      ];
    }

    let cells = knownCells;
    if (!cells) {
      const startCell = g.nearestNavCell(startSeaX, startSeaY);
      const goalCell = g.nearestNavCell(endSeaX, endSeaY);
      if (startCell === -1 || goalCell === -1) return null;
      if (g.oceanComp[startCell] !== g.oceanComp[goalCell]) return null;
      cells = this._searchCells(startCell, goalCell);
      if (!cells) return null;
    }
    return this._smoothRoute(cells, startSeaX, startSeaY, endSeaX, endSeaY);
  }

  // A* entre deux cellules : liste des cellules traversées, ou null si la mer ne les relie pas
  _searchCells(startCell, goalCell) {
    const g = this.grid;
    const { cw, ch } = g;
    const gScore = this._gScore;
    const parent = this._parent;
    const closed = this._closed;
    const opened = this._opened;
    const heap = this._heap;

    const stamp = this._nextStamp();

    const goalCX = goalCell % cw;
    const goalCY = (goalCell / cw) | 0;

    heap.clear();
    gScore[startCell] = 0;
    parent[startCell] = -1;
    opened[startCell] = stamp;
    heap.push(startCell, octile(Math.abs(goalCX - (startCell % cw)), Math.abs(goalCY - ((startCell / cw) | 0))));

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
          heap.push(nIdx, tentativeG + octile(Math.abs(goalCX - nx), Math.abs(goalCY - ny)));
        }
      }
    }

    return found ? this._traceCells(goalCell).reverse() : null;
  }

  // Route tendue en lignes droites (string-pulling) à travers les ancrages des cellules, d'un point de mer à l'autre
  _smoothRoute(cells, startSeaX, startSeaY, endSeaX, endSeaY) {
    const g = this.grid;
    const full = [{ x: startSeaX, y: startSeaY }];
    for (let i = 0; i < cells.length; i++) {
      const last = full[full.length - 1];
      const x = g.anchorX[cells[i]];
      const y = g.anchorY[cells[i]];
      if (x !== last.x || y !== last.y) full.push({ x, y });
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

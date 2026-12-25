/**
 * Rôle : Grille océanique grossière 3×3 (coût selon les fonds, passages précalculés entre cellules voisines), bassins navigables et visibilité en ligne droite sur mer.
 * Exports : NavalGrid (à remplir par buildSteps).
 * Dépendances : src/config/constants.js, src/config/terrain.js, src/game/naval-coasts.js, src/game/sea-hazards.js.
 */

import { DX4, DY4, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { isNavigableOcean } from '../config/terrain.js';
import { findLandingCoast } from './naval-coasts.js';
import { seaZoneAt } from './sea-hazards.js';

export const CELL_STEP = 3;

// Rangées de cellules traitées à chaque étape de la préparation
const BUILD_ROWS = 8;

export class NavalGrid {
  constructor(mapData) {
    this.map = mapData;
    this.width = mapData.width;
    this.height = mapData.height;
    this.cw = Math.ceil(this.width / CELL_STEP);
    this.ch = Math.ceil(this.height / CELL_STEP);

    const cSize = this.cw * this.ch;
    this.nav = new Uint8Array(cSize);
    this.coastPenalty = new Float32Array(cSize);
    // Temps de traversée relatif d'une cellule (inverse de la vitesse selon les fonds) : le large est plus rapide
    this.seaCost = new Float32Array(cSize).fill(1);
    this.anchorX = new Uint16Array(cSize);
    this.anchorY = new Uint16Array(cSize);
    this.oceanComp = new Uint16Array(cSize);
    // Passages ouverts vers les huit voisines (un bit par direction NAVAL_*) : évite de retracer la ligne à chaque recherche de route
    this.links = new Uint8Array(cSize);
    this._queue = new Int32Array(cSize);

    this._landVisit = new Uint32Array(this.width * this.height);
    this._landStamp = 1;

  }

  /** Remplit la grille par bandes de quelques millisecondes : la préparation peut s'étaler sur plusieurs images. */
  *buildSteps() {
    const { cw, ch } = this;
    for (let cy = 0; cy < ch; cy += BUILD_ROWS) {
      this._measureCells(0, cy, cw - 1, Math.min(ch, cy + BUILD_ROWS) - 1);
      yield;
    }
    for (let cy = 0; cy < ch; cy += BUILD_ROWS) {
      this._linkCells(0, cy, cw - 1, Math.min(ch, cy + BUILD_ROWS) - 1);
      yield;
    }
    this._floodBasins();
  }

  /** Recalcule la grille dans quelques rectangles de tuiles seulement (gel ou dégel de zones), puis les bassins une fois. */
  refreshAreas(areas) {
    for (const area of areas) this._refreshCells(area);
    this._floodBasins();
  }

  _refreshCells({ minX, minY, maxX, maxY }) {
    const cx0 = Math.max(0, Math.floor(minX / CELL_STEP));
    const cy0 = Math.max(0, Math.floor(minY / CELL_STEP));
    const cx1 = Math.min(this.cw - 1, Math.floor(maxX / CELL_STEP));
    const cy1 = Math.min(this.ch - 1, Math.floor(maxY / CELL_STEP));
    this._measureCells(cx0, cy0, cx1, cy1);
    this._linkCells(Math.max(0, cx0 - 1), Math.max(0, cy0 - 1), Math.min(this.cw - 1, cx1 + 1), Math.min(this.ch - 1, cy1 + 1));
  }

  // Navigabilité, ancrage et coût de chaque cellule d'un rectangle de cellules (bornes incluses)
  _measureCells(cx0, cy0, cx1, cy1) {
    const { width, height, terrain, coastDist } = this.map;
    const { cw, nav, coastPenalty, seaCost, anchorX, anchorY } = this;

    for (let cy = cy0; cy <= cy1; cy++) {
      const y0 = cy * CELL_STEP;
      const y1 = Math.min(height, y0 + CELL_STEP);
      for (let cx = cx0; cx <= cx1; cx++) {
        const x0 = cx * CELL_STEP;
        const x1 = Math.min(width, x0 + CELL_STEP);

        let bestCd = -1;
        let bx = x0;
        let by = y0;
        let oceanPixels = 0;
        let slowSum = 0;

        for (let y = y0; y < y1; y++) {
          const row = y * width;
          for (let x = x0; x < x1; x++) {
            const idx = row + x;
            if (isNavigableOcean(terrain[idx])) {
              oceanPixels++;
              const zone = seaZoneAt(this.map, idx);
              slowSum += zone ? 1 / zone.speed : 1;
              const cd = coastDist[idx];
              if (cd > bestCd) {
                bestCd = cd;
                bx = x;
                by = y;
              }
            }
          }
        }

        const cIdx = cy * cw + cx;
        if (oceanPixels > 0) {
          nav[cIdx] = 1;
          anchorX[cIdx] = bx;
          anchorY[cIdx] = by;
          coastPenalty[cIdx] = bestCd <= 1 ? 0.55 : bestCd === 2 ? 0.2 : 0;
          seaCost[cIdx] = slowSum / oceanPixels;
        } else {
          nav[cIdx] = 0;
          anchorX[cIdx] = 0;
          anchorY[cIdx] = 0;
          coastPenalty[cIdx] = 0;
          seaCost[cIdx] = 1;
        }
      }
    }
  }

  // Passages ouverts en ligne droite vers les huit cellules voisines, sans couper les coins terrestres sur les diagonales
  _linkCells(cx0, cy0, cx1, cy1) {
    const { cw, ch, nav, anchorX, anchorY, links } = this;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const cur = cy * cw + cx;
        let bits = 0;
        for (let d = 0; nav[cur] && d < 8; d++) {
          const nx = cx + NAVAL_DX8[d];
          const ny = cy + NAVAL_DY8[d];
          if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
          const nIdx = ny * cw + nx;
          if (d >= 4 && (!nav[cy * cw + nx] || !nav[ny * cw + cx])) continue;
          if (nav[nIdx] && this.lineIsOcean(anchorX[cur], anchorY[cur], anchorX[nIdx], anchorY[nIdx])) bits |= 1 << d;
        }
        links[cur] = bits;
      }
    }
  }

  // Bassins navigables : cellules reliées de proche en proche par leurs quatre côtés (premières directions de links)
  _floodBasins() {
    const { cw, ch, nav, oceanComp, links } = this;
    const queue = this._queue;
    oceanComp.fill(0);
    let compId = 0;

    for (let i = 0; i < cw * ch; i++) {
      if (!nav[i] || oceanComp[i] !== 0) continue;
      compId++;
      let head = 0;
      let tail = 0;
      oceanComp[i] = compId;
      queue[tail++] = i;

      while (head < tail) {
        const cur = queue[head++];
        const bits = links[cur];
        for (let d = 0; bits !== 0 && d < 4; d++) {
          if ((bits & (1 << d)) === 0) continue;
          const nIdx = cur + NAVAL_DY8[d] * cw + NAVAL_DX8[d];
          if (oceanComp[nIdx] !== 0) continue;
          oceanComp[nIdx] = compId;
          queue[tail++] = nIdx;
        }
      }
    }
  }

  getOceanComponentAt(seaX, seaY) {
    const cx = Math.max(0, Math.min(this.cw - 1, (seaX / CELL_STEP) | 0));
    const cy = Math.max(0, Math.min(this.ch - 1, (seaY / CELL_STEP) | 0));
    const cIdx = cy * this.cw + cx;
    if (this.oceanComp[cIdx] !== 0) return this.oceanComp[cIdx];

    for (let d = 0; d < 8; d++) {
      const nx = cx + NAVAL_DX8[d];
      const ny = cy + NAVAL_DY8[d];
      if (nx < 0 || nx >= this.cw || ny < 0 || ny >= this.ch) continue;
      const comp = this.oceanComp[ny * this.cw + nx];
      if (comp !== 0) return comp;
    }
    return 0;
  }

  lineIsOcean(x0, y0, x1, y1) {
    const { width, height, terrain } = this.map;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    if (steps === 0) {
      if (x0 < 0 || x0 >= width || y0 < 0 || y0 >= height) return false;
      return isNavigableOcean(terrain[(y0 | 0) * width + (x0 | 0)]);
    }

    const inv = 1 / steps;
    for (let s = 0; s <= steps; s++) {
      const px = Math.round(x0 + dx * s * inv);
      const py = Math.round(y0 + dy * s * inv);
      if (px < 0 || px >= width || py < 0 || py >= height) return false;
      if (!isNavigableOcean(terrain[py * width + px])) return false;
    }
    return true;
  }

  nearestNavCell(seaX, seaY) {
    const cx = Math.max(0, Math.min(this.cw - 1, (seaX / CELL_STEP) | 0));
    const cy = Math.max(0, Math.min(this.ch - 1, (seaY / CELL_STEP) | 0));
    const cIdx = cy * this.cw + cx;
    if (this.nav[cIdx]) return cIdx;

    for (let d = 0; d < 8; d++) {
      const nx = cx + NAVAL_DX8[d];
      const ny = cy + NAVAL_DY8[d];
      if (nx < 0 || nx >= this.cw || ny < 0 || ny >= this.ch) continue;
      const nIdx = ny * this.cw + nx;
      if (this.nav[nIdx]) return nIdx;
    }
    return -1;
  }

  getEntityOceanComponents(ent, ownerGrid) {
    const { width, height, terrain } = this.map;
    const comps = new Set();
    const minY = Math.max(0, ent.minY);
    const maxY = Math.min(height - 1, ent.maxY);
    const minX = Math.max(0, ent.minX);
    const maxX = Math.min(width - 1, ent.maxX);

    for (let y = minY; y <= maxY; y++) {
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        if (ownerGrid[row + x] !== ent.id) continue;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX4[d];
          const ny = y + DY4[d];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          if (isNavigableOcean(terrain[ny * width + nx])) {
            const c = this.getOceanComponentAt(nx, ny);
            if (c !== 0) comps.add(c);
          }
        }
      }
    }
    return comps;
  }

  findLandingCoast(targetX, targetY, targetOwnerId, ownerGrid, allowedOceanComps, fromX, fromY, targetEntity = null) {
    return findLandingCoast(
      this, targetX, targetY, targetOwnerId, ownerGrid, allowedOceanComps, fromX, fromY, targetEntity
    );
  }
}

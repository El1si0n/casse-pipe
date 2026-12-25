/**
 * Rôle : Ce que le joueur de cet écran voit de la carte (brouillard de guerre) : cellules explorées et en vue, propriétaires et titres tels qu'il les connaît, places des noms. Affichage seulement : jamais lu par la simulation.
 * Exports : VisionStore, CELL_SHIFT.
 * Dépendances : src/core/noise.js.
 */

import { createNoise2D, hashSeed } from '../core/noise.js';

// Cellules de 4 px de côté
export const CELL_SHIFT = 2;

export class VisionStore {
  constructor(map) {
    this.width = map.width;
    this.height = map.height;
    this.cols = (map.width + 3) >> CELL_SHIFT;
    this.rows = (map.height + 3) >> CELL_SHIFT;
    const cells = this.cols * this.rows;
    this.explored = new Uint8Array(cells);
    this.live = new Uint8Array(cells);
    this.nextLive = new Uint8Array(cells);
    this.reach = new Uint16Array(cells); // distance aux terres amies, en tiers de cellule
    // Propriétaire de chaque case tel que le joueur le connaît : à jour en vue, dernier souvenir ailleurs, 0 dans l'inconnu
    this.shown = new Uint16Array(map.width * map.height);
    this.anchors = new Map(); // faction → { x, y, tiles, isLive }, là où son nom peut s'écrire
    this.names = new Map(); // faction → { name, title } portés quand le joueur l'a vue pour la dernière fois
    this.revealed = false; // partie finie : plus de nuage
    this.version = 0; // change avec explored et live, pour le rendu
    this.wobble = this.drawWobble(map);
  }

  // Lisière irrégulière : entre -1 et 1 par cellule
  drawWobble(map) {
    const noise = createNoise2D(hashSeed(`${map.seed}:brume`));
    const wobble = new Float32Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        wobble[r * this.cols + c] = Math.max(-1, Math.min(1, noise(c * 0.09, r * 0.09) * 0.7 + noise(c * 0.27, r * 0.27) * 0.4));
      }
    }
    return wobble;
  }

  cellAt(x, y) {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(x) >> CELL_SHIFT));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor(y) >> CELL_SHIFT));
    return r * this.cols + c;
  }

  /** Le joueur sait-il ce qu'il y a là (terrain, dernier propriétaire vu) ? */
  isExplored(x, y) {
    return this.revealed || this.explored[this.cellAt(x, y)] === 1;
  }

  /** Voit-il ce qui s'y passe en ce moment ? */
  isLive(x, y) {
    return this.revealed || this.live[this.cellAt(x, y)] === 1;
  }
}

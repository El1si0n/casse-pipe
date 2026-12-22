/**
 * Rôle : Découpage de la carte en bandes de lignes entrelacées et transport des lignes entre la carte entière et ses bandes.
 * Exports : planBands, takeRows, joinRows.
 * Dépendances : half-fields.js.
 */

import { halfSize } from './half-fields.js';

// Hauteur d'une tranche (paire) : distribuées à tour de rôle, les tranches équilibrent terres du centre et mers des bords
const STRIP = 16;

/**
 * Lignes confiées à chacune des count bandes : rows (plein format), halfRows (demi-résolution, sans doublon entre bandes)
 * et halfNeeds (halfRows plus la ligne suivante de chaque tranche, lue par l'interpolation).
 */
export function planBands(width, height, count) {
  const { hh } = halfSize(width, height);
  const plans = [];
  for (let k = 0; k < count; k++) {
    const rows = [];
    for (let y = 0; y < height; y++) if (Math.floor(y / STRIP) % count === k) rows.push(y);
    const halfRows = [];
    const halfNeeds = [];
    for (let hy = 0; hy < hh; hy++) {
      const isOwned = Math.floor((hy * 2) / STRIP) % count === k;
      if (isOwned) halfRows.push(hy);
      if (isOwned || (hy > 0 && Math.floor(((hy - 1) * 2) / STRIP) % count === k)) halfNeeds.push(hy);
    }
    plans.push({ rows: Int32Array.from(rows), halfRows: Int32Array.from(halfRows), halfNeeds: Int32Array.from(halfNeeds) });
  }
  return plans;
}

// Appelle visit(première ligne de la carte, première ligne de la bande, longueur) pour chaque suite de lignes contiguës
function eachRun(rows, visit) {
  let from = 0;
  for (let r = 1; r <= rows.length; r++) {
    if (r < rows.length && rows[r] === rows[r - 1] + 1) continue;
    visit(rows[from], from, r - from);
    from = r;
  }
}

/** Lignes rows d'un tableau de la carte entière, à la suite ; le tableau lui-même si la bande couvre toute la carte. */
export function takeRows(full, width, rows) {
  if (rows.length * width === full.length) return full;
  const part = new full.constructor(rows.length * width);
  eachRun(rows, (y, r, n) => part.set(full.subarray(y * width, (y + n) * width), r * width));
  return part;
}

/** Inverse de takeRows : tableau de la carte entière recomposé depuis les lignes de chaque bande. */
export function joinRows(parts, rowSets, width) {
  if (parts.length === 1) return parts[0];
  const full = new parts[0].constructor(parts.reduce((sum, part) => sum + part.length, 0));
  parts.forEach((part, k) => {
    eachRun(rowSets[k], (y, r, n) => full.set(part.subarray(r * width, (r + n) * width), y * width));
  });
  return full;
}

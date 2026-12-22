/**
 * Rôle : Ensemble de cases de la carte sur un bit par case (huit fois plus léger qu'un tableau d'octets).
 * Exports : BitGrid.
 * Dépendances : aucune.
 */

export class BitGrid {
  constructor(size) {
    this.words = new Uint32Array((size + 31) >>> 5);
  }

  has(idx) {
    return (this.words[idx >>> 5] & (1 << (idx & 31))) !== 0;
  }

  add(idx) {
    this.words[idx >>> 5] |= 1 << (idx & 31);
  }

  delete(idx) {
    this.words[idx >>> 5] &= ~(1 << (idx & 31));
  }
}

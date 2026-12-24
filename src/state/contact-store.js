/**
 * Rôle : Conteneur des rencontres entre factions (brouillard de guerre) : qui connaît qui, dans les deux sens et pour toute la partie.
 * Exports : ContactStore.
 * Dépendances : aucune.
 */

// Connue par ce qu'en dit un allié, ou vue de ses yeux : seule la seconde se transmet, sinon tout le monde connaîtrait vite tout le monde
const HEARSAY = 1;
const FIRST_HAND = 2;

export class ContactStore {
  constructor() {
    this.size = 0;
    this.grid = new Uint8Array(0); // une case par paire d'identifiants : 0 inconnus, HEARSAY ou FIRST_HAND
    this.scanRow = 0; // prochaine rangée du relevé des terres (game/contacts.js)
  }

  /** Garantit la place des identifiants jusqu'à maxId. */
  reserve(maxId) {
    if (maxId < this.size) return;
    const size = maxId + 1;
    const grid = new Uint8Array(size * size);
    for (let a = 0; a < this.size; a++) {
      for (let b = 0; b < this.size; b++) grid[a * size + b] = this.grid[a * this.size + b];
    }
    this.size = size;
    this.grid = grid;
  }

  has(a, b) {
    return a < this.size && b < this.size && this.grid[a * this.size + b] !== 0;
  }

  note(a, b) {
    this.grid[a * this.size + b] = FIRST_HAND;
    this.grid[b * this.size + a] = FIRST_HAND;
  }

  tell(a, b) {
    if (this.grid[a * this.size + b] !== 0) return;
    this.grid[a * this.size + b] = HEARSAY;
    this.grid[b * this.size + a] = HEARSAY;
  }

  /** Deux alliés se parlent : chacun connaît désormais ceux que l'autre a rencontrés. */
  share(a, b) {
    const { size, grid } = this;
    for (let c = 1; c < size; c++) {
      if (c !== b && grid[a * size + c] === FIRST_HAND) this.tell(b, c);
      if (c !== a && grid[b * size + c] === FIRST_HAND) this.tell(a, c);
    }
  }
}

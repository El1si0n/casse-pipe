/**
 * Rôle : Traces de combat de la carte (conquêtes récentes et chocs), avec la liste des seules cases encore chaudes.
 * Exports : HeatField.
 * Dépendances : aucune.
 */

export class HeatField {
  constructor(size) {
    // Intensité des conquêtes récentes (0 à 255) et chocs entre factions (durée et niveau emballés par game/combat-clash.js)
    this.front = new Uint8Array(size);
    this.clash = new Uint8Array(size);
    // Cases à estomper : toute case non nulle y figure une seule fois, listed évitant les doublons
    this.cells = new Int32Array(size);
    this.count = 0;
    this.listed = new Uint8Array(size);
  }

  // Écrire une trace passe toujours par setFront et setClash ; seule une remise à zéro peut viser les tableaux directement
  setFront(idx, value) {
    this.front[idx] = value;
    this._list(idx);
  }

  setClash(idx, packed) {
    this.clash[idx] = packed;
    this._list(idx);
  }

  _list(idx) {
    if (this.listed[idx] !== 0) return;
    this.listed[idx] = 1;
    this.cells[this.count++] = idx;
  }

  clear() {
    this.front.fill(0);
    this.clash.fill(0);
    this.listed.fill(0);
    this.count = 0;
  }
}

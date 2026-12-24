/**
 * Rôle : Conteneur des poches encerclées : morceaux de pays coupés du reste, chacun avec sa garnison, son plafond et ses recrues.
 * Exports : PocketStore.
 * Dépendances : aucune.
 */

const MAX_ID = 0xffff;

export class PocketStore {
  constructor(size) {
    // Poche de chaque case (0 : aucune) et poches ouvertes : { id, ownerId, owner, troops, maxTroops, tileCount, weight, besiegers, announced }
    this.grid = new Uint16Array(size);
    this.byId = new Map();
    this.nextId = 1;
    // File de parcours des cases d'un pays (game/siege.js)
    this.queue = new Int32Array(size);
  }

  /** Troupes qui défendent la case idx de ent : la garnison de sa poche, sinon l'armée du pays. */
  garrisonAt(ent, idx) {
    if (ent.cutTiles === 0) return ent;
    const pocket = this.byId.get(this.grid[idx]);
    return pocket && pocket.owner === ent ? pocket : ent;
  }

  /**
   * Rend des troupes à leur base de départ : la poche pocket, ou le pays si elle est absente. Une poche tombée n'accueille plus
   * personne ; une poche ouverte garde tous ses hommes, même au-delà de son plafond, elle cesse seulement de recruter.
   */
  giveBack(ent, pocket, amount) {
    if (!pocket) ent.troops = Math.min(ent.maxTroops, ent.troops + amount);
    else if (this.byId.get(pocket.id) === pocket) pocket.troops += amount;
  }

  open(owner, troops, besiegers, announced) {
    while (this.byId.has(this.nextId)) this.nextId = (this.nextId % MAX_ID) + 1;
    const id = this.nextId;
    this.nextId = (id % MAX_ID) + 1;
    const pocket = { id, ownerId: owner.id, owner, troops, maxTroops: 0, tileCount: 0, weight: 0, besiegers, announced };
    this.byId.set(id, pocket);
    return pocket;
  }

  // weight : poids de la case dans le plafond de troupes (getTileCapWeight), le même à l'entrée et à la sortie
  addTile(pocket, idx, weight) {
    this.grid[idx] = pocket.id;
    pocket.tileCount++;
    pocket.weight += weight;
    pocket.owner.cutTiles++;
    pocket.owner.cutWeight += weight;
  }

  // Case perdue ou rendue au pays ; la garnison d'une poche sans case disparaît avec elle
  dropTile(idx, weight) {
    const pocket = this.byId.get(this.grid[idx]);
    this.grid[idx] = 0;
    if (!pocket) return;
    pocket.tileCount--;
    pocket.weight -= weight;
    pocket.owner.cutTiles--;
    pocket.owner.cutWeight = pocket.owner.cutTiles === 0 ? 0 : pocket.owner.cutWeight - weight;
    if (pocket.tileCount === 0) this.byId.delete(pocket.id);
  }

  clear() {
    this.grid.fill(0);
    this.byId.clear();
    this.nextId = 1;
  }
}

/**
 * Rôle : Empreinte de l'état d'une partie, comparée entre les machines d'une partie à plusieurs pour repérer un calcul qui s'écarte.
 * Exports : hashState.
 * Dépendances : aucune.
 */

const F64 = new Float64Array(1);
const U32 = new Uint32Array(F64.buffer);

/** Entier de 32 bits tiré des terres, des effectifs, des poches encerclées, des offensives et des unités en route ; rien de propre au joueur de cet écran. */
export function hashState(state) {
  let h = 0x811c9dc5;
  const mix = (v) => {
    h = Math.imul(h ^ v, 0x01000193);
  };
  const mixFloat = (v) => {
    F64[0] = v;
    mix(U32[0]);
    mix(U32[1]);
  };
  const { ownerGrid, entities, ships, diplomacy } = state;
  for (let i = 0; i < ownerGrid.length; i++) h = Math.imul(h ^ ownerGrid[i], 0x01000193);
  for (const ent of entities) {
    mixFloat(ent.troops);
    mix(ent.waves.length);
    mix(ent.isHuman ? 1 : 0);
  }
  for (const pocket of state.pockets.byId.values()) {
    mix(pocket.tileCount);
    mixFloat(pocket.troops);
  }
  for (const units of [ships, diplomacy.contingents, diplomacy.emissaries]) {
    mix(units.length);
    for (const u of units) {
      mixFloat(u.x);
      mixFloat(u.y);
    }
  }
  return h >>> 0;
}

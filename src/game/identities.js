/**
 * Rôle : Naissance d'un pays : milieu naturel autour de sa capitale, branche qui en découle, nom tiré une fois pour toutes, et caractère d'une tribu.
 * Exports : readMilieu, createChristening, christenHuman.
 * Dépendances : src/config/faction-names.js, milieus.js, terrain.js, src/core/french.js, noise.js, titles.js. Hasard propre, tiré de la graine de partie : il ne décale pas celui de la simulation.
 */

import { NATION_BRANCHES, TRIBE_BRANCHES } from '../config/faction-names.js';
import { MILIEU, NATION_HOMES, RARE_NATIONS, RARE_SHARE, TRIBE_HOMES } from '../config/milieus.js';
import { TERRAIN } from '../config/terrain.js';
import { bareName } from '../core/french.js';
import { createRng } from '../core/noise.js';
import { crown } from './titles.js';

const NAMES_SALT = 0x2f6e2b1;

/** Milieu d'une case, lu dans un disque autour d'elle : clé de NATION_HOMES et TRIBE_HOMES. */
export function readMilieu(map, cx, cy) {
  const { width, height, terrain, temperature } = map;
  const r = MILIEU.radius;
  const counts = new Uint32Array(32);
  let total = 0;
  let heat = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(height - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(width - 1, cx + r); x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
      const idx = y * width + x;
      counts[terrain[idx]]++;
      if (temperature) heat += temperature[idx];
      total++;
    }
  }
  const of = (...ids) => ids.reduce((sum, id) => sum + counts[id], 0);
  const sea = of(TERRAIN.DEEP_OCEAN, TERRAIN.SHALLOW_WATER, TERRAIN.SEA_ICE) / total;
  const river = of(TERRAIN.LAKE, TERRAIN.FLEUVE, TERRAIN.RIVER, TERRAIN.FROZEN_LAKE, TERRAIN.FROZEN_FLEUVE, TERRAIN.FROZEN_RIVER) / total;
  const land = Math.max(1, total * (1 - sea - river));
  const mountain = of(TERRAIN.MOUNTAIN, TERRAIN.PEAK) / land;

  if (of(TERRAIN.DESERT) / land >= MILIEU.desert) return 'desert';
  if (mountain >= MILIEU.mountain) return 'mountain';
  if (mountain + of(TERRAIN.HIGHLANDS) / land >= MILIEU.hills) return 'hills';
  if (of(TERRAIN.JUNGLE) / land >= MILIEU.jungle) return sea >= MILIEU.sea ? 'tropicCoast' : 'jungle';
  if (of(TERRAIN.TAIGA, TERRAIN.TUNDRA, TERRAIN.GLACIER) / land >= MILIEU.north) return 'north';
  if (of(TERRAIN.STEPPE) / land >= MILIEU.steppe) return heat / total >= MILIEU.savannaHeat ? 'savanna' : 'steppe';
  if (of(TERRAIN.MARSH) / land >= MILIEU.marsh) return 'marsh';
  if (sea >= MILIEU.sea) return 'coast';
  if (river >= MILIEU.river) return 'river';
  return of(TERRAIN.FOREST) / land >= MILIEU.forest ? 'forest' : 'plain';
}

const nameKey = (name) => bareName(name).toLowerCase();
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Baptême des nations et des tribus d'une partie : christen(ent, x, y), jamais deux fois le même nom, jamais celui d'un joueur. */
export function createChristening(state) {
  const rng = createRng((state.matchSeed ^ NAMES_SALT) >>> 0);
  const taken = new Set(state.humans.map((h) => nameKey(h.baseName)));
  const freeNames = (branch) => branch.names.filter((name) => !taken.has(nameKey(name)));

  return (ent, x, y) => {
    const isTribe = ent.type === 'bot';
    const branches = isTribe ? TRIBE_BRANCHES : NATION_BRANCHES;
    const homes = (isTribe ? TRIBE_HOMES : NATION_HOMES)[readMilieu(state.map, x, y)];
    let key = !isTribe && rng() < RARE_SHARE ? pick(rng, RARE_NATIONS) : pick(rng, homes);
    let names = freeNames(branches[key]);
    // Branche épuisée : une autre du même milieu, puis n'importe laquelle, enfin un nom déjà porté
    for (const other of [...homes, ...Object.keys(branches)]) {
      if (names.length > 0) break;
      key = other;
      names = freeNames(branches[other]);
    }
    ent.baseName = pick(rng, names.length > 0 ? names : branches[key].names);
    taken.add(nameKey(ent.baseName));
    ent.branch = key;
    if (isTribe) ent.tribeTemper = pick(rng, branches[key].tempers);
    crown(state, ent, branches[key].ladder);
  };
}

/** Pays d'un humain : il garde le nom du joueur, son lieu de naissance ne décide que de sa culture (titres, écriture du nom). */
export function christenHuman(state, human, x, y) {
  if (!state.table && !state.playerName) human.baseName = ''; // « Votre duché » plutôt que « Duché de VOUS »
  const rng = createRng((state.matchSeed ^ NAMES_SALT ^ Math.imul(human.id, 0x9e3779b1)) >>> 0);
  human.branch = pick(rng, NATION_HOMES[readMilieu(state.map, x, y)]);
  crown(state, human, NATION_BRANCHES[human.branch].ladder);
}

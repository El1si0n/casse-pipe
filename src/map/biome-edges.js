/**
 * Rôle : Lisières mêlées du Paysage : de part et d'autre d'une jonction, chaque biome laisse voir par endroits un peu de la texture de son voisin.
 * Exports : tintLand.
 * Dépendances : src/config/terrain.js, biome-tint.js, texture-noise.js.
 */

import { TERRAIN, TERRAIN_META } from '../config/terrain.js';
import { tintLandRelief } from './biome-tint.js';
import { hash01, patches } from './texture-noise.js';

// Langues : le voisin s'avance par touffes de quelques cases ; grains : cases isolées, plus pâles et collées à la lisière.
// reach, étendue du décalage en cases ; share, part de la couleur du voisin
const TONGUES = { reach: 8, share: 0.26, size: 5 };
const GRAINS = { reach: 4, share: 0.1 };

// Biomes qui se mêlent : les eaux gardent des rives franches, les pics leur arête
const MINGLES = new Uint8Array(32);
[
  TERRAIN.BEACH, TERRAIN.PLAINS, TERRAIN.FOREST, TERRAIN.HIGHLANDS, TERRAIN.MOUNTAIN, TERRAIN.MARSH,
  TERRAIN.STEPPE, TERRAIN.DESERT, TERRAIN.JUNGLE, TERRAIN.TAIGA, TERRAIN.TUNDRA, TERRAIN.GLACIER,
].forEach((t) => { MINGLES[t] = 1; });

const own = new Float32Array(3);
const other = new Float32Array(3);

function paint(out, tid, x, y, e, t, m) {
  const base = TERRAIN_META[tid].landscape;
  out[0] = base[0];
  out[1] = base[1];
  out[2] = base[2];
  tintLandRelief(out, tid, x, y, e, t, m);
}

// Mêle à out une part de la texture du voisin, dessinée à la même case
function borrow(out, near, share, x, y, e, t, m) {
  paint(other, near, x, y, e, t, m);
  for (let c = 0; c < 3; c++) out[c] += (other[c] - own[c]) * share;
}

// Biome lu un peu à côté de la case, 0 s'il n'y a rien à lui emprunter
function neighbourAt(terrain, width, height, x, y) {
  const nx = Math.round(x);
  const ny = Math.round(y);
  if (nx < 0 || ny < 0 || nx >= width || ny >= height) return 0;
  const tid = terrain[ny * width + nx];
  return MINGLES[tid] ? tid : 0;
}

/**
 * Couleur d'une case de terre, avant ombrage, écrite dans out ([r, g, b]). terrain : carte entière ;
 * e, t, m : altitude, température et rang d'humidité de la case, qui valent aussi pour la texture du voisin.
 */
export function tintLand(out, terrain, width, height, x, y, e, t, m) {
  const tid = terrain[y * width + x];
  paint(out, tid, x, y, e, t, m);
  if (!MINGLES[tid]) return;

  const tongue = neighbourAt(terrain, width, height,
    x + (patches(x, y, TONGUES.size, 21) - 0.5) * TONGUES.reach, y + (patches(x, y, TONGUES.size, 22) - 0.5) * TONGUES.reach);
  const grain = neighbourAt(terrain, width, height,
    x + (hash01(x + 911, y) - 0.5) * GRAINS.reach, y + (hash01(x, y + 733) - 0.5) * GRAINS.reach);
  const hasTongue = tongue && tongue !== tid;
  const hasGrain = grain && grain !== tid;
  if (!hasTongue && !hasGrain) return;

  own.set(out);
  if (hasTongue) borrow(out, tongue, TONGUES.share, x, y, e, t, m);
  if (hasGrain) borrow(out, grain, GRAINS.share, x, y, e, t, m);
}

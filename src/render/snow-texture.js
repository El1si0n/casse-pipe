/**
 * Rôle : Matière de la neige d'hiver : manteau modelé et soufflé par le vent à découvert, clairières entre les bosquets des forêts froides, blanc franc des montagnes.
 * Exports : snowPixel, snowDrift.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/core/noise.js, src/map/biome-tint.js, src/map/texture-noise.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { smoothstep } from '../core/noise.js';
import { readTaigaGlade } from '../map/biome-tint.js';
import { hash01, patches, readCanopy } from '../map/texture-noise.js';

const WHITE = [231, 235, 241];
const OPEN_WHITE = [225, 230, 237];
const CREST = [246, 248, 251];
const RIPPLE = [180, 192, 212];
const FROZEN_POOL = [150, 173, 193];
// Sol à nu sous la neige soufflée : herbe roussie par le gel, posée à demi sur la couleur du biome
const BARE_GROUND = [147, 145, 137];
// Part couverte : assez pour cacher le sol, un manteau à demi transparent fait penser à du givre
const MOUNTAIN_COVER = 0.97;
const FRINGE_COVER = 0.55;
const BARE_COVER = 0.37;
const TREE_COVER = 0.06;
const GLADE_COVER = 0.8;
// Relief fin du manteau : size, largeur d'une bosse en cases ; relief, force de la lumière ; shadow et depth, teinte et force des ombres
const FLATS = { size: 14, relief: 3.8, shadow: [172, 184, 204], depth: 0.65 };
const HILLS = { size: 6, relief: 2.7, shadow: [152, 165, 188], depth: 0.8 };
// Largeur des bosquets que la neige contourne, en cases
const GROVE_SIZE = { [TERRAIN.FOREST]: 6.4, [TERRAIN.TAIGA]: 5.4 };

const grove = { edge: 0, tone: 0, light: 0 };
const color = [0, 0, 0];

function mix(out, c, k) {
  out[0] += (c[0] - out[0]) * k;
  out[1] += (c[1] - out[1]) * k;
  out[2] += (c[2] - out[2]) * k;
}

function pack(c, cover) {
  return packRGBA(clampByte(c[0]), clampByte(c[1]), clampByte(c[2]), Math.round(cover * 255)) >>> 0;
}

// Blanc éclairé par le relief de la carte ; ombres légèrement bleutées : le rouge s'assombrit plus que le bleu
function lightWhite(out, white, map, idx, x, y, force, darkest, roughness) {
  const light = Math.max(darkest, Math.min(1.05, 1 + (map.shade[idx] - 1.02) * force));
  const grain = (hash01(x + 5, y) - 0.5) * roughness;
  out[0] = white[0] * light + grain;
  out[1] = white[1] * light ** 0.92 + grain;
  out[2] = white[2] * light ** 0.78 + grain;
}

// Manteau à découvert : bosses propres au terrain, éclairées du nord-ouest, plus ou moins marquées selon l'endroit
function modelSnow(out, map, idx, x, y, force) {
  const { size, relief, shadow, depth } = map.terrain[idx] === TERRAIN.HIGHLANDS ? HILLS : FLATS;
  const rise = patches(x + 1, y + 1, size, 70) - patches(x - 1, y - 1, size, 70);
  const vary = 0.45 + 0.9 * smoothstep(0.3, 0.7, patches(x, y, 28, 75));
  const light = Math.max(-1, Math.min(1, rise * relief * vary * force));
  lightWhite(out, OPEN_WHITE, map, idx, x, y, 1, 0.72, 5);
  if (light < 0) mix(out, shadow, -light * depth);
  else mix(out, CREST, light * 0.75);
}

// Neige soufflée des terres ouvertes : rides de vent couchées d'ouest en est, et sol mis à nu là où les rafales passent
function windblownSnow(map, idx, x, y) {
  const gust = smoothstep(0.4, 0.62, patches(x, y, 30, 76));
  const along = x * 0.89 + y * 0.45;
  const across = y * 0.89 - x * 0.45 + (patches(x, y, 22, 77) - 0.5) * 9;
  modelSnow(color, map, idx, x, y, 0.6);
  mix(color, RIPPLE, smoothstep(0.55, 0.72, patches(along * 0.45, across * 1.7, 5, 74)) * 0.42 * (0.35 + 0.65 * gust));
  const bare = patches(along * 0.5, across * 1.3, 6.5, 66) - (1 - gust) * 0.16
    + (map.shade[idx] - 1) * 0.5 + (hash01(x, y + 3) - 0.5) * 0.04;
  if (bare > 0.77) return pack(BARE_GROUND, BARE_COVER);
  return pack(color, bare > 0.73 ? FRINGE_COVER : 1);
}

// En forêt, la neige tombe entre les bosquets, par massifs plus ou moins ouverts, et davantage là où le sol est clair
function forestCover(tid, x, y, ground) {
  readCanopy(grove, x, y, GROVE_SIZE[tid]);
  const paleness = ((ground & 255) + ((ground >> 8) & 255) + ((ground >> 16) & 255)) / 3;
  const gap = 0.62 + (patches(x, y, 14, 45) - 0.5) * 0.5 - smoothstep(84, 112, paleness) * 0.45;
  return TREE_COVER + (GLADE_COVER - TREE_COVER) * smoothstep(gap - 0.07, gap + 0.1, grove.edge);
}

/** Neige d'une case, prête à peindre : son opacité est la part de sol cachée. */
export function snowPixel(map, idx, x, y) {
  const tid = map.terrain[idx];
  if (!GROVE_SIZE[tid] && tid !== TERRAIN.MOUNTAIN) return windblownSnow(map, idx, x, y);
  const glade = tid === TERRAIN.TAIGA ? readTaigaGlade(x, y, map.temperature[idx]) : 0;
  if (glade === 2) return pack(FROZEN_POOL, 1);
  if (glade === 1) {
    modelSnow(color, map, idx, x, y, 1);
    return pack(color, 1);
  }
  lightWhite(color, WHITE, map, idx, x, y, 0.8, 0.76, 3);
  return pack(color, tid === TERRAIN.MOUNTAIN ? MOUNTAIN_COVER : forestCover(tid, x, y, map.landscapePixels[idx]));
}

/** Avance ou retard de la neige sur une case, centré sur 0 : elle prend et fond par plaques. */
export function snowDrift(x, y) {
  return patches(x, y, 6, 44) - 0.5;
}

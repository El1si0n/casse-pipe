/**
 * Rôle : Teintes des eaux intérieures selon leur profondeur (rivière claire, fleuve, lac à fosse décentrée), liseré de rive des lacs et berges adoucies.
 * Exports : inlandWaterDepth, lakeDepth, isLakeShore, shadeInlandWater, tintInlandWater, blendRiverBanks.
 * Dépendances : src/config/terrain.js, src/core/noise.js, src/core/format.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { clamp01, smoothstep } from '../core/noise.js';
import { clampByte, packRGBA } from '../core/format.js';

const SHORE_REACH = 5;
const LAKE_REACH = 8;
// Une seule gamme d'eau douce, du haut-fond clair à la fosse sombre : la couleur dit la profondeur
const WATER_SHALLOW = [58, 126, 182];
const WATER_SHORE = [52, 118, 176];
const WATER_DEEP = [38, 94, 150];
// Rivière : à peine teintée par ses rives et l'ombrage du relief, toujours plus claire que fleuves et lacs
// Lacs : eau dormante un peu plus sombre que les fleuves, liseré de rive discret
const LAKE_DARKEN = 0.86;
const LAKE_RIM = [8, 13, 17];
const RIVER_LAND_MIX = 0.1;
const RIVER_SHADE = 0.35;
// Berge : terre humide et végétation riveraine, un peu plus sombre et verte
const RIPARIAN = [48, 78, 54];

function isInlandBody(tid) {
  return tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE;
}

// Distance euclidienne à la rive (lacs et fleuves forment une même nappe), 0 au bord, 1 à reach pixels ou plus
export function inlandWaterDepth(terrain, width, height, x, y, reach = SHORE_REACH) {
  let best = reach * reach;
  for (let oy = -reach; oy <= reach; oy++) {
    const yy = y + oy;
    if (yy < 0 || yy >= height) continue;
    for (let ox = -reach; ox <= reach; ox++) {
      const d2 = ox * ox + oy * oy;
      if (d2 >= best) continue;
      const xx = x + ox;
      if (xx < 0 || xx >= width || isInlandBody(terrain[yy * width + xx])) continue;
      best = d2;
    }
  }
  return (Math.sqrt(best) - 1) / (reach - 1);
}

// Bruit de valeur lissé par hachage de position : déterministe, sans consommer le PRNG de la carte
function hash01(ix, iy) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash01(ix, iy) + (hash01(ix + 1, iy) - hash01(ix, iy)) * sx;
  const b = hash01(ix, iy + 1) + (hash01(ix + 1, iy + 1) - hash01(ix, iy + 1)) * sx;
  return a + (b - a) * sy;
}

// Profondeur d'un lac : la distance à la rive est déformée par un bruit lent, la fosse se décale du centre
export function lakeDepth(terrain, width, height, x, y) {
  const d = inlandWaterDepth(terrain, width, height, x, y, LAKE_REACH);
  const basin = valueNoise(x / 13 + 7.3, y / 13 - 2.1);
  const ripple = valueNoise(x / 5 - 4.7, y / 5 + 9.2);
  const shaped = d * (0.35 + basin * 1.05) + (ripple - 0.5) * 0.18 * d;
  return smoothstep(0, 1, clamp01(shaped));
}

// Pixel de lac touchant la terre (4-connexité) : reçoit le même liseré clair que le rivage marin
export function isLakeShore(terrain, width, height, x, y) {
  const idx = y * width + x;
  return (
    (x > 0 && isLandTile(terrain[idx - 1])) ||
    (x < width - 1 && isLandTile(terrain[idx + 1])) ||
    (y > 0 && isLandTile(terrain[idx - width])) ||
    (y < height - 1 && isLandTile(terrain[idx + width]))
  );
}

// Vue Climat : dégradé doux sur la couleur d'aplat, rive claire, fond plus sombre
export function shadeInlandWater(out, depth) {
  const k = 1.17 - depth * 0.3;
  out[0] *= k;
  out[1] *= k;
  out[2] *= k;
}

function lerpInto(out, a, b, t) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

// Vue Relief : couleur d'un lac ou d'un fleuve dans la gamme d'eau douce ; le fleuve garde un chenal plus profond que la rive
export function tintInlandWater(out, terrain, width, height, x, y, tid) {
  if (tid === TERRAIN.LAKE) {
    lerpInto(out, WATER_SHORE, WATER_DEEP, lakeDepth(terrain, width, height, x, y));
    out[0] *= LAKE_DARKEN; out[1] *= LAKE_DARKEN; out[2] *= LAKE_DARKEN;
    if (isLakeShore(terrain, width, height, x, y)) {
      out[0] += LAKE_RIM[0]; out[1] += LAKE_RIM[1]; out[2] += LAKE_RIM[2];
    }
  } else {
    const d = inlandWaterDepth(terrain, width, height, x, y);
    lerpInto(out, WATER_SHORE, WATER_DEEP, 0.22 + d * 0.4);
  }
}

function isLandTile(tid) {
  return tid > TERRAIN.RIVER;
}

function isRunningWater(tid) {
  return tid === TERRAIN.RIVER || tid === TERRAIN.FLEUVE;
}

function unpack(px, out) {
  out[0] = px & 255;
  out[1] = (px >>> 8) & 255;
  out[2] = (px >>> 16) & 255;
}

function mixInto(c, t, k) {
  c[0] += (t[0] - c[0]) * k;
  c[1] += (t[1] - c[1]) * k;
  c[2] += (t[2] - c[2]) * k;
}

// Moyenne des 8 voisins terrestres lue dans l'instantané ; renvoie leur nombre
function landMean(src, terrain, width, height, x, y, out, tmp) {
  let n = 0;
  out[0] = 0; out[1] = 0; out[2] = 0;
  for (let oy = -1; oy <= 1; oy++) {
    const yy = y + oy;
    if (yy < 0 || yy >= height) continue;
    for (let ox = -1; ox <= 1; ox++) {
      const xx = x + ox;
      if ((ox | oy) === 0 || xx < 0 || xx >= width) continue;
      const j = yy * width + xx;
      if (!isLandTile(terrain[j])) continue;
      unpack(src[j], tmp);
      out[0] += tmp[0]; out[1] += tmp[1]; out[2] += tmp[2];
      n++;
    }
  }
  if (n) { out[0] /= n; out[1] /= n; out[2] /= n; }
  return n;
}

// Second passage sur un tampon déjà cuit : la rivière prend un soupçon de la teinte et de la lumière du relief,
// et les pixels de berge pris entre deux pixels d'eau (marches d'escalier des diagonales) deviennent semi-aquatiques.
export function blendRiverBanks(pixels, terrain, shade, width, height, strength = 1) {
  const src = pixels.slice();
  const c = new Float32Array(3);
  const land = new Float32Array(3);
  const tmp = new Float32Array(3);
  const water = new Float32Array(3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const tid = terrain[idx];

      if (tid === TERRAIN.RIVER) {
        c[0] = WATER_SHALLOW[0]; c[1] = WATER_SHALLOW[1]; c[2] = WATER_SHALLOW[2];
        if (landMean(src, terrain, width, height, x, y, land, tmp)) mixInto(c, land, RIVER_LAND_MIX * strength);
        const light = 1 + (shade[idx] - 1) * RIVER_SHADE;
        c[0] *= light; c[1] *= light; c[2] *= light;
      } else if (isLandTile(tid)) {
        // Voisins d'eau courante en 4-connexité : 2 ou plus = coin d'escalier, 1 = simple berge
        let wet = 0;
        if (x > 0 && isRunningWater(terrain[idx - 1])) wet++;
        if (x < width - 1 && isRunningWater(terrain[idx + 1])) wet++;
        if (y > 0 && isRunningWater(terrain[idx - width])) wet++;
        if (y < height - 1 && isRunningWater(terrain[idx + width])) wet++;
        if (!wet) continue;
        unpack(src[idx], c);
        mixInto(c, RIPARIAN, 0.2 * strength);
        if (wet >= 2) {
          water[0] = (WATER_SHALLOW[0] + c[0]) * 0.5;
          water[1] = (WATER_SHALLOW[1] + c[1]) * 0.5;
          water[2] = (WATER_SHALLOW[2] + c[2]) * 0.5;
          mixInto(c, water, 0.45 * strength);
        }
      } else {
        continue;
      }
      pixels[idx] = packRGBA(clampByte(c[0]), clampByte(c[1]), clampByte(c[2]), 255);
    }
  }
}

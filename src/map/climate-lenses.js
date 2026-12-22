/**
 * Rôle : Lectures continues de l'Atlas : altitude (teintes hypsométriques, courbes de niveau, fonds marins et isobathes), température, humidité et fond sobre des vents.
 * Exports : CLIMATE_SCALES, ALTITUDE_TOP, landHeightRatio, bakeAltitudeLens, bakeTemperatureLens, bakeMoistureLens, bakeWindLens.
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/config/terrain.js, src/core/format.js, src/core/noise.js. Les eaux intérieures reprennent les pixels de la lecture Biomes.
 */

import { SEA_LEVEL } from '../config/constants.js';
import { ABYSS_DEPTH, SHELF_BREAK_DEPTH } from '../config/ocean.js';
import { TERRAIN } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { smoothstep } from '../core/noise.js';

// Échelles de couleurs (position 0 à 1, couleur) partagées avec la légende
export const CLIMATE_SCALES = {
  temperature: [
    [0, [218, 230, 242]], [0.15, [124, 162, 204]], [0.35, [92, 150, 146]],
    [0.55, [184, 184, 112]], [0.75, [208, 144, 82]], [1, [170, 76, 60]],
  ],
  // Altitude des terres, du rivage aux neiges (0 = niveau de la mer, 1 = plus hauts sommets)
  // Repères : hautes terres vers 0.28, montagnes vers 0.44, sommets vers 0.63
  altitude: [
    [0, [74, 128, 84]], [0.1, [128, 164, 98]], [0.27, [200, 190, 124]],
    [0.44, [168, 120, 82]], [0.63, [140, 128, 124]], [0.85, [244, 244, 248]], [1, [252, 252, 255]],
  ],
  // Fonds marins : plateau continental (0 à 0.22), talus (jusqu'à 0.7), plaines abyssales au ton de la page (0.78) puis fosses
  depth: [
    [0, [104, 170, 188]], [0.22, [70, 136, 170]], [0.3, [52, 108, 150]],
    [0.5, [38, 80, 120]], [0.7, [26, 47, 73]], [0.78, [23, 41, 64]], [0.9, [21, 37, 58]], [1, [18, 33, 53]],
  ],
  moisture: [
    [0, [218, 188, 126]], [0.25, [196, 192, 122]], [0.5, [132, 170, 100]],
    [0.75, [62, 140, 112]], [1, [44, 104, 146]],
  ],
};
const PAGE_SEA = [23, 41, 64];
// Bande (px) sur laquelle la mer se fond dans le fond de page aux bords de la carte : le cadre disparaît
const EDGE_BLEND = 64;

// Seuil d'arrondi propre à chaque pixel (tramage) : tronquer ferait perdre un niveau dès le premier pixel du fondu,
// et un arrondi uniforme tracerait des paliers parallèles au cadre. Borné pour qu'une teinte entière reste intacte.
function ditherAt(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.02 + 0.96 * (((h ^ (h >>> 16)) >>> 0) / 4294967296);
}

// Élévation des plus hauts sommets
export const ALTITUDE_TOP = 1;
const CONTOUR_STEP = 0.04;
const SHELF_SHARE = 0.22;
const SLOPE_SHARE = 0.7;
const DEEPEST = 8000;
// Isobathes tracées sur la lecture Altitude (mètres)
const ISOBATHS = [SHELF_BREAK_DEPTH, 1000, 2000, 5000, 6500];

export function landHeightRatio(e) {
  return Math.min(1, Math.max(0, (e - SEA_LEVEL) / (ALTITUDE_TOP - SEA_LEVEL)));
}

// Position d'une profondeur (mètres) sur l'échelle des fonds : le plateau, mince en mètres, garde une large part de la rampe
export function depthRatio(m) {
  if (m <= SHELF_BREAK_DEPTH) return (Math.max(0, m) / SHELF_BREAK_DEPTH) * SHELF_SHARE;
  if (m <= ABYSS_DEPTH) return SHELF_SHARE + ((m - SHELF_BREAK_DEPTH) / (ABYSS_DEPTH - SHELF_BREAK_DEPTH)) * (SLOPE_SHARE - SHELF_SHARE);
  return SLOPE_SHARE + Math.min(1, (m - ABYSS_DEPTH) / (DEEPEST - ABYSS_DEPTH)) * (1 - SLOPE_SHARE);
}

function isobathBand(m) {
  let band = 0;
  while (band < ISOBATHS.length && m > ISOBATHS[band]) band++;
  return band;
}
const LINE_DARKEN = 0.74;
const STEPS = { temperature: 10, moisture: 5 };

function sampleScale(scale, v, out) {
  const t = Math.min(1, Math.max(0, v));
  for (let i = 1; i < scale.length; i++) {
    const [p1, c1] = scale[i];
    if (t > p1 && i < scale.length - 1) continue;
    const [p0, c0] = scale[i - 1];
    const k = p1 > p0 ? (t - p0) / (p1 - p0) : 0;
    out[0] = c0[0] + (c1[0] - c0[0]) * k;
    out[1] = c0[1] + (c1[1] - c0[1]) * k;
    out[2] = c0[2] + (c1[2] - c0[2]) * k;
    return out;
  }
  return out;
}

function isSea(tid) {
  return tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER;
}

function isInlandWater(tid) {
  return tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE || tid === TERRAIN.RIVER;
}

// Lecture générique : `field` porté par la rampe `scale`, lignes de niveau tous les 1/steps, relief à peine suggéré
function bakeFieldLens(map, biomePixels, field, scale, steps, seaFromField) {
  const { width, height, terrain, shade, coastDist } = map;
  const pixels = new Uint32Array(width * height);
  const c = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const tid = terrain[idx];
      if (isInlandWater(tid) || (isSea(tid) && !seaFromField)) {
        pixels[idx] = biomePixels[idx];
        continue;
      }
      sampleScale(scale, field[idx], c);
      let [r, g, b] = c;
      if (isSea(tid)) {
        // Mers : même rampe assombrie, fondue dans le fond de page vers le large
        r *= 0.5; g *= 0.5; b *= 0.55;
        const cd = coastDist[idx];
        const open = cd >= 255 ? 1 : Math.min(1, Math.max(0, (cd - 5) / 9));
        r += (PAGE_SEA[0] - r) * open;
        g += (PAGE_SEA[1] - g) * open;
        b += (PAGE_SEA[2] - b) * open;
      } else {
        const k = 0.9 + (shade[idx] - 1) * 0.2;
        r *= k; g *= k; b *= k;
        // Lignes de niveau : changement de palier avec le voisin de droite ou du dessous
        const band = Math.floor(field[idx] * steps);
        const right = x < width - 1 ? Math.floor(field[idx + 1] * steps) : band;
        const down = y < height - 1 ? Math.floor(field[idx + width] * steps) : band;
        const landRight = x < width - 1 && !isSea(terrain[idx + 1]);
        const landDown = y < height - 1 && !isSea(terrain[idx + width]);
        if ((landRight && right !== band) || (landDown && down !== band)) {
          r *= LINE_DARKEN; g *= LINE_DARKEN; b *= LINE_DARKEN;
        }
      }
      pixels[idx] = packRGBA(clampByte(r), clampByte(g), clampByte(b), 255);
    }
  }
  return pixels;
}

export function bakeTemperatureLens(map, biomePixels) {
  return bakeFieldLens(map, biomePixels, map.temperature, CLIMATE_SCALES.temperature, STEPS.temperature, true);
}

export function bakeMoistureLens(map, biomePixels) {
  return bakeFieldLens(map, biomePixels, map.moisture, CLIMATE_SCALES.moisture, STEPS.moisture, false);
}

// Altitude : teintes hypsométriques, ombrage marqué (lumière du nord-ouest) et courbe de niveau tous les 0.04 d'élévation
export function bakeAltitudeLens(map, biomePixels) {
  const { width, height, terrain, elevation } = map;
  const pixels = new Uint32Array(width * height);
  const c = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const tid = terrain[idx];
      if (isInlandWater(tid)) {
        pixels[idx] = biomePixels[idx];
        continue;
      }
      const e = elevation[idx];
      let r;
      let g;
      let b;
      if (isSea(tid)) {
        const depth = map.seaDepth;
        const m = depth[idx];
        sampleScale(CLIMATE_SCALES.depth, depthRatio(m), c);
        [r, g, b] = c;
        // Relief des fonds (lumière du nord-ouest) : canyons, dorsales et monts sous-marins se lisent
        const mL = x > 0 && depth[idx - 1] ? depth[idx - 1] : m;
        const mU = y > 0 && depth[idx - width] ? depth[idx - width] : m;
        const mR = x < width - 1 && depth[idx + 1] ? depth[idx + 1] : m;
        const mD = y < height - 1 && depth[idx + width] ? depth[idx + width] : m;
        const k = Math.min(1.16, Math.max(0.82, 1 - ((mR - mL) + (mD - mU)) * 0.00012));
        r *= k; g *= k; b *= k;
        const band = isobathBand(m);
        if ((mR !== m && isobathBand(mR) !== band) || (mD !== m && isobathBand(mD) !== band)) {
          r *= 0.8; g *= 0.8; b *= 0.8;
        }
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
        if (edge < EDGE_BLEND) {
          const f = 1 - smoothstep(0, EDGE_BLEND, edge);
          r += (PAGE_SEA[0] - r) * f;
          g += (PAGE_SEA[1] - g) * f;
          b += (PAGE_SEA[2] - b) * f;
        }
        const t = ditherAt(x, y);
        r += t; g += t; b += t;
      } else {
        sampleScale(CLIMATE_SCALES.altitude, landHeightRatio(e), c);
        [r, g, b] = c;
        const eL = x > 0 ? elevation[idx - 1] : e;
        const eU = y > 0 ? elevation[idx - width] : e;
        const eR = x < width - 1 ? elevation[idx + 1] : e;
        const eD = y < height - 1 ? elevation[idx + width] : e;
        const k = Math.min(1.35, Math.max(0.6, 1 + ((eL - eR) + (eU - eD)) * 9));
        r *= k; g *= k; b *= k;
        const band = Math.floor((e - SEA_LEVEL) / CONTOUR_STEP);
        const bandR = Math.floor((eR - SEA_LEVEL) / CONTOUR_STEP);
        const bandD = Math.floor((eD - SEA_LEVEL) / CONTOUR_STEP);
        if ((bandR !== band && eR > SEA_LEVEL) || (bandD !== band && eD > SEA_LEVEL)) {
          r *= 0.8; g *= 0.8; b *= 0.8;
        }
      }
      pixels[idx] = packRGBA(clampByte(r), clampByte(g), clampByte(b), 255);
    }
  }
  return pixels;
}

// Vents et courants : terres en gris légèrement teinté pour laisser la vedette aux flèches, mers chaudes et froides intactes
export function bakeWindLens(map, biomePixels) {
  const { width, height, terrain } = map;
  const pixels = new Uint32Array(width * height);
  for (let idx = 0; idx < width * height; idx++) {
    const px = biomePixels[idx];
    if (isSea(terrain[idx]) || isInlandWater(terrain[idx])) {
      pixels[idx] = px;
      continue;
    }
    const r = px & 0xff;
    const g = (px >>> 8) & 0xff;
    const b = (px >>> 16) & 0xff;
    const lum = r * 0.3 + g * 0.55 + b * 0.15;
    pixels[idx] = packRGBA(
      clampByte((lum + (r - lum) * 0.3) * 0.62),
      clampByte((lum + (g - lum) * 0.3) * 0.62),
      clampByte((lum + (b - lum) * 0.3) * 0.66),
      255
    );
  }
  return pixels;
}

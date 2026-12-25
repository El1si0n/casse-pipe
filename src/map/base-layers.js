/**
 * Rôle : Pré-calcul hors DOM des tampons RGBA Paysage (teintes climatiques, mers selon leur profondeur) et Politique (fond neutre gris pierre), exécutable dans le Worker.
 * Exports : bakeLandscapePixels, smoothSeaTint, bakeLandscapeRows (sur un choix de lignes), bakePoliticalPixels.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/core/noise.js, biome-edges.js, biome-tint.js, inland-water.js.
 */

import { TERRAIN, TERRAIN_META } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { smoothstep } from '../core/noise.js';
import { tintLand } from './biome-edges.js';
import { seaDepthColor, tintSeaRelief } from './biome-tint.js';
import { tintInlandWater, blendRiverBanks } from './inland-water.js';

// Vue Politique : terres gris pierre à peine nuancées par le terrain, mer sombre unie, eaux douces bleu éteint
const POLITICAL_SEA = [14, 21, 32];
const POLITICAL_COAST = [30, 44, 62];
const POLITICAL_INLAND = [38, 58, 82];
const POLITICAL_RIVER = [50, 72, 98];

function politicalBackdrop(tid, meta, cd, shade) {
  if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER) {
    const c = cd === 1 ? POLITICAL_COAST : POLITICAL_SEA;
    return packRGBA(c[0], c[1], c[2], 255);
  }
  if (tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE) {
    return packRGBA(POLITICAL_INLAND[0], POLITICAL_INLAND[1], POLITICAL_INLAND[2], 255);
  }
  if (tid === TERRAIN.RIVER) {
    return packRGBA(POLITICAL_RIVER[0], POLITICAL_RIVER[1], POLITICAL_RIVER[2], 255);
  }
  const [r, g, b] = meta.political;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  const light = (0.94 + (shade - 1) * 0.12) * (66 + lum * 0.24);
  return packRGBA(clampByte(light + 2), clampByte(light + 1), clampByte(light - 1), 255);
}

// Teinte de la mer lue sur une profondeur adoucie : le passage du plateau au large se fait en dégradé, sans arête
const SEA_TINT_BLUR = 4;
// Bande (px) où la mer rejoint le fond de page aux bords de la carte
const EDGE_BLEND = 64;
const PAGE_SEA = [23, 41, 64];

// Flou boîte séparable (sommes glissantes) de la profondeur ; la terre compte pour un haut-fond
function smoothDepth(seaDepth, width, height, r) {
  const tmp = new Float32Array(width * height);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += seaDepth[row + Math.min(width - 1, Math.max(0, x))];
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum / (2 * r + 1);
      sum += seaDepth[row + Math.min(width - 1, x + r + 1)] - seaDepth[row + Math.max(0, x - r)];
    }
  }
  // Passe verticale menée ligne à ligne, une somme glissante par colonne : mêmes additions, mémoire lue dans l'ordre
  const sums = new Float64Array(width);
  for (let y = -r; y <= r; y++) {
    const row = Math.min(height - 1, Math.max(0, y)) * width;
    for (let x = 0; x < width; x++) sums[x] += tmp[row + x];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const add = Math.min(height - 1, y + r + 1) * width;
    const rem = Math.max(0, y - r) * width;
    for (let x = 0; x < width; x++) {
      out[row + x] = sums[x] / (2 * r + 1);
      sums[x] += tmp[add + x] - tmp[rem + x];
    }
  }
  return out;
}

/** Fond neutre gris pierre de la vue Politique, indépendant du Paysage : préparable après l'envoi de la carte. */
export function bakePoliticalPixels(map) {
  const { width, height, terrain, shade, coastDist } = map;
  const total = width * height;
  const politicalPixels = new Uint32Array(total);
  for (let idx = 0; idx < total; idx++) {
    const tid = terrain[idx];
    politicalPixels[idx] = politicalBackdrop(tid, TERRAIN_META[tid], coastDist[idx], shade[idx]);
  }
  return politicalPixels;
}

/** Profondeur adoucie de la carte entière, dont se tire la teinte des mers. */
export function smoothSeaTint({ width, height, seaDepth }) {
  return smoothDepth(seaDepth, width, height, SEA_TINT_BLUR);
}

/** Calque Paysage complet d'une carte. */
export function bakeLandscapePixels(map) {
  const { width, height, terrain, shade } = map;
  const rows = Int32Array.from({ length: height }, (_, y) => y);
  const pixels = bakeLandscapeRows({ ...map, rows, softDepth: smoothSeaTint(map) });
  // Rivières et fleuves fondus dans le paysage ; la vue politique garde ses aplats neutres
  blendRiverBanks(pixels, terrain, shade, width, height, 1);
  return pixels;
}

/**
 * Pixels des lignes rows, avant le fondu des berges (blendRiverBanks, qui lit les lignes voisines).
 * terrain et elevation : carte entière ; les autres tableaux ne contiennent que ces lignes, à la suite.
 */
export function bakeLandscapeRows({ width, height, rows, terrain, elevation, shade, coastDist, softDepth, temperature, moisture }) {
  const tint = new Float32Array(3);
  const landscapePixels = new Uint32Array(width * rows.length);

  for (let r = 0; r < rows.length; r++) {
    const y = rows[r];
    for (let x = 0; x < width; x++) {
      const i = r * width + x;
      const tid = terrain[y * width + x];
      const meta = TERRAIN_META[tid];
      const elev = elevation[y * width + x];
      const cd = coastDist[i];

      let [rr, rg, rb] = meta.landscape;

      if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER) {
        // Plateau continental à peine plus clair, fondu en dégradé vers le large au ton de la page, cadre de carte effacé
        const depth = softDepth[i];
        seaDepthColor(tint, depth);
        if (temperature) tintSeaRelief(tint, temperature[i], depth);
        rr = tint[0]; rg = tint[1]; rb = tint[2];
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
        if (edge < EDGE_BLEND) {
          const f = 1 - smoothstep(0, EDGE_BLEND, edge);
          rr += (PAGE_SEA[0] - rr) * f;
          rg += (PAGE_SEA[1] - rg) * f;
          rb += (PAGE_SEA[2] - rb) * f;
        }
        if (cd === 1) {
          rr += 16;
          rg += 26;
          rb += 34;
        }
      } else if (tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE) {
        tintInlandWater(tint, terrain, width, height, x, y, tid);
        rr = tint[0]; rg = tint[1]; rb = tint[2];
      } else if (tid === TERRAIN.RIVER) {
        // Couleur définitive posée par blendRiverBanks, une fois les berges cuites
      } else {
        if (temperature && moisture) {
          tintLand(tint, terrain, width, height, x, y, elev, temperature[i], moisture[i]);
          rr = tint[0]; rg = tint[1]; rb = tint[2];
        }
        const sh = shade[i];
        rr *= sh;
        rg *= sh;
        rb *= sh;
      }

      landscapePixels[i] = packRGBA(clampByte(rr), clampByte(rg), clampByte(rb), 255);
    }
  }

  return landscapePixels;
}

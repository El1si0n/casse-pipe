/**
 * Rôle : Pré-calcul du tampon RGBA de la lecture Biomes de l'Atlas : aplats de biomes, limites nettes, hachures d'usure, semis des terres fertiles et mers selon leur température.
 * Exports : bakeClimateLayer.
 * Dépendances : src/config/terrain.js, src/core/format.js, inland-water.js.
 */

import { getClimateColor, TERRAIN, TERRAIN_META } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { inlandWaterDepth, isLakeShore, lakeDepth, shadeInlandWater } from './inland-water.js';

// Mers glaciales (gris acier) à mers tropicales (bleu turquoise) : révèle les courants et la banquise
const COLD_SEA = [30, 44, 60];
const WARM_SEA = [18, 66, 96];
// Le large se fond dans le fond de page (#172940) : seules les eaux proches des côtes portent la température
const PAGE_SEA = [23, 41, 64];
const HATCH_DARKEN = 0.74;
// Semis de points clairs sur les terres fertiles (plaines alluviales, deltas, oasis), d'autant plus nets que le sol est riche
const FERTILE_DOT = [236, 232, 160];
const FERTILE_MIN = 50;
const EDGE_DARKEN = 0.82;

function isWater(tid) {
  return tid <= TERRAIN.RIVER;
}

export function bakeClimateLayer(map) {
  const { width, height, terrain, shade, coastDist, seaDepth, temperature, fertility } = map;
  const pixels = new Uint32Array(width * height);
  const tint = new Float32Array(3);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const tid = terrain[idx];
      const meta = TERRAIN_META[tid];
      let [r, g, b] = getClimateColor(tid);

      if (tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER) {
        const warm = Math.min(1, Math.max(0, (temperature[idx] - 0.15) / 0.75));
        // Les eaux du plateau, claires, portent la température ; le large se fond dans la page à mesure qu'il s'approfondit
        const depth = seaDepth[idx];
        const shelf = 1 + 0.22 * (1 - Math.min(1, depth / 600));
        r = (COLD_SEA[0] + (WARM_SEA[0] - COLD_SEA[0]) * warm) * shelf;
        g = (COLD_SEA[1] + (WARM_SEA[1] - COLD_SEA[1]) * warm) * shelf;
        b = (COLD_SEA[2] + (WARM_SEA[2] - COLD_SEA[2]) * warm) * shelf;
        const cd = coastDist[idx];
        if (cd === 1) {
          r += 14;
          g += 22;
          b += 28;
        }
        const open = Math.min(1, Math.max(0, (depth - 400) / 2600));
        r += (PAGE_SEA[0] - r) * open;
        g += (PAGE_SEA[1] - g) * open;
        b += (PAGE_SEA[2] - b) * open;
      } else if (tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE) {
        tint[0] = r; tint[1] = g; tint[2] = b;
        const depth = tid === TERRAIN.LAKE
          ? lakeDepth(terrain, width, height, x, y)
          : inlandWaterDepth(terrain, width, height, x, y);
        shadeInlandWater(tint, depth);
        r = tint[0]; g = tint[1]; b = tint[2];
        // Liseré de rive des lacs, comme le rivage marin
        if (tid === TERRAIN.LAKE) {
          r *= 0.88; g *= 0.88; b *= 0.88;
          if (isLakeShore(terrain, width, height, x, y)) {
            r += 7;
            g += 11;
            b += 14;
          }
        }
      } else if (!isWater(tid)) {
        // Relief à peine suggéré : la couleur porte l'information, pas l'ombrage
        const k = 0.9 + (shade[idx] - 1) * 0.16;
        r *= k;
        g *= k;
        b *= k;
        // Hachures diagonales sur les terrains qui usent les troupes en marche
        if (meta.attrition > 0 && (x + y) % 6 === 0) {
          r *= HATCH_DARKEN;
          g *= HATCH_DARKEN;
          b *= HATCH_DARKEN;
        }
        // Grain régulier en quinconce : lisible sous les hachures et sous les territoires
        const fert = fertility ? fertility[idx] : 0;
        if (fert > FERTILE_MIN && y % 3 === 1 && (x + ((y / 3) | 0) * 2) % 4 === 0) {
          const a = 0.25 + 0.55 * ((fert - FERTILE_MIN) / (255 - FERTILE_MIN));
          r += (FERTILE_DOT[0] - r) * a;
          g += (FERTILE_DOT[1] - g) * a;
          b += (FERTILE_DOT[2] - b) * a;
        }
        // Limite nette entre deux biomes terrestres voisins
        const right = x < width - 1 ? terrain[idx + 1] : tid;
        const down = y < height - 1 ? terrain[idx + width] : tid;
        if ((right !== tid && !isWater(right)) || (down !== tid && !isWater(down))) {
          r *= EDGE_DARKEN;
          g *= EDGE_DARKEN;
          b *= EDGE_DARKEN;
        }
      }
      pixels[idx] = packRGBA(clampByte(r), clampByte(g), clampByte(b), 255);
    }
  }
  return pixels;
}

/**
 * Rôle : Teinte et texture de relief par pixel selon le biome et le climat (aridité, froid, neige, bosquets, clairières, dunes, mares) et des mers selon leur profondeur et leur température.
 * Exports : tintLandRelief, readTaigaGlade, seaDepthColor, tintSeaRelief.
 * Dépendances : src/config/terrain.js, src/core/noise.js, det-math.js, texture-noise.js.
 */

import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { clamp01, smoothstep } from '../core/noise.js';
import { hash01, patches, readCanopy } from './texture-noise.js';

const DRY = [160, 146, 98];
const COLD = [124, 132, 134];
const SNOW = [228, 234, 240];
const ARID_ROCK = [150, 128, 100];
const POOL = [58, 94, 108];
// Clairière à mi-chemin de la plaine, sans en prendre la couleur ; cime isolée au-dessus de la jungle ; lichens de la toundra
const GLADE = [70, 102, 66];
const EMERGENT = [58, 108, 58];
const LICHEN = [110, 114, 90];
// Taïga froide : bois assombris, clairières de lichen et leurs mares ; toundra : mousses rousses autour d'un cœur de tourbe
const COLD_WOODS = [62, 80, 78];
const LICHEN_GLADE = [118, 122, 88];
const GLADE_POOL = [46, 86, 112];
const MOSS = [124, 118, 80];
const PEAT = [84, 80, 66];
const HILL_GREEN = [96, 112, 76];
const RAINFOREST_HILL = [52, 88, 58];
const COLD_SEA = [40, 56, 70];
const WARM_SHALLOWS = [30, 88, 108];

const VEGETATED = new Uint8Array(32);
[
  TERRAIN.PLAINS, TERRAIN.STEPPE, TERRAIN.FOREST, TERRAIN.JUNGLE,
  TERRAIN.TAIGA, TERRAIN.TUNDRA, TERRAIN.MARSH, TERRAIN.BEACH,
].forEach((t) => { VEGETATED[t] = 1; });

function mix(out, c, k) {
  out[0] += (c[0] - out[0]) * k;
  out[1] += (c[1] - out[1]) * k;
  out[2] += (c[2] - out[2]) * k;
}

function scale(out, f) {
  out[0] *= f;
  out[1] *= f;
  out[2] *= f;
}

// Canopées : size, largeur d'un bosquet en cases ; relief, force de la lumière qui le modèle ; gap, ombre entre deux bosquets
const CANOPY = {
  [TERRAIN.FOREST]: { size: 3.6, relief: 0.055, gap: 0.11 },
  [TERRAIN.JUNGLE]: { size: 4.6, relief: 0.06, gap: 0.09 },
  [TERRAIN.TAIGA]: { size: 2.7, relief: 0.05, gap: 0.11 },
};
const tree = { edge: 0, tone: 0, light: 0 };

/**
 * Clairière de la taïga froide sur une case de température t : 0 aucune, 1 lichen, 2 mare. L'hiver la couvre de neige
 * (render/snow-texture.js) : aucun blanc n'y est peint hors saison, il passerait pour un voile de brume.
 */
export function readTaigaGlade(x, y, t) {
  if (t >= 0.26) return 0;
  // Plus rares en approchant des bois tempérés, sans quoi leur limite se lirait comme un trait
  const need = 0.735 + 0.15 * smoothstep(0.22, 0.26, t);
  if (patches(x, y, 7.5, 2) + (hash01(x, y) - 0.5) * 0.03 <= need) return 0;
  return patches(x, y, 4.5, 80) > 0.7 ? 2 : 1;
}

// Bosquets nuancés un à un, sombres entre eux ; broad et grain : nuance lente du massif et grain de la case, centrés sur 0
function drawCanopy(out, tid, x, y, t, broad, grain) {
  const { size, relief, gap } = CANOPY[tid];
  readCanopy(tree, x, y, size);
  // Futaie tantôt dense et lisse, tantôt découpée : vus de loin, les bosquets ne forment pas un semis régulier
  const massif = patches(x, y, 11, 10);
  const cut = 0.35 + 0.85 * smoothstep(0.3, 0.7, massif);
  scale(out, 0.965 + cut * (relief * tree.light - gap * smoothstep(0.4, 0.8, tree.edge) + (tree.tone - 0.5) * 0.13)
    + (massif - 0.5) * 0.07 + broad * 0.14 + grain * 0.05);
  if (tid === TERRAIN.FOREST) {
    mix(out, GLADE, smoothstep(0.74, 0.82, patches(x, y, 8, 1)) * 0.55);
  } else if (tid === TERRAIN.JUNGLE) {
    if (tree.tone > 0.8 && tree.edge < 0.4 && massif > 0.62) mix(out, EMERGENT, 0.35);
  } else {
    mix(out, COLD_WOODS, smoothstep(0.26, 0.08, t) * 0.25);
    const glade = readTaigaGlade(x, y, t);
    if (glade > 0) mix(out, LICHEN_GLADE, 0.5 + 0.3 * (tree.tone - 0.5));
    if (glade === 2) mix(out, GLADE_POOL, 0.8);
  }
}

/**
 * Teinte d'une case de terre. out : tampon [r, g, b] pré-rempli avec la couleur de relief du terrain ;
 * t : température ; m : rang d'humidité. Le dessin reste peu contrasté d'une case à l'autre, pour laisser lire pays et noms.
 */
export function tintLandRelief(out, tid, x, y, e, t, m) {
  const grain = hash01(x, y) - 0.5;
  const broad = patches(x, y, 24, 0) - 0.5;

  if (VEGETATED[tid]) {
    mix(out, DRY, Math.min(0.2, Math.max(0, (0.45 - m) * 0.5)));
    mix(out, COLD, Math.min(0.32, Math.max(0, (0.32 - t) * 0.9)));
  }

  switch (tid) {
    case TERRAIN.FOREST:
    case TERRAIN.JUNGLE:
    case TERRAIN.TAIGA:
      drawCanopy(out, tid, x, y, t, broad, grain);
      break;
    case TERRAIN.MARSH:
      // Mares de quelques cases, étirées dans le sens de la plaine
      scale(out, 0.99 + broad * 0.12 + grain * 0.06);
      mix(out, POOL, smoothstep(0.66, 0.69, patches(x * 0.75, y * 1.4, 3.4, 3)) * 0.7);
      break;
    case TERRAIN.DESERT: {
      // Dunes qui suivent le relief et s'effacent par endroits
      const dunes = 0.35 + 0.65 * smoothstep(0.25, 0.6, patches(x, y, 20, 4));
      scale(out, 0.965 + 0.055 * dunes * DMath.sin(x * 0.62 + y * 0.27 + e * 140) + broad * 0.05 + grain * 0.025);
      break;
    }
    case TERRAIN.GLACIER: {
      // Rares crevasses : lignes de niveau d'une tache lente, gardées par endroits
      const isCrevasse = Math.abs(patches(x, y * 1.5, 16, 5) - 0.5) < 0.014 && patches(x, y, 18, 6) > 0.5;
      scale(out, (isCrevasse ? 0.93 : 1) + broad * 0.05 + grain * 0.02);
      break;
    }
    case TERRAIN.TUNDRA: {
      // Lichens et tourbières basses, brunes pour ne pas passer pour des eaux
      scale(out, 1 + broad * 0.08 + grain * 0.045);
      mix(out, LICHEN, smoothstep(0.52, 0.72, patches(x, y * 1.5, 9, 7)) * 0.26);
      const bog = patches(x * 0.85, y * 1.3, 5.5, 8) + grain * 0.04;
      if (bog > 0.73) mix(out, bog > 0.82 ? PEAT : MOSS, bog > 0.82 ? 0.7 : 0.42);
      break;
    }
    case TERRAIN.HIGHLANDS:
    case TERRAIN.MOUNTAIN: {
      const snowLine = tid === TERRAIN.MOUNTAIN ? 0.22 : 0.12;
      const snow = smoothstep(snowLine, snowLine - 0.16, t);
      // Collines humides couvertes de prairies (tempéré) ou de forêt dense (tropiques), collines arides laissées à nu
      const wet = smoothstep(0.35, 0.8, m);
      if (tid === TERRAIN.HIGHLANDS && t > 0.12 && t < 0.62) mix(out, HILL_GREEN, m * 0.5);
      else if (t >= 0.62 && tid !== TERRAIN.PEAK) mix(out, RAINFOREST_HILL, wet * (tid === TERRAIN.HIGHLANDS ? 0.62 : 0.32));
      if (snow > 0) mix(out, SNOW, snow * (0.7 + 0.25 * clamp01(patches(x, y, 7, 9) + grain * 0.3)));
      else if (t > 0.5) mix(out, ARID_ROCK, Math.min(0.3, (t - 0.5) * 0.9) * (1 - wet));
      scale(out, 0.995 + broad * 0.06 + grain * 0.035);
      break;
    }
    default:
      scale(out, 1 + broad * 0.08 + grain * 0.035);
  }
}

// Mers polaires plus grises, hauts-fonds tropicaux légèrement turquoise
// Couleur de fond d'une mer selon sa profondeur (mètres) : plateau clair, talus qui s'assombrit vite, large au ton de la page
const SEA_DEPTH_RAMP = [
  [0, [39, 71, 100]], [150, [35, 64, 92]], [400, [31, 57, 83]], [1200, [27, 50, 74]],
  [2400, [24, 44, 67]], [3200, [23, 41, 64]], [5000, [23, 41, 64]], [8000, [19, 34, 54]],
];

export function seaDepthColor(out, depth) {
  for (let i = 1; i < SEA_DEPTH_RAMP.length; i++) {
    const [d1, c1] = SEA_DEPTH_RAMP[i];
    if (depth > d1 && i < SEA_DEPTH_RAMP.length - 1) continue;
    const [d0, c0] = SEA_DEPTH_RAMP[i - 1];
    const k = clamp01((depth - d0) / (d1 - d0));
    out[0] = c0[0] + (c1[0] - c0[0]) * k;
    out[1] = c0[1] + (c1[1] - c0[1]) * k;
    out[2] = c0[2] + (c1[2] - c0[2]) * k;
    return out;
  }
  return out;
}

// Mers froides ternies près des côtes, hauts-fonds tropicaux turquoise (seulement sur le plateau) ;
// le large garde le ton de la page, sans quoi le fondu des bords dessinerait un cadre dans les mers polaires
export function tintSeaRelief(out, t, depth) {
  const coastal = 1 - smoothstep(300, 2400, depth);
  mix(out, COLD_SEA, Math.min(0.45, Math.max(0, (0.25 - t) * 1.6)) * coastal);
  if (depth < 400 && t > 0.72) {
    mix(out, WARM_SHALLOWS, clamp01((t - 0.72) * 1.2) * 0.35 * (1 - depth / 400));
  }
}

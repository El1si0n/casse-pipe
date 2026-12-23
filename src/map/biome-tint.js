/**
 * Rôle : Teinte de relief par pixel selon le biome et le climat (aridité, froid, neige, canopée, dunes, mares) et des mers selon leur profondeur et leur température.
 * Exports : tintLandRelief, seaDepthColor, tintSeaRelief.
 * Dépendances : src/config/terrain.js, src/core/noise.js, det-math.js.
 */

import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { clamp01, smoothstep } from '../core/noise.js';

const DRY = [160, 146, 98];
const COLD = [124, 132, 134];
const SNOW = [228, 234, 240];
const ARID_ROCK = [150, 128, 100];
const POOL = [58, 94, 108];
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

// out : tampon [r, g, b] pré-rempli avec la couleur de relief du terrain ; t : température ; m : rang d'humidité
export function tintLandRelief(out, tid, x, y, e, t, m) {
  const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const grain = (h & 255) / 255;

  if (VEGETATED[tid]) {
    mix(out, DRY, Math.min(0.2, Math.max(0, (0.45 - m) * 0.5)));
    mix(out, COLD, Math.min(0.32, Math.max(0, (0.32 - t) * 0.9)));
  }

  switch (tid) {
    case TERRAIN.FOREST:
    case TERRAIN.JUNGLE:
    case TERRAIN.TAIGA:
      // Canopée : grain d'arbres et touffes plus sombres
      scale(out, (((h >>> 9) & 3) === 0 ? 0.86 : 1) * (0.9 + grain * 0.16));
      if (tid === TERRAIN.TAIGA) mix(out, SNOW, smoothstep(0.26, 0.08, t) * 0.35 * (grain > 0.6 ? 1 : 0.4));
      break;
    case TERRAIN.MARSH:
      if ((h & 15) < 3) mix(out, POOL, 0.7);
      else scale(out, 0.94 + grain * 0.1);
      break;
    case TERRAIN.DESERT:
      scale(out, 0.95 + 0.06 * DMath.sin(x * 0.62 + y * 0.27 + e * 140) + grain * 0.03);
      break;
    case TERRAIN.GLACIER:
      scale(out, (h & 31) === 0 ? 0.9 : 0.98 + grain * 0.04);
      break;
    case TERRAIN.TUNDRA:
      mix(out, SNOW, smoothstep(0.16, 0.06, t) * 0.4 * grain);
      break;
    case TERRAIN.HIGHLANDS:
    case TERRAIN.MOUNTAIN: {
      const snowLine = tid === TERRAIN.MOUNTAIN ? 0.22 : 0.12;
      const snow = smoothstep(snowLine, snowLine - 0.16, t);
      // Collines humides couvertes de prairies (tempéré) ou de forêt dense (tropiques), collines arides laissées à nu
      const wet = smoothstep(0.35, 0.8, m);
      if (tid === TERRAIN.HIGHLANDS && t > 0.12 && t < 0.62) mix(out, HILL_GREEN, m * 0.5);
      else if (t >= 0.62 && tid !== TERRAIN.PEAK) mix(out, RAINFOREST_HILL, wet * (tid === TERRAIN.HIGHLANDS ? 0.62 : 0.32));
      if (snow > 0) mix(out, SNOW, snow * (0.7 + grain * 0.25));
      else if (t > 0.5) mix(out, ARID_ROCK, Math.min(0.3, (t - 0.5) * 0.9) * (1 - wet));
      scale(out, 0.97 + grain * 0.05);
      break;
    }
    default:
      scale(out, 0.975 + grain * 0.05);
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

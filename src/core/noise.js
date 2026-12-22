/**
 * Rôle : PRNG déterministe, bruit Simplex 2D fractal et utilitaires mathématiques purs.
 * Exports : hashSeed, createRng, createNoise2D, fbm, ridgedFbm, clamp01, smoothstep, randomSeedString.
 * Dépendances : src/config/constants.js (SEED_WORDS).
 */

import { SEED_WORDS } from '../config/constants.js';

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function randomSeedString(words = SEED_WORDS) {
  const num = 100 + Math.floor(Math.random() * 900);
  const word = words[Math.floor(Math.random() * words.length)];
  return `${word}-${num}`;
}

export function hashSeed(input) {
  const str = String(input || 'FRONT');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

const GRAD2 = new Int8Array([
  1, 1, -1, 1, 1, -1, -1, -1,
  1, 0, -1, 0, 1, 0, -1, 0,
  0, 1, 0, -1, 0, 1, 0, -1,
]);

export function createNoise2D(seed) {
  const rng = createRng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }

  const perm = new Uint8Array(512);
  // Gradient de chaque entrée de la permutation, rangé d'avance : une seule lecture par sommet du simplexe
  const gradX = new Float64Array(512);
  const gradY = new Float64Array(512);
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    const g = (perm[i] % 12) * 2;
    gradX[i] = GRAD2[g];
    gradY[i] = GRAD2[g + 1];
  }

  return function noise2D(xin, yin) {
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;

    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);

    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    const ii = i & 255;
    const jj = j & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      t0 *= t0;
      const g = ii + perm[jj];
      n0 = t0 * t0 * (gradX[g] * x0 + gradY[g] * y0);
    }

    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      t1 *= t1;
      const g = ii + i1 + perm[jj + j1];
      n1 = t1 * t1 * (gradX[g] * x1 + gradY[g] * y1);
    }

    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      t2 *= t2;
      const g = ii + 1 + perm[jj + 1];
      n2 = t2 * t2 * (gradX[g] * x2 + gradY[g] * y2);
    }

    return 70 * (n0 + n1 + n2);
  };
}

export function fbm(noise2D, x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2D(x * freq, y * freq);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

export function ridgedFbm(noise2D, x, y, octaves = 4, lacunarity = 2.05, gain = 0.52) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1.0 - Math.abs(noise2D(x * freq, y * freq));
    sum += amp * (n * n);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

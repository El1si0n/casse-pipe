/**
 * Rôle : Outils de dessin en pixels des cartes de modes : grille à basse définition, bruit, palettes, chiffres, drapeau, étincelles et nuages.
 * Exports : PixelGrid, Sparks, packColor, FIRE, IVORY, PALETTES, mix, hash, valueNoise, valueFbm, bayer, textWidth, writeText, drawFlag, drawClouds.
 * Dépendances : src/core/format.js (packRGBA), src/core/noise.js (clamp01).
 */

import { packRGBA } from '../core/format.js';
import { clamp01 } from '../core/noise.js';

export const IVORY = [245, 245, 247];
export const FIRE = [[255, 244, 200], [255, 214, 90], [255, 159, 10], [255, 69, 58], [120, 30, 30]];

// Teinte du pays et liseré, comme sur la carte
export const PALETTES = {
  blue: { fill: [10, 132, 255], border: [108, 204, 255] },
  red: { fill: [236, 56, 48], border: [255, 138, 128] },
  violet: { fill: [175, 130, 255], border: [212, 184, 255] },
  cyan: { fill: [64, 200, 224], border: [142, 228, 242] },
  indigo: { fill: [125, 148, 255], border: [180, 194, 255] },
  amber: { fill: [255, 179, 64], border: [255, 214, 138] },
  coral: { fill: [255, 105, 97], border: [255, 165, 158] },
  rose: { fill: [255, 118, 168], border: [255, 178, 206] },
  tribe: { fill: [138, 146, 158], border: [178, 186, 198] },
};

export function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Couleur opaque en un seul entier, pour écrire une case d'un coup dans PixelGrid.pixels. */
export const packColor = ([r, g, b]) => packRGBA(r, g, b, 255);

/** Valeur de 0 à 1 propre à une case, toujours la même. */
export function hash(x, y = 0, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let u = x - xi;
  let v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function valueFbm(x, y, seed = 0) {
  return valueNoise(x, y, seed) * 0.53
    + valueNoise(x * 2.1, y * 2.1, seed + 7) * 0.3
    + valueNoise(x * 4.3, y * 4.3, seed + 13) * 0.17;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Seuil de tramage ordonné. */
export function bayer(x, y) {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** Canvas à basse définition. marginX et marginY décalent l'origine, pour dessiner autour du bouton. */
export class PixelGrid {
  constructor(canvas, width, height, marginX = 0, marginY = 0) {
    canvas.width = width;
    canvas.height = height;
    this.width = width;
    this.height = height;
    this.marginX = marginX;
    this.marginY = marginY;
    this.ctx = canvas.getContext('2d');
    this.image = this.ctx.createImageData(width, height);
    this.data = this.image.data;
    this.pixels = new Uint32Array(this.data.buffer);
  }

  clear() {
    this.data.fill(0);
  }

  set(px, py, color, alpha = 1) {
    const x = Math.floor(px) + this.marginX;
    const y = Math.floor(py) + this.marginY;
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const i = (y * this.width + x) * 4;
    const d = this.data;
    if (alpha >= 1) {
      d[i] = color[0];
      d[i + 1] = color[1];
      d[i + 2] = color[2];
      d[i + 3] = 255;
      return;
    }
    const below = (d[i + 3] / 255) * (1 - alpha);
    const total = alpha + below;
    for (let k = 0; k < 3; k++) d[i + k] = (color[k] * alpha + d[i + k] * below) / total;
    d[i + 3] = total * 255;
  }

  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }

  flush() {
    this.ctx.putImageData(this.image, 0, 0);
  }
}

const GLYPHS = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  K: ['101', '110', '100', '110', '101'],
  '?': ['110', '001', '010', '000', '010'],
  '.': ['0', '0', '0', '0', '1'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
};
const TEXT_SHADE = [8, 12, 20];

export function textWidth(text) {
  let width = -1;
  for (const char of text) width += GLYPHS[char][0].length + 1;
  return width;
}

function eachTextPixel(text, visit) {
  let left = 0;
  for (const char of text) {
    const rows = GLYPHS[char];
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '1') visit(left + i, j);
    });
    left += rows[0].length + 1;
  }
}

export function writeText(grid, px, py, text, color, { alpha = 1, isShaded = true } = {}) {
  const x = Math.floor(px);
  const y = Math.floor(py);
  if (isShaded) {
    eachTextPixel(text, (i, j) => {
      grid.set(x + i + 1, y + j + 1, TEXT_SHADE, alpha * 0.75);
      grid.set(x + i, y + j + 1, TEXT_SHADE, alpha * 0.6);
    });
  }
  eachTextPixel(text, (i, j) => grid.set(x + i, y + j, color, alpha));
}

// Les deux images du drapeau des capitales (src/render/hud-canvas.js)
const FLAG_FRAMES = [
  { main: [[1, -5], [2, -5], [2, -4], [3, -4]], tip: [[3, -5], [4, -4], [1, -3], [2, -3]] },
  { main: [[1, -5], [2, -4], [3, -4], [1, -3], [2, -3]], tip: [[2, -5], [3, -3], [4, -3]] },
];
const FLAG_POLE = [229, 231, 235];

export function drawFlag(grid, x, y, palette, time) {
  const frame = FLAG_FRAMES[Math.floor(time / 0.36) % 2];
  const shade = mix([0, 0, 0], palette.fill, 0.8);
  for (let i = 1; i < 6; i++) grid.set(x, y - i, FLAG_POLE);
  for (const [i, j] of frame.tip) grid.set(x + i, y + j, shade);
  for (const [i, j] of frame.main) grid.set(x + i, y + j, palette.fill);
  grid.set(x + 1, y - 4, palette.border);
  grid.set(x, y, palette.border);
}

/** Particules du calque qui dépasse du bouton. glyph : un caractère à la place d'un point ; unit : échelle des vitesses (UNIT de mode-art.js). */
export class Sparks {
  constructor(unit = 1) {
    this.unit = unit;
    this.list = [];
  }

  add(particle) {
    if (this.list.length >= 160) return;
    const p = { vx: 0, vy: 0, gravity: 0, life: 1, age: 0, ...particle };
    for (const key of ['vx', 'vy', 'gravity']) p[key] *= this.unit;
    this.list.push(p);
  }

  /** floor : rien ne se dessine plus bas, pour ne jamais passer sur le texte. */
  step(grid, dt, floor) {
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    for (const p of this.list) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > floor) continue;
      const progress = p.age / p.life;
      if (p.glyph) {
        writeText(grid, p.x + Math.sin(p.age * 2 + p.x) * 0.8, p.y, p.glyph, p.colors[0], { alpha: clamp01((1 - progress) * 2) });
        continue;
      }
      const color = p.colors[Math.min(p.colors.length - 1, Math.floor(progress * p.colors.length))];
      grid.set(p.x, p.y, color, clamp01((1 - progress) * 2.5));
      if (p.isBig && progress < 0.6) grid.rect(p.x, p.y, 2, 2, color);
    }
  }
}

const CLOUD_TONES = [[84, 108, 142], [122, 146, 178], [168, 188, 212], [214, 226, 239], [248, 251, 255]].map(packColor);

/** Tapis de boules ombrées, celles du bas devant. sizeAt(x, y) de 0 à 1 gonfle ou efface chaque boule ; maxY : dernière ligne peinte. */
export function drawClouds(grid, { left, top, right, bottom }, { time, speed, scale, seed, sizeAt, maxY = Infinity }) {
  const { pixels, width, marginX, marginY } = grid;
  const lastX = width - marginX - 1;
  const lastY = Math.min(grid.height - marginY - 1, maxY);
  const stepX = 8.5 * scale;
  const stepY = 6 * scale;
  const drift = time * speed;
  const lastRow = bottom / stepY + 2;
  const lastCol = (right + drift) / stepX + 2;
  for (let j = Math.floor(top / stepY) - 2; j <= lastRow; j++) {
    for (let i = Math.floor((left + drift) / stepX) - 2; i <= lastCol; i++) {
      const cx = (i + hash(i, j, seed)) * stepX - drift;
      const cy = (j + hash(i, j, seed + 1) * 0.8) * stepY + Math.sin(time * 0.9 + i * 2 + j) * 0.5;
      const r = (5.4 + hash(i, j, seed + 2) * 4.4) * scale * clamp01(sizeAt(cx, cy));
      if (r < 1.4) continue;
      const x0 = Math.max(-marginX, Math.floor(cx - r));
      const x1 = Math.min(lastX, cx + r);
      const y1 = Math.min(lastY, cy + r);
      for (let y = Math.max(-marginY, Math.floor(cy - r)); y <= y1; y++) {
        const ny = (y + 0.5 - cy) / r;
        const row = (y + marginY) * width + marginX;
        for (let x = x0; x <= x1; x++) {
          const nx = (x + 0.5 - cx) / r;
          const d = nx * nx + ny * ny;
          if (d > 1) continue;
          const light = 0.6 - nx * 0.2 - ny * 0.5 - (d > 0.8 && ny > -0.2 ? 0.12 : 0);
          pixels[row + x] = CLOUD_TONES[Math.max(0, Math.min(4, Math.floor(light * 4 + bayer(x, y) * 0.8)))];
        }
      }
    }
  }
}

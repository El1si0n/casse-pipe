/**
 * Rôle : Morceau de carte du jeu en miniature pour les cartes de modes : relief, pays et liserés, et ce qui s'y déplace (colonnes, bateaux, étendards).
 * Exports : bakeMap, bakeTints, drawMap, drawColumn, drawBoat, drawBanner, drawPill, curvePoint.
 * Dépendances : src/core/noise.js (clamp01), src/ui/mode-pixels.js.
 */

import { clamp01 } from '../core/noise.js';
import { IVORY, hash, mix, packColor, textWidth, valueFbm, writeText } from './mode-pixels.js';

const GROUND = {
  deep: [23, 41, 64],
  shallow: [38, 78, 118],
  beach: [128, 130, 98],
  plain: [100, 138, 86],
  forest: [48, 84, 58],
  steppe: [150, 146, 92],
  high: [128, 108, 78],
  snow: [232, 235, 240],
};

function groundColor(x, y, height, seed) {
  if (height < 0.05) return GROUND.beach;
  if (height > 0.74) return GROUND.snow;
  if (height > 0.56) return GROUND.high;
  if (valueFbm(x / 11 + 40, y / 11, seed + 31) > 0.55) {
    const isTree = (x + (y >> 1)) % 2 === 0 && y % 2;
    return isTree ? mix(GROUND.forest, [20, 44, 36], 0.4) : GROUND.forest;
  }
  return valueFbm(x / 19, y / 19 + 90, seed + 77) > 0.57 ? GROUND.steppe : GROUND.plain;
}

/** shape(x, y) donne la hauteur moyenne : au-dessus de 0, la terre ; en dessous, la mer. */
export function bakeMap(width, height, seed, shape) {
  const land = new Uint8Array(width * height);
  const colors = new Array(width * height);
  const heightAt = (x, y) => shape(x, y) + (valueFbm(x / 17, y / 17, seed) - 0.5) * 1.05;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const h = heightAt(x, y);
      if (h <= 0) {
        colors[i] = mix(GROUND.shallow, GROUND.deep, clamp01(-h * 5.5));
        continue;
      }
      land[i] = 1;
      const slope = (heightAt(x + 1, y + 1) - heightAt(x - 1, y - 1)) * 1.5;
      const lit = slope > 0
        ? mix(groundColor(x, y, h, seed), [255, 250, 225], Math.min(0.3, slope))
        : mix(groundColor(x, y, h, seed), [10, 18, 30], Math.min(0.38, -slope));
      colors[i] = mix(lit, [128, 128, 128], (hash(x, y, seed) - 0.5) * 0.12 + 0.03);
    }
  }
  return { width, height, land, colors };
}

/** Couleurs de la carte prêtes à copier : une image par pays (0 pour aucun) et la teinte de son liseré. */
export function bakeTints({ land, colors }, palettes, tint = 0.36) {
  const plain = Uint32Array.from(colors, packColor);
  const fills = palettes.map((palette) => (palette
    ? Uint32Array.from(colors, (color, i) => (land[i] ? packColor(mix(color, palette.fill, tint)) : plain[i]))
    : plain));
  return { fills, borders: palettes.map((palette) => (palette ? packColor(palette.border) : 0)) };
}

/** owners : numéro du pays de chaque case, 0 pour la mer. */
export function drawMap({ pixels, width, height }, { fills, borders }, owners) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const owner = owners[i];
      const isEdge = owner > 0 && ((x > 0 && owners[i - 1] !== owner) || (x < width - 1 && owners[i + 1] !== owner)
        || (y > 0 && owners[i - width] !== owner) || (y < height - 1 && owners[i + width] !== owner));
      pixels[i] = isEdge ? borders[owner] : fills[owner][i];
    }
  }
}

/** Colonne en marche de from vers to, comme les contingents. progress : place de la tête, de 0 à 1. */
export function drawColumn(grid, from, to, progress, palette, length = 5) {
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const ux = (to[0] - from[0]) / distance;
  const uy = (to[1] - from[1]) / distance;
  for (let k = 0; k < length; k++) {
    const along = progress * distance - k * 1.5;
    if (along < 0 || along > distance) continue;
    const sway = Math.sin(k * 1.9 + progress * 26) * 0.8;
    const color = k === 0 ? IVORY : k % 2 ? palette.border : palette.fill;
    grid.set(from[0] + ux * along - uy * sway, from[1] + uy * along + ux * sway, color);
  }
}

/** Navire et son sillage, cap au sud (direction 1) ou au nord (-1). */
export function drawBoat(grid, x, y, direction, palette) {
  const side = mix(palette.fill, [0, 0, 0], 0.3);
  for (let k = 1; k < 4; k++) grid.set(x, y - direction * (k + 1), [190, 220, 244], 0.5 - k * 0.12);
  grid.set(x, y + direction, IVORY);
  grid.set(x, y, palette.fill);
  grid.set(x - 1, y, side);
  grid.set(x + 1, y, side);
  grid.set(x, y - direction, palette.border);
}

const BANNER_W = 7;
const BANNER_H = 5;

/** Étendard à queue d'aronde qui flotte au bout d'une hampe. direction : côté où il se déploie. */
export function drawBanner(grid, x, baseY, poleHeight, palette, time, direction) {
  for (let j = 0; j <= poleHeight; j++) grid.set(x, baseY - j, j === poleHeight ? [255, 214, 90] : [196, 178, 150]);
  const middle = (BANNER_H - 1) / 2;
  for (let i = 1; i <= BANNER_W; i++) {
    const wave = Math.sin(time * 5 - i * 0.75);
    const dy = Math.round(wave * 0.9 * (i / BANNER_W + 0.2));
    for (let j = 0; j < BANNER_H; j++) {
      if (i > BANNER_W - 2 && Math.abs(j - middle) < 1 - (BANNER_W - i)) continue;
      const color = Math.abs(j - middle) < 0.6 ? palette.border : palette.fill;
      const light = wave > 0 ? [255, 255, 255] : [0, 0, 10];
      grid.set(x + i * direction, baseY - poleHeight + 1 + j + dy, mix(color, light, Math.abs(wave) * 0.22));
    }
  }
}

/** Pastille de front, centrée sur centerX. */
export function drawPill(grid, centerX, top, text, color) {
  const width = textWidth(text) + 6;
  const x = Math.round(centerX - width / 2);
  const y = Math.round(top);
  for (let j = 0; j < 9; j++) {
    for (let i = 0; i < width; i++) {
      const isCorner = (i === 0 || i === width - 1) && (j === 0 || j === 8);
      if (!isCorner) grid.set(x + i, y + j, [10, 13, 20], 0.86);
    }
  }
  writeText(grid, x + 3, y + 2, text, color, { isShaded: false });
}

/** Point d'une courbe de Bézier quadratique. */
export function curvePoint(a, b, c, t) {
  const u = 1 - t;
  return [u * u * a[0] + 2 * t * u * b[0] + t * t * c[0], u * u * a[1] + 2 * t * u * b[1] + t * t * c[1]];
}

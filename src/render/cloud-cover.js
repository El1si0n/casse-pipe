/**
 * Rôle : Nappe de nuages sans fin du brouillard de guerre, faite des mêmes nuages que le chargement : posée sur la carte, elle grandit avec elle, et des nuages plus petits s'y découvrent de près.
 * Exports : CloudCover.
 * Dépendances : src/render/fog-textures.js.
 */

import { getFogAssets } from './fog-textures.js';

const TILE = 1536;
// Couches du fond vers l'oeil. span : largeur du motif en cases ; drift : dérive en cases par milliseconde ;
// from, to : zooms entre lesquels la couche se découvre (sans eux, toujours là). Les grands nuages restent dessous à
// tous les zooms ; les largeurs et dérives différentes empêchent de voir un motif se répéter
const LAYERS = [
  { tile: 'bed', span: 2100, drift: [0.0022, 0.0005] },
  { tile: 'wisps', span: 2100, drift: [0.004, -0.0007] },
  { tile: 'puffs', span: 560, drift: [0.0036, 0.0008], alpha: 0.85, from: 1, to: 3.4 },
  { tile: 'puffs', span: 230, drift: [0.0062, -0.0009], alpha: 0.7, from: 2, to: 5 },
];

// Places des nuages dans le motif : [x, y, hauteur, allongement, image], en part du motif
const BODIES = [
  [0.09, 0.08, 0.33, 2.1, 0], [0.38, 0.05, 0.28, 2.3, 1], [0.63, 0.11, 0.35, 2.0, 0], [0.9, 0.04, 0.29, 2.25, 1],
  [0.22, 0.28, 0.36, 2.0, 1], [0.5, 0.32, 0.3, 2.3, 0], [0.8, 0.26, 0.34, 2.1, 1], [0.03, 0.42, 0.29, 2.2, 0],
  [0.32, 0.51, 0.32, 2.2, 0], [0.64, 0.49, 0.36, 2.0, 1], [0.93, 0.54, 0.31, 2.2, 0], [0.13, 0.66, 0.35, 2.05, 1],
  [0.45, 0.72, 0.29, 2.3, 1], [0.74, 0.74, 0.34, 2.1, 0], [0.28, 0.88, 0.33, 2.15, 0], [0.58, 0.91, 0.3, 2.25, 1], [0.97, 0.82, 0.32, 2.1, 1],
];
const WISPS = [
  [0.18, 0.15, 0.27, 2.5, 0], [0.55, 0.2, 0.23, 2.6, 1], [0.86, 0.13, 0.25, 2.5, 0], [0.07, 0.33, 0.22, 2.6, 1], [0.41, 0.42, 0.28, 2.4, 0],
  [0.76, 0.4, 0.24, 2.6, 1], [0.2, 0.58, 0.25, 2.5, 1], [0.57, 0.62, 0.23, 2.6, 0], [0.9, 0.68, 0.27, 2.4, 1], [0.36, 0.8, 0.24, 2.6, 0], [0.7, 0.88, 0.26, 2.5, 1],
];

function makeTile() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  return canvas;
}

// Chaque nuage est posé aussi de l'autre côté des bords : le motif se répète sans couture
function scatter(ctx, sprites, places, alpha) {
  ctx.globalAlpha = alpha;
  for (const [px, py, size, aspect, sprite] of places) {
    const h = size * TILE;
    const w = h * aspect;
    for (let ox = -TILE; ox <= TILE; ox += TILE) {
      for (let oy = -TILE; oy <= TILE; oy += TILE) {
        ctx.drawImage(sprites[sprite], px * TILE + ox - w / 2, py * TILE + oy - h / 2, w, h);
      }
    }
  }
}

function buildBed() {
  const { coreTile, under, bodies } = getFogAssets();
  const canvas = makeTile();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d3deea';
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = ctx.createPattern(coreTile, 'repeat');
  ctx.globalAlpha = 0.7;
  ctx.setTransform(TILE / coreTile.width / 2, 0, 0, TILE / coreTile.height / 3, 0, 0);
  ctx.fillRect(0, 0, coreTile.width * 2, coreTile.height * 3);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  scatter(ctx, [under, under], BODIES.map(([x, y, ...rest]) => [x + 0.04, y + 0.08, ...rest]), 0.8);
  scatter(ctx, bodies, BODIES, 0.62);
  return canvas;
}

function buildWisps() {
  const canvas = makeTile();
  scatter(canvas.getContext('2d'), getFogAssets().wisps, WISPS, 0.8);
  return canvas;
}

// Nuages détachés, chacun sur son ombre, sans fond : ils passent devant les grands
function buildPuffs() {
  const { under, bodies } = getFogAssets();
  const canvas = makeTile();
  const ctx = canvas.getContext('2d');
  for (const [x, y, ...rest] of BODIES) {
    scatter(ctx, [under, under], [[x + 0.03, y + 0.07, ...rest]], 0.75);
    scatter(ctx, bodies, [[x, y, ...rest]], 0.8);
  }
  return canvas;
}

export class CloudCover {
  constructor() {
    this.tiles = null;
  }

  /** Remplit ctx de nuages. scale : pixels de ctx par pixel d'écran ; clock : temps de dérive, en millisecondes. */
  draw(ctx, viewWidth, viewHeight, scale, camera, clock) {
    if (!this.tiles) this.tiles = { bed: buildBed(), wisps: buildWisps(), puffs: buildPuffs() };
    for (const { tile, span, drift, alpha = 1, from, to } of LAYERS) {
      const t = from ? Math.max(0, Math.min(1, (camera.zoom - from) / (to - from))) : 1;
      if (t === 0) continue;
      const size = span * camera.zoom;
      const k = size / TILE;
      const wrap = (v) => (((v % size) + size) % size) - size;
      const x = wrap(viewWidth / 2 + (clock * drift[0] - camera.x) * camera.zoom);
      const y = wrap(viewHeight / 2 + (clock * drift[1] - camera.y) * camera.zoom);
      ctx.save();
      ctx.globalAlpha = alpha * t * t * (3 - 2 * t);
      ctx.imageSmoothingEnabled = true;
      ctx.setTransform(scale * k, 0, 0, scale * k, x * scale, y * scale);
      ctx.fillStyle = ctx.createPattern(this.tiles[tile], 'repeat');
      ctx.fillRect(0, 0, (viewWidth + size) / k, (viewHeight + size) / k);
      ctx.restore();
    }
  }
}

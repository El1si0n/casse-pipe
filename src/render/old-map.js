/**
 * Rôle : Vieille carte montrée dans le menu et pendant le choix de la capitale (réglage « Carte de départ ») : contour des terres seul, ni relief ni pays, sur la mer telle qu'elle est.
 * Exports : OldMap.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/core/noise.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { packRGBA } from '../core/format.js';
import { createNoise2D, hashSeed } from '../core/noise.js';

const LAND = [74, 69, 60];
const COAST = [206, 192, 160];
const HOLD_MS = 700; // le temps que le nuage, s'il y en a un, couvre le reste du monde
const FADE_MS = 900;
const VEIL_MS = 250;

const isSea = (tid) => tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER || tid === TERRAIN.SEA_ICE;

// Mer assez large pour figurer sur la carte : tout bras plus étroit que 3 cases (embouchures, fleuves) est rendu à la terre
function openSea({ width, height, terrain }) {
  const sea = new Uint8Array(width * height);
  const wet = new Uint8Array(width * height);
  for (let i = 0; i < wet.length; i++) wet[i] = isSea(terrain[i]) ? 1 : 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const a = i - width;
      const b = i + width;
      if (!(wet[i] & wet[i - 1] & wet[i + 1] & wet[a] & wet[a - 1] & wet[a + 1] & wet[b] & wet[b - 1] & wet[b + 1])) continue;
      sea[i] = sea[i - 1] = sea[i + 1] = 1;
      sea[a] = sea[a - 1] = sea[a + 1] = 1;
      sea[b] = sea[b - 1] = sea[b + 1] = 1;
    }
  }
  return sea;
}

// Terres seules, opaques et cernées d'un trait ; la mer reste transparente et laisse voir la vraie
function drawLands(map, canvas) {
  const { width, height } = map;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const px = new Uint32Array(img.data.buffer);
  const sea = openSea(map);
  const noise = createNoise2D(hashSeed(`${map.seed}:papier`));
  // Papier inégal : seize teintes, choisies par un bruit lent
  const tones = Uint32Array.from({ length: 16 }, (_, i) => packRGBA(...LAND.map((v) => Math.round(v * (0.93 + (i / 15) * 0.14))), 255));
  const coast = packRGBA(...COAST, 255);
  const isShore = (i, x, y) => (x > 0 && sea[i - 1]) || (x < width - 1 && sea[i + 1]) || (y > 0 && sea[i - width]) || (y < height - 1 && sea[i + width]);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x += 4) {
      const tone = Math.max(0, Math.min(15, Math.round((noise(x * 0.012, y * 0.012) * 0.7 + noise(x * 0.06, y * 0.06) * 0.3 + 1) * 7.5)));
      for (let k = x; k < Math.min(width, x + 4); k++) {
        const i = y * width + k;
        if (!sea[i]) px[i] = isShore(i, k, y) ? coast : tones[tone];
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export class OldMap {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.drawnMap = null; // carte dessinée dans canvas
    this.lastMap = null; // carte à l'écran à l'image précédente
    this.alpha = 0;
    this.lastAt = 0;
    this.leftAt = 0;
  }

  // Une carte neuve n'apparaît jamais sans son voile. Dans le menu, une carte montrée entière le reste : les nuages
  // du chargement la couvrent d'abord, et le voile arrive avec celle qui la remplace
  step(engine, now) {
    const { map, state } = engine.world;
    const elapsed = Math.min(100, now - this.lastAt);
    const isFresh = map !== this.lastMap;
    this.lastAt = now;
    this.lastMap = map;
    if (engine.seesOldMap) {
      this.leftAt = now;
      if (isFresh) this.alpha = 1;
      else if (state !== 'MENU') this.alpha = Math.min(1, this.alpha + elapsed / VEIL_MS);
      // Dessinée seulement si elle se voit : la carte entière que le menu va remplacer n'en a pas besoin
      if (this.alpha > 0 && map !== this.drawnMap) {
        drawLands(map, this.canvas);
        this.drawnMap = map;
      }
    } else if (isFresh) {
      this.alpha = 0;
    } else if (state === 'MENU' || now - this.leftAt > HOLD_MS) {
      this.alpha = Math.max(0, this.alpha - elapsed / FADE_MS);
    }
  }

  /** Dessinée en coordonnées d'écran dans le menu et tant que la capitale est à choisir, puis effacée en fondu. */
  draw(ctx, viewWidth, viewHeight, camera, engine, now) {
    this.step(engine, now);
    if (this.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(viewWidth * 0.5 - camera.x * camera.zoom, viewHeight * 0.5 - camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.imageSmoothingEnabled = camera.zoom < 1.8;
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();
  }
}

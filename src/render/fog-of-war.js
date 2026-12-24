/**
 * Rôle : Brouillard de guerre à l'écran : nuages sur l'inconnu, voile sur les terres explorées mais hors de vue, arrivée après le choix de la capitale, dissipation adoucie et levée finale.
 * Exports : FogOfWar.
 * Dépendances : src/render/cloud-cover.js (lit la vue du joueur, src/state/vision-store.js).
 */

import { CloudCover } from './cloud-cover.js';

const VEIL = [18, 24, 33];
const VEIL_ALPHA = 0.5;
// Les nuages, flous par nature, se composent à demi-résolution puis s'agrandissent
const SCRATCH_SCALE = 0.5;
const CLEAR_MS = 420;
// Arrivée du nuage une fois la capitale posée
const ROLL_IN_MS = 700;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Moyenne 3 × 3, deux fois : lisière douce de quelques cases
function soften(values, cols, rows) {
  const out = new Float32Array(values.length);
  for (let pass = 0; pass < 2; pass++) {
    const from = pass === 0 ? values : out.slice();
    for (let r = 0; r < rows; r++) {
      const up = Math.max(0, r - 1) * cols;
      const mid = r * cols;
      const down = Math.min(rows - 1, r + 1) * cols;
      for (let c = 0; c < cols; c++) {
        const l = Math.max(0, c - 1);
        const n = Math.min(cols - 1, c + 1);
        out[mid + c] = (from[up + l] + from[up + c] + from[up + n] + from[mid + l] + from[mid + c] + from[mid + n]
          + from[down + l] + from[down + c] + from[down + n]) / 9;
      }
    }
  }
  return out;
}

// Calque d'une valeur par cellule (0 à 1), qui glisse vers sa cible et se dessine en transparence
class SoftMask {
  constructor(cols, rows, start, toAlpha) {
    this.canvas = makeCanvas(cols, rows);
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(cols, rows);
    this.value = new Float32Array(cols * rows).fill(start);
    this.target = this.value.slice();
    this.toAlpha = toAlpha;
    this.isMoving = true;
  }

  tint(rgb) {
    const { data } = this.img;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
    }
    return this;
  }

  aim(target) {
    this.target = target;
    this.isMoving = true;
  }

  step(ease) {
    if (!this.isMoving) return;
    const { value, target, img, toAlpha } = this;
    let gap = 0;
    for (let i = 0; i < value.length; i++) {
      const d = target[i] - value[i];
      if (d !== 0) value[i] = Math.abs(d) < 0.004 ? target[i] : value[i] + d * ease;
      gap = Math.max(gap, Math.abs(d));
      img.data[i * 4 + 3] = Math.round(toAlpha(value[i]) * 255);
    }
    this.ctx.putImageData(img, 0, 0);
    this.isMoving = gap > 0;
  }
}

export class FogOfWar {
  constructor() {
    this.vision = null;
    this.clouds = new CloudCover();
    this.scratch = makeCanvas(1, 1);
    this.driftClock = 0; // les nuages s'arrêtent avec le reste du monde pendant la pause
  }

  // Nouvelle partie dans le brouillard : tout est inconnu
  open(vision, isChoosing) {
    this.vision = vision;
    this.version = -1;
    this.steppedAt = 0;
    this.clear = new SoftMask(vision.cols, vision.rows, 0, (v) => Math.min(1, v * 1.35)); // nuage percé
    this.veil = new SoftMask(vision.cols, vision.rows, 0, (v) => v * VEIL_ALPHA).tint(VEIL);
    this.strength = isChoosing ? 0 : 1;
  }

  close() {
    this.vision = null;
  }

  syncTargets() {
    const { vision } = this;
    if (vision.version === this.version) return;
    this.version = vision.version;
    const { cols, rows, explored, live, revealed } = vision;
    if (revealed) {
      this.clear.aim(new Float32Array(cols * rows).fill(1));
      this.veil.aim(new Float32Array(cols * rows));
      return;
    }
    this.clear.aim(soften(explored, cols, rows));
    this.veil.aim(soften(Float32Array.from(live, (v) => 1 - v), cols, rows));
  }

  /** Dessiné en coordonnées d'écran, par-dessus terres et unités, sous les noms. */
  draw(ctx, viewWidth, viewHeight, camera, engine, now) {
    const { vision, map, player } = engine.world;
    if (!vision) {
      this.close();
      return;
    }
    const isChoosing = engine.state === 'SPAWN' && !player.alive;
    if (vision !== this.vision) this.open(vision, isChoosing);
    const elapsed = this.steppedAt ? Math.min(100, now - this.steppedAt) : 0;
    this.steppedAt = now;
    if (!engine.paused) this.driftClock += elapsed;

    // Tant que la capitale n'est pas choisie, la carte de départ reste dégagée (relief entier, ou vieille carte)
    if (isChoosing) return;

    this.syncTargets();
    const ease = 1 - Math.exp(-elapsed / CLEAR_MS);
    this.clear.step(ease);
    this.veil.step(ease);
    this.strength = Math.min(1, this.strength + elapsed / ROLL_IN_MS);
    if (vision.revealed && !this.clear.isMoving && !this.veil.isMoving) return;
    ctx.save();
    ctx.globalAlpha = this.strength;
    this.placeMap(ctx, viewWidth, viewHeight, camera, 1, () => {
      ctx.drawImage(this.veil.canvas, 0, 0, map.width, map.height);
    });
    if (!vision.revealed || this.clear.isMoving) this.drawClouds(ctx, viewWidth, viewHeight, camera, map);
    ctx.restore();
  }

  placeMap(ctx, viewWidth, viewHeight, camera, scale, paint) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(viewWidth * 0.5 - camera.x * camera.zoom, viewHeight * 0.5 - camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.imageSmoothingEnabled = true;
    paint();
    ctx.restore();
  }

  // Le nuage couvre tout l'écran, puis se perce là où la carte est explorée
  drawClouds(ctx, viewWidth, viewHeight, camera, map) {
    const { scratch } = this;
    const w = Math.ceil(viewWidth * SCRATCH_SCALE);
    const h = Math.ceil(viewHeight * SCRATCH_SCALE);
    if (scratch.width !== w || scratch.height !== h) {
      scratch.width = w;
      scratch.height = h;
    }
    const sctx = scratch.getContext('2d');
    sctx.globalCompositeOperation = 'source-over';
    this.clouds.draw(sctx, viewWidth, viewHeight, SCRATCH_SCALE, camera, this.driftClock);
    sctx.globalCompositeOperation = 'destination-out';
    this.placeMap(sctx, viewWidth, viewHeight, camera, SCRATCH_SCALE, () => {
      sctx.drawImage(this.clear.canvas, 0, 0, map.width, map.height);
    });
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(scratch, 0, 0, viewWidth, viewHeight);
    ctx.restore();
  }
}

/**
 * Rôle : Sprites de nuages volumétriques (cache), silhouettes, matière du coeur entraînée par le banc et rendu des couches.
 * Exports : getFogAssets, CLOUD_LAYOUTS, fillSwirlingCloudCore, drawCloudLayers.
 * Dépendances : src/core/noise.js.
 */

import { createNoise2D } from '../core/noise.js';

let cachedAssets = null;
let cachedGradCtx = null;
let cachedGradH = -1;
let cachedBaseGrad = null;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleFbm2(noise, x, y) {
  return noise(x, y) * 0.72 + noise(x * 2.04 + 11.3, y * 2.04 - 6.7) * 0.28;
}

function buildCloudPlume(seed, variant) {
  const w = variant === 'groundShadow' ? 96 : 112;
  const h = variant === 'groundShadow' ? 56 : 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const nBase = createNoise2D(seed ^ 0x2f6e2b1);
  const nWarp = createNoise2D(seed ^ 0x6c8e9cf5);
  const freqX = variant === 'wisp' ? 2.0 : 1.68;
  const freqY = variant === 'wisp' ? 1.5 : 1.25;
  const warpAmp = variant === 'wisp' ? 0.44 : 0.32;

  const shadeCol =
    variant === 'groundShadow'
      ? [9, 17, 29]
      : variant === 'under'
        ? [170, 186, 204]
        : variant === 'wisp'
          ? [228, 236, 245]
          : [200, 212, 226];
  const brightCol =
    variant === 'groundShadow'
      ? [14, 24, 38]
      : variant === 'under'
        ? [228, 236, 246]
        : [253, 254, 255];

  for (let y = 0; y < h; y++) {
    const v = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const u = (x / (w - 1)) * 2 - 1;
      const nx = u * freqX;
      const ny = v * freqY;

      const wx = nWarp(nx + 1.4, ny + 4.8);
      const wy = nWarp(nx + 5.7, ny + 1.9);
      const bx = nx + wx * warpAmp;
      const by = ny + wy * warpAmp;
      const d = sampleFbm2(nBase, bx, by);
      const dLit = nBase(bx - 0.2, by - 0.3);

      const taperY = 1 + u * u * 0.26;
      const warpedR = Math.hypot(u * 0.94, v * taperY * 1.02) + wx * 0.11 + wy * 0.07;
      const radial = 1 - smoothstep(0.06, 0.92, warpedR);
      const density = radial * (0.85 + d * 0.34);

      let alpha;
      if (variant === 'groundShadow') {
        alpha = smoothstep(0.14, 0.8, density) * 0.38;
      } else if (variant === 'wisp') {
        alpha = smoothstep(0.16, 0.84, density) * 0.8;
      } else {
        alpha = smoothstep(0.06, 0.54, density);
      }

      if (alpha <= 0.004) continue;

      const topSun = smoothstep(0.68, -0.75, v);
      const billow = (d - dLit) * 0.52;
      const crest = Math.max(0, Math.min(1, 0.25 + topSun * 0.62 + billow + radial * 0.14));

      const idx = (y * w + x) * 4;
      data[idx] = Math.round(shadeCol[0] + (brightCol[0] - shadeCol[0]) * crest);
      data[idx + 1] = Math.round(shadeCol[1] + (brightCol[1] - shadeCol[1]) * crest);
      data[idx + 2] = Math.round(shadeCol[2] + (brightCol[2] - shadeCol[2]) * crest);
      data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function buildCoreCloudTile(seed) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const n1 = createNoise2D(seed ^ 0x4b1d92f3);
  const n2 = createNoise2D(seed ^ 0x9a21c7e5);

  const periodic = (u, v, freqX, freqY, fn) => {
    const x = u * freqX;
    const y = v * freqY;
    const fx = u * u * (3 - 2 * u);
    const fy = v * v * (3 - 2 * v);
    const a = fn(x, y);
    const b = fn(x - freqX, y);
    const c = fn(x, y - freqY);
    const d = fn(x - freqX, y - freqY);
    return a + (b - a) * fx + (c + (d - c) * fx - (a + (b - a) * fx)) * fy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const m = periodic(u, v, 2.0, 3.0, n1) * 0.72 + periodic(u, v, 4.0, 6.0, n2) * 0.28;
      const soft = smoothstep(-0.5, 0.55, m);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(218 + soft * 37);
      data[idx + 1] = Math.round(226 + soft * 29);
      data[idx + 2] = Math.round(236 + soft * 19);
      data[idx + 3] = Math.round(soft * 145);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function getFogAssets() {
  if (cachedAssets) return cachedAssets;
  cachedAssets = {
    groundShadow: buildCloudPlume(0x219a4f, 'groundShadow'),
    under: buildCloudPlume(0x13a5f1, 'under'),
    bodies: [buildCloudPlume(0x41e21d, 'body'), buildCloudPlume(0x88b43a, 'body')],
    wisps: [buildCloudPlume(0x52c7a4, 'wisp'), buildCloudPlume(0xe14b62, 'wisp')],
    coreTile: buildCoreCloudTile(0x3a91c8),
  };
  return cachedAssets;
}

const SHAPE_PROFILES = [
  { seed: 1.3, leadFn: (ny) => Math.sin(ny * Math.PI * 2.2 + 0.8) * 0.48 + (0.5 - ny) * 0.44, trailFn: (ny) => Math.cos(ny * Math.PI * 2.0 - 0.5) * 0.46 + (ny - 0.5) * 0.44, shift: 0 },
  { seed: 4.7, leadFn: (ny) => (1 - Math.abs(ny - 0.5) * 2.4) * 0.64, trailFn: (ny) => (Math.abs(ny - 0.5) * 2.1 - 0.45) * 0.6, shift: 1 },
  { seed: 8.2, leadFn: (ny) => (ny - 0.46) * 0.8 + Math.sin(ny * Math.PI * 2.8) * 0.24, trailFn: (ny) => (0.52 - ny) * 0.8 + Math.cos(ny * Math.PI * 2.4) * 0.24, shift: 0 },
  { seed: 11.9, leadFn: (ny) => (Math.abs(ny - 0.5) * 2.3 - 0.48) * 0.64, trailFn: (ny) => Math.sin(ny * Math.PI * 3.0 + 0.4) * 0.48, shift: 1 },
  { seed: 16.4, leadFn: (ny) => Math.cos(ny * Math.PI * 2.6 - 0.9) * 0.5 + (0.48 - ny) * 0.36, trailFn: (ny) => Math.sin(ny * Math.PI * 2.3 + 1.2) * 0.52 + (0.5 - ny) * 0.32, shift: 0 },
];

function buildSingleCloudLayout(profile) {
  const puffs = [];
  const rows = 5;
  for (let i = 0; i < rows; i++) {
    const ny = (i + 0.5) / rows;
    const h = Math.sin((i + 1) * 12.9898 + profile.seed * 7.13) * 43758.5453;
    const f1 = h - Math.floor(h);
    const f2 = h * 1.73 - Math.floor(h * 1.73);
    const f3 = h * 2.91 - Math.floor(h * 2.91);
    const leadT = profile.leadFn(ny) + (f1 - 0.5) * 0.4;
    const trailT = profile.trailFn(ny) + (f2 - 0.5) * 0.42;
    const s = profile.shift;

    puffs.push(
      { layer: 0, sprite: 0, side: 1, edgeOff: 0.22 + Math.max(-0.1, leadT + 0.3), ny: ny + (f2 - 0.5) * 0.08, scaleY: 0.6 + f3 * 0.16, aspect: 2.0 + f1 * 0.45, parallax: -0.1, phase: i * 1.1 + profile.seed, speedY: 0.5 + f1 * 0.35, driftX: 28 + f2 * 22 },
      { layer: 0, sprite: 0, side: -1, edgeOff: 0.22 + Math.max(-0.1, trailT + 0.3), ny: ny + (f1 - 0.5) * 0.08, scaleY: 0.6 + f3 * 0.16, aspect: 2.05 + f2 * 0.45, parallax: -0.1, phase: i * 1.7 + profile.seed, speedY: 0.5 + f2 * 0.35, driftX: 26 + f3 * 22 },
      { layer: 1, sprite: (i + s) % 2, side: 1, edgeOff: 0.04 + leadT * 0.48, ny: ny + (f3 - 0.5) * 0.07, scaleY: 0.64 + f1 * 0.16, aspect: 2.1 + f2 * 0.42, parallax: 0, phase: i * 0.9 + profile.seed, speedY: 0.45 + f3 * 0.3, driftX: 38 + f1 * 28 },
      { layer: 1, sprite: (i + s + 1) % 2, side: -1, edgeOff: 0.04 + trailT * 0.48, ny: ny + (f1 - 0.5) * 0.07, scaleY: 0.64 + f2 * 0.16, aspect: 2.1 + f3 * 0.42, parallax: 0, phase: i * 2.1 + profile.seed, speedY: 0.45 + f2 * 0.3, driftX: 36 + f3 * 28 },
      { layer: 2, sprite: (i + s) % 2, side: 1, edgeOff: 0.58 + Math.max(-0.14, leadT + 0.3), ny: ny + (f1 - 0.5) * 0.12, scaleY: 0.5 + f2 * 0.18, aspect: 2.35 + f3 * 0.5, parallax: 0.16, phase: i * 1.3 + profile.seed, speedY: 0.68 + f2 * 0.36, driftX: 68 + f1 * 40 },
      { layer: 2, sprite: (i + s + 1) % 2, side: -1, edgeOff: 0.62 + Math.max(-0.14, trailT + 0.34), ny: ny + (f3 - 0.5) * 0.12, scaleY: 0.5 + f1 * 0.18, aspect: 2.4 + f2 * 0.5, parallax: 0.18, phase: i * 2.4 + profile.seed, speedY: 0.68 + f1 * 0.36, driftX: 64 + f3 * 40 }
    );
    if (i % 2 === 0) {
      puffs.push({ layer: 2, sprite: (i + s) % 2, side: 0, edgeOff: (f3 - 0.5) * 0.78, ny: ny + (f2 - 0.5) * 0.14, scaleY: 0.58 + f1 * 0.18, aspect: 2.25 + f2 * 0.45, parallax: 0.14, phase: i * 1.9 + profile.seed, speedY: 0.58 + f3 * 0.3, driftX: 70 + f2 * 38 });
    }
  }
  return puffs;
}

export const CLOUD_LAYOUTS = SHAPE_PROFILES.map(buildSingleCloudLayout);

export function fillSwirlingCloudCore(ctx, pattern, x, y, w, h, flowX, timeSec, detailAlpha = 1) {
  if (w <= 0 || h <= 0) return;
  const assets = getFogAssets();

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (cachedGradCtx !== ctx || cachedGradH !== h) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#eef3f9');
    grad.addColorStop(0.55, '#dfe8f2');
    grad.addColorStop(1, '#cfdbe8');
    cachedGradCtx = ctx;
    cachedGradH = h;
    cachedBaseGrad = grad;
  }
  ctx.fillStyle = cachedBaseGrad;
  ctx.fillRect(x, y, w, h);

  if (pattern && detailAlpha > 0.01) {
    const tileW = assets.coreTile.width;
    const tileH = assets.coreTile.height;
    ctx.imageSmoothingEnabled = true;

    // La matière du coeur avance avec le banc (flowX), légèrement décalée par passe pour la profondeur.
    for (let pass = 0; pass < 2; pass++) {
      const sx = pass === 0 ? 6.2 : 8.6;
      const sy = pass === 0 ? 3.8 : 5.2;
      const ox = (flowX * (pass === 0 ? 0.93 : 1.05) + timeSec * (pass === 0 ? 22 : 38)) % (tileW * sx);
      const oy = pass === 0 ? Math.sin(timeSec * 0.48) * 26 : Math.cos(timeSec * 0.38) * 32;
      ctx.save();
      ctx.globalAlpha = (pass === 0 ? 0.84 : 0.7) * detailAlpha;
      ctx.translate(ox, oy);
      ctx.scale(sx, sy);
      ctx.fillStyle = pattern;
      ctx.fillRect((x - ox) / sx - tileW, (y - oy) / sy - tileH, w / sx + tileW * 2, h / sy + tileH * 2);
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawPuff(ctx, assets, p, px, layer, timeSec, viewW, viewH, alpha) {
  const drawH = viewH * p.scaleY * (1 + Math.sin(timeSec * 0.78 + p.phase * 1.3) * 0.075);
  const drawW = drawH * p.aspect * (1 + Math.cos(timeSec * 0.58 + p.phase) * 0.085);
  if (alpha <= 0.01 || px + drawW * 0.5 < -20 || px - drawW * 0.5 > viewW + 20) return;
  const py = p.ny * viewH + Math.sin(timeSec * p.speedY + p.phase) * 20;
  const sprite = layer === 0 ? assets.under : layer === 1 ? assets.bodies[p.sprite] : assets.wisps[p.sprite];
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, px - drawW * 0.5, py - drawH * 0.5, drawW, drawH);
}

/**
 * Bords du banc (panaches avant et arrière) et matière intérieure répétée tout le long du coeur,
 * ancrée au front : l'intérieur avance au même rythme que les bords, quelle que soit la longueur du banc.
 */
export function drawCloudLayers(ctx, layoutIdx, coreLeft, coreRight, edgeW, viewW, viewH, timeSec, motionT, detailAlpha = 1) {
  if (detailAlpha <= 0.01) return;
  const assets = getFogAssets();
  const layout = CLOUD_LAYOUTS[layoutIdx] || CLOUD_LAYOUTS[0];
  const parallaxSpan = (motionT - 0.5) * viewW;
  const period = Math.max(420, viewW * 0.78);

  ctx.save();
  ctx.imageSmoothingEnabled = true;

  ctx.globalAlpha = detailAlpha;
  for (let i = 0; i < layout.length; i++) {
    const p = layout[i];
    if (p.layer !== 1 || p.side === 0) continue;
    const baseX = p.side === 1 ? coreRight + p.edgeOff * edgeW : coreLeft - p.edgeOff * edgeW;
    const px = baseX + Math.sin(timeSec * 0.62 + p.phase) * p.driftX + 34;
    const drawH = viewH * p.scaleY;
    const drawW = drawH * p.aspect;
    if (px + drawW * 0.5 < -20 || px - drawW * 0.5 > viewW + 20) continue;
    const py = p.ny * viewH + Math.sin(timeSec * p.speedY + p.phase) * 18 + 26;
    ctx.drawImage(assets.groundShadow, px - drawW * 0.5, py - drawH * 0.5, drawW, drawH);
  }

  for (let layer = 1; layer <= 2; layer++) {
    for (let k = 0; ; k++) {
      const anchor = coreRight - edgeW * 0.7 - k * period;
      if (anchor < coreLeft - period * 0.5) break;
      if (anchor - period * 0.6 > viewW + 20 + viewH * 2) continue;
      for (let i = 0; i < layout.length; i++) {
        const p = layout[i];
        const interiorBody = layer === 1 && p.side === 1 && p.layer === 1;
        const interiorWisp = layer === 2 && p.side === 0;
        if (!interiorBody && !interiorWisp) continue;
        const offset = interiorBody ? -period * 0.5 + p.edgeOff * edgeW * 0.8 : p.edgeOff * period * 0.6;
        const baseX = anchor + offset;
        const fade = smoothstep(coreLeft, coreLeft + period * 0.7, baseX) * (interiorBody ? 0.62 : 1);
        const px = baseX + parallaxSpan * p.parallax + Math.sin(timeSec * 0.65 + p.phase + k) * p.driftX;
        drawPuff(ctx, assets, p, px, layer, timeSec + k * 3.1, viewW, viewH, fade * detailAlpha);
      }
    }
  }

  for (let layer = 0; layer <= 2; layer++) {
    for (let i = 0; i < layout.length; i++) {
      const p = layout[i];
      if (p.layer !== layer || p.side === 0) continue;
      const baseX = p.side === 1 ? coreRight + p.edgeOff * edgeW : coreLeft - p.edgeOff * edgeW;
      const px = baseX + parallaxSpan * p.parallax + Math.sin(timeSec * 0.65 + p.phase) * p.driftX;
      drawPuff(ctx, assets, p, px, layer, timeSec, viewW, viewH, detailAlpha);
    }
  }

  ctx.restore();
}

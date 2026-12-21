/**
 * Rôle : Bathymétrie : profondeur en mètres de chaque case de mer (plateau, rebord, talus, glacis, plaine abyssale), fosses, dorsales, monts et canyons, effacés près des bords de la carte.
 * Exports : computeBathymetry.
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/core/noise.js, sea-distance.js, shelf-field.js. Aucun tirage rng().
 */

import { SEA_LEVEL } from '../config/constants.js';
import { ABYSS_DEPTH, BATHY, SEA_FEATURE, SHELF_BREAK_DEPTH } from '../config/ocean.js';
import { smoothstep } from '../core/noise.js';
import { computeSeaDistance } from './sea-distance.js';
import { buildShelfField } from './shelf-field.js';

// Hachage de position : monts et embouchures retenues, déterministes sans consommer le PRNG de la carte
function hash01(ix, iy, salt) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Profil d'une case selon sa distance à la côte d, la largeur du plateau S et celle du talus L
function profileDepth(d, S, L, bank, plain) {
  if (d <= S) {
    const u = d / S;
    return BATHY.shelfNear + (BATHY.shelfEdge - BATHY.shelfNear) * Math.pow(u, 1.3) + BATHY.bankAmplitude * bank * u * (1 - u) * 4;
  }
  if (d <= S + L) {
    // Talus : la pente est la plus raide juste après le rebord, puis s'adoucit vers le glacis
    const v = (d - S) / L;
    return BATHY.shelfEdge + (ABYSS_DEPTH - BATHY.shelfEdge) * v * (2 - v);
  }
  const w = d - S - L;
  const rise = 1 - Math.exp(-w / BATHY.plainReach);
  return ABYSS_DEPTH + (BATHY.plainDepth - ABYSS_DEPTH) * rise + BATHY.plainAmplitude * plain * rise;
}

function addSeamounts(ctx, depth, feature, salt) {
  const { width, height } = ctx;
  const C = BATHY.seamountCell;
  const [rMin, rMax] = BATHY.seamountRadius;
  const [hMin, hMax] = BATHY.seamountHeight;
  for (let cy = 0; cy * C < height; cy++) {
    for (let cx = 0; cx * C < width; cx++) {
      if (hash01(cx, cy, salt) >= BATHY.seamountShare) continue;
      const mx = Math.min(width - 1, Math.floor(cx * C + hash01(cx, cy, salt + 1) * C));
      const my = Math.min(height - 1, Math.floor(cy * C + hash01(cx, cy, salt + 2) * C));
      if (depth[my * width + mx] < 2000) continue;
      const R = rMin + hash01(cx, cy, salt + 3) * (rMax - rMin);
      const H = hMin + hash01(cx, cy, salt + 4) * (hMax - hMin);
      const r = Math.ceil(R);
      for (let y = Math.max(0, my - r); y <= Math.min(height - 1, my + r); y++) {
        for (let x = Math.max(0, mx - r); x <= Math.min(width - 1, mx + r); x++) {
          const idx = y * width + x;
          if (depth[idx] <= 0) continue;
          const q = 1 - ((x - mx) ** 2 + (y - my) ** 2) / (R * R);
          if (q <= 0) continue;
          depth[idx] = Math.max(25, depth[idx] - H * q * q);
          if (q > 0.3) feature[idx] = SEA_FEATURE.SEAMOUNT;
        }
      }
    }
  }
}

// Canyons : depuis les embouchures, une saignée descend le talus en s'éloignant de la côte, avec de légers méandres
function carveCanyons(ctx, depth, feature, dist, site, shelfAt, salt) {
  const { width, height, elevation, riverMask, fleuveMask, deltaMask, detailNoise } = ctx;
  const cut = new Float32Array(width * height);
  const heads = [];
  const spacing2 = BATHY.canyonSpacing * BATHY.canyonSpacing;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const major = fleuveMask[idx] || deltaMask[idx];
      if (!major && !(riverMask[idx] && hash01(x, y, salt) < 0.35)) continue;
      let sx = -1;
      let sy = -1;
      if (elevation[idx + 1] <= SEA_LEVEL) { sx = x + 1; sy = y; }
      else if (elevation[idx - 1] <= SEA_LEVEL) { sx = x - 1; sy = y; }
      else if (elevation[idx + width] <= SEA_LEVEL) { sx = x; sy = y + 1; }
      else if (elevation[idx - width] <= SEA_LEVEL) { sx = x; sy = y - 1; }
      if (sx < 0) continue;
      let near = false;
      for (let k = 0; k < heads.length && !near; k++) near = (heads[k].x - sx) ** 2 + (heads[k].y - sy) ** 2 < spacing2;
      if (!near) heads.push({ x: sx, y: sy });
    }
  }

  for (let h = 0; h < heads.length; h++) {
    let px = heads[h].x + 0.5;
    let py = heads[h].y + 0.5;
    const start = Math.floor(py) * width + Math.floor(px);
    const head = shelfAt(Math.floor(px), Math.floor(py));
    const maxLen = (head.S + head.L) * 1.6 + 16;
    for (let step = 0; step < maxLen; step++) {
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      if (ix < 2 || iy < 2 || ix >= width - 2 || iy >= height - 2) break;
      const idx = iy * width + ix;
      if (depth[idx] <= 0) { if (idx !== start) break; }
      const d = dist[idx];
      // Le canyon entaille le rebord et le talus, puis s'efface au pied du talus
      const { S, L } = shelfAt(ix, iy);
      if (d > S + L + 6) break;
      const strength = smoothstep(0.55 * S, 0.9 * S, d) * (1 - smoothstep(S + 0.6 * L, S + L + 6, d));
      if (strength > 0) {
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const j = idx + oy * width + ox;
            const fall = strength * Math.max(0, 1 - Math.hypot(ox, oy) / 2.2);
            if (fall > cut[j]) cut[j] = fall;
          }
        }
      }
      // Direction : à l'opposé de la terre la plus proche, déviée par un bruit lent
      const s = site[idx];
      let dx = px - ((s % width) + 0.5);
      let dy = py - (((s / width) | 0) + 0.5);
      const len = Math.hypot(dx, dy) || 1;
      const turn = 0.55 * detailNoise(px * 0.07 + h * 3.1, py * 0.07 - h * 1.7);
      const c = Math.cos(turn);
      const sn = Math.sin(turn);
      const ux = dx / len;
      const uy = dy / len;
      dx = ux * c - uy * sn;
      dy = ux * sn + uy * c;
      px += dx;
      py += dy;
    }
  }

  for (let i = 0; i < cut.length; i++) {
    if (cut[i] <= 0 || depth[i] <= 0) continue;
    depth[i] += BATHY.canyonCut * Math.min(depth[i], BATHY.canyonMaxCut) * cut[i];
    if (cut[i] > 0.35 && depth[i] > SHELF_BREAK_DEPTH && feature[i] === SEA_FEATURE.NONE) feature[i] = SEA_FEATURE.CANYON;
  }
}

// Près des bords de la carte, fosses, dorsales, monts et canyons s'effacent dans le profil de base :
// aucun relief n'est tranché net par le cadre
function fadeFeaturesAtEdges(width, height, depth, base, feature) {
  const reach = BATHY.edgeFade;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
      if (edge >= reach) continue;
      const idx = y * width + x;
      if (depth[idx] <= 0) continue;
      const k = smoothstep(0, reach, edge);
      depth[idx] = base[idx] + (depth[idx] - base[idx]) * k;
      if (k < 0.5) feature[idx] = SEA_FEATURE.NONE;
    }
  }
}

/**
 * ctx : width, height, elevation, riverMask, fleuveMask, deltaMask, plateField, seafloor (fosses, dorsales),
 * sampleHalf (lecture bilinéaire demi-résolution), detailNoise, seedNum.
 */
export function computeBathymetry(ctx) {
  const { width, height, elevation, seafloor, sampleHalf, detailNoise, seedNum } = ctx;
  const size = width * height;
  const { dist, site } = computeSeaDistance(width, height, elevation);
  const field = buildShelfField(ctx);
  // Lecture réutilisée (une allocation de moins par pixel) : largeur du plateau S et du talus L en (x, y)
  const margin = { S: 0, L: 0 };
  const shelfAt = (x, y) => {
    margin.S = Math.max(1.5, sampleHalf(field.shelf, x, y));
    margin.L = BATHY.slopePassive + (BATHY.slopeActive - BATHY.slopePassive) * sampleHalf(field.active, x, y);
    return margin;
  };

  const depth = new Float32Array(size);
  const base = new Float32Array(size);
  const feature = new Uint8Array(size);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (elevation[idx] > SEA_LEVEL) continue;
      const { S, L } = shelfAt(x, y);
      const bank = detailNoise(x * 0.11 + 4.4, y * 0.11 - 9.1);
      const plain = detailNoise(x * 0.035 - 17.2, y * 0.035 + 6.6);
      let dp = profileDepth(dist[idx], S, L, bank, plain);
      base[idx] = Math.max(2, dp);

      const trench = sampleHalf(seafloor.trench, x, y);
      if (trench > 0.02) {
        dp += trench * BATHY.trenchGain * smoothstep(800, 2500, dp);
        if (trench > 0.35 && dp > ABYSS_DEPTH) feature[idx] = SEA_FEATURE.TRENCH;
      }
      const ridge = sampleHalf(seafloor.ridge, x, y);
      if (ridge > 0.02 && dp > BATHY.ridgeCrest) {
        dp -= (dp - BATHY.ridgeCrest) * Math.min(1, ridge * (0.85 + 0.2 * plain));
        if (ridge > 0.45) feature[idx] = SEA_FEATURE.RIDGE;
      }
      depth[idx] = Math.max(2, dp);
    }
  }

  const salt = (seedNum ^ 0x3c6ef372) | 0;
  addSeamounts(ctx, depth, feature, salt);
  carveCanyons(ctx, depth, feature, dist, site, shelfAt, salt + 7);

  fadeFeaturesAtEdges(width, height, depth, base, feature);

  const seaDepth = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    if (depth[i] > 0) seaDepth[i] = Math.max(1, Math.min(65535, Math.round(depth[i])));
  }
  return { seaDepth, seaFeature: feature };
}

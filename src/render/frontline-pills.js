/**
 * Rôle : Rendu des pastilles tactiques par front (suivi par identité, fondu, anti-chevauchement, remplissage d'appui long) et zones cliquables.
 * Exports : renderFrontlineReadouts.
 * Dépendances : src/core/format.js, src/config/constants.js.
 */

import { FRONT_STOP_HOLD_MS } from '../config/constants.js';
import { formatEstimate, formatTroops } from '../core/format.js';

const FONT_NUM = '600 11.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';
const PILL_H = 18;

// Distance (tuiles) en deçà de laquelle une étiquette orpheline reprend un front voisin du même ennemi
const MATCH_DIST_SQ = 40 * 40;
const FADE_MS = 220;
// Marge (px) gardée avec les bords quand l'étiquette suit la partie visible d'un front
const EDGE_MARGIN = 28;
// Un front équilibré ne reprend une couleur qu'une fois l'écart franchement creusé
const BALANCE_EXIT = 0.07;
const COLORS = { ahead: '#4ade80', behind: '#ff6961', even: '#f5f5f7' };

// Case où accrocher l'étiquette : le milieu du front, ou sa case visible la plus proche s'il est hors champ
function visibleAnchor(f, halfW, halfH, camera) {
  const isIn = (x, y) => Math.abs(x - camera.x) <= halfW && Math.abs(y - camera.y) <= halfH;
  let best = null;
  if (!isIn(f.anchorX, f.anchorY)) {
    let bestD2 = Infinity;
    for (let i = 0; i < f.points.length; i++) {
      const p = f.points[i];
      if (!isIn(p.x + 0.5, p.y + 0.5)) continue;
      const d2 = (p.x + 0.5 - f.anchorX) ** 2 + (p.y + 0.5 - f.anchorY) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = p; }
    }
  }
  return best ? { x: best.x + 0.5, y: best.y + 0.5 } : { x: f.anchorX, y: f.anchorY };
}

// Rend à chaque front son étiquette de l'image précédente : par identité, sinon la plus proche du même ennemi
function claimEntries(fronts, cache) {
  const keys = new Set(fronts.map((f) => f.key));
  for (let i = 0; i < fronts.length; i++) {
    const f = fronts[i];
    if (cache.has(f.key)) continue;
    let bestKey = null;
    let bestD2 = MATCH_DIST_SQ;
    for (const [key, entry] of cache) {
      if (keys.has(key) || entry.enemyId !== f.enemyId) continue;
      const d2 = (entry.x - f.anchorX) ** 2 + (entry.y - f.anchorY) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestKey = key; }
    }
    if (bestKey === null) continue;
    cache.set(f.key, cache.get(bestKey));
    cache.delete(bestKey);
  }
}

// Met à jour position, texte et opacité des étiquettes ; celles dont le front s'éteint s'estompent
// estimated : règle des effectifs estimés, l'armée d'en face ne se compte pas homme par homme
function updateEntries(fronts, cache, camera, viewWidth, viewHeight, estimated) {
  const now = performance.now();
  const halfW = Math.max(0, viewWidth * 0.5 - EDGE_MARGIN) / camera.zoom;
  const halfH = Math.max(0, viewHeight * 0.5 - EDGE_MARGIN) / camera.zoom;
  claimEntries(fronts, cache);

  for (let i = 0; i < fronts.length; i++) {
    const f = fronts[i];
    const target = visibleAnchor(f, halfW, halfH, camera);
    let entry = cache.get(f.key);
    if (!entry) {
      entry = { x: target.x, y: target.y, shiftY: 0, alpha: 0, even: false, time: now };
      cache.set(f.key, entry);
    }
    const ease = 1 - Math.exp(-(now - entry.time) / 95);
    entry.x += (target.x - entry.x) * ease;
    entry.y += (target.y - entry.y) * ease;
    entry.enemyId = f.enemyId;
    entry.waveIds = f.playerWaveIds;
    entry.even = f.isBalanced || (entry.even && f.isClash && Math.abs(f.netDiff) < (f.playerWave + f.enemyWave) * BALANCE_EXIT);
    entry.color = entry.even ? COLORS.even : f.netDiff > 0 ? COLORS.ahead : COLORS.behind;
    const size = Math.abs(f.netDiff);
    entry.label = size < 1 ? '0' : `${f.netDiff > 0 ? '+' : '-'}${estimated && f.enemyWave > 0 ? formatEstimate(size, 0) : formatTroops(size)}`;
    entry.seen = now;
  }

  for (const [key, entry] of cache) {
    const live = entry.seen === now;
    const step = (now - entry.time) / FADE_MS;
    entry.alpha = Math.max(0, Math.min(1, entry.alpha + (live ? step : -step)));
    entry.frameMs = now - entry.time;
    entry.time = now;
    entry.live = live;
    if (!live && entry.alpha === 0) cache.delete(key);
  }
}

function separateOverlappingPills(items, viewHeight) {
  if (items.length < 2) return;
  const pad = 4;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const overlapX = Math.min(a.rx + a.pillW, b.rx + b.pillW) - Math.max(a.rx, b.rx) + pad;
        if (overlapX <= 0) continue;
        const overlapY = Math.min(a.ry + a.pillH, b.ry + b.pillH) - Math.max(a.ry, b.ry) + pad;
        if (overlapY <= 0) continue;

        const dir = a.ry < b.ry || (a.ry === b.ry && a.sy <= b.sy) ? -1 : 1;
        const shift = overlapY * 0.52;
        a.ry += dir * shift;
        b.ry -= dir * shift;
      }
    }
  }

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    it.ry = Math.max(6, Math.min(viewHeight - it.pillH - 6, it.ry));
  }
}

// cache : étiquettes conservées d'une image à l'autre, par clé de front ;
// hits reçoit les zones cliquables des pastilles ; hold = { key, t0 } pendant un appui long en cours.
export function renderFrontlineReadouts(ctx, viewWidth, viewHeight, camera, engine, cache, hits, hold) {
  hits.length = 0;
  updateEntries(engine.getPlayerFronts().filter((f) => f.type === 'combat'), cache, camera, viewWidth, viewHeight, engine.rules.intel);
  if (cache.size === 0) return;

  ctx.save();
  ctx.font = FONT_NUM;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const padX = 6;
  const items = [];
  for (const [key, entry] of cache) {
    const sx = viewWidth * 0.5 + (entry.x - camera.x) * camera.zoom;
    const sy = viewHeight * 0.5 + (entry.y - camera.y) * camera.zoom;
    if (sx < -80 || sx > viewWidth + 80 || sy < -30 || sy > viewHeight + 30) continue;

    const pillW = Math.max(26, Math.ceil(ctx.measureText(entry.label).width + padX * 2));
    items.push({
      key,
      entry,
      sy,
      rx: Math.round(sx - pillW * 0.5),
      ry: sy - PILL_H * 0.5,
      pillW,
      pillH: PILL_H,
    });
  }

  separateOverlappingPills(items, viewHeight);

  for (let i = 0; i < items.length; i++) {
    const { key, entry, sy, rx, pillW, pillH } = items[i];
    // L'écart anti-chevauchement glisse au lieu de sauter quand deux étiquettes se croisent
    const homeY = sy - pillH * 0.5;
    entry.shiftY += (items[i].ry - homeY - entry.shiftY) * (1 - Math.exp(-entry.frameMs / 70));
    const ry = Math.round(homeY + entry.shiftY);

    ctx.globalAlpha = entry.alpha;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = 'rgba(10, 12, 17, 0.28)';
    ctx.fill();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.stroke();

    if (hold && hold.key === key) {
      const k = Math.min(1, (performance.now() - hold.t0) / FRONT_STOP_HOLD_MS);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(245, 245, 247, 0.5)';
      ctx.fillRect(rx, ry, pillW * k, pillH);
      ctx.restore();
    }
    if (entry.live) hits.push({ key, waveIds: entry.waveIds, x: rx, y: ry, w: pillW, h: pillH });

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = entry.color;
    ctx.fillText(entry.label, rx + pillW * 0.5, ry + pillH * 0.53);
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

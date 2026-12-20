/**
 * Rôle : Rendu des pastilles tactiques par front (lissage, anti-chevauchement, fond léger, remplissage d'appui long) et zones cliquables.
 * Exports : renderFrontlineReadouts.
 * Dépendances : src/core/format.js, src/config/constants.js.
 */

import { FRONT_STOP_HOLD_MS } from '../config/constants.js';
import { formatTroops } from '../core/format.js';

const FONT_NUM = '600 11.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';
const PILL_H = 18;

function resolveSmoothedPositions(fronts, prevCache) {
  const pool = [];
  if (prevCache && prevCache.size > 0) {
    for (const entry of prevCache.values()) {
      pool.push({ ...entry, used: false });
    }
  }

  const nextCache = new Map();
  const positions = [];
  const maxMatchDistSq = 40 * 40;

  for (let i = 0; i < fronts.length; i++) {
    const f = fronts[i];
    let best = null;
    let bestD2 = maxMatchDistSq;
    for (let p = 0; p < pool.length; p++) {
      const cand = pool[p];
      if (cand.used || cand.enemyId !== f.enemyId) continue;
      const d2 = (cand.x - f.anchorX) ** 2 + (cand.y - f.anchorY) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = cand;
      }
    }

    let pos;
    if (best) {
      best.used = true;
      pos = {
        x: best.x + (f.anchorX - best.x) * 0.16,
        y: best.y + (f.anchorY - best.y) * 0.16,
        enemyId: f.enemyId,
      };
    } else {
      pos = { x: f.anchorX, y: f.anchorY, enemyId: f.enemyId };
    }

    nextCache.set(f.key, pos);
    positions.push(pos);
  }

  return { nextCache, positions };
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
    it.ry = Math.round(Math.max(6, Math.min(viewHeight - it.pillH - 6, it.ry)));
  }
}

// hits reçoit les zones cliquables des pastilles ; hold = { key, t0 } pendant un appui long en cours.
export function renderFrontlineReadouts(ctx, viewWidth, viewHeight, camera, engine, frontPosCache, hits, hold) {
  hits.length = 0;
  const fronts = engine.getPlayerFronts().filter((f) => f.type === 'combat');
  if (fronts.length === 0) {
    frontPosCache.clear();
    return frontPosCache;
  }

  const { nextCache, positions } = resolveSmoothedPositions(fronts, frontPosCache);

  ctx.save();
  ctx.font = FONT_NUM;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const padX = 6;
  const items = [];
  for (let i = 0; i < fronts.length; i++) {
    const f = fronts[i];
    const pos = positions[i];
    const sx = viewWidth * 0.5 + (pos.x - camera.x) * camera.zoom;
    const sy = viewHeight * 0.5 + (pos.y - camera.y) * camera.zoom;
    if (sx < -80 || sx > viewWidth + 80 || sy < -30 || sy > viewHeight + 30) continue;

    if (f.isBalanced || Math.abs(f.netDiff) < 1) continue;

    const label = f.netDiff > 0 ? `+${formatTroops(f.netDiff)}` : `-${formatTroops(-f.netDiff)}`;
    const color = f.netDiff > 0 ? '#4ade80' : '#ff6961';

    const textW = ctx.measureText(label).width;
    const pillW = Math.max(26, Math.ceil(textW + padX * 2));
    items.push({
      sx,
      sy,
      rx: Math.round(sx - pillW * 0.5),
      ry: Math.round(sy - PILL_H * 0.5),
      pillW,
      pillH: PILL_H,
      label,
      color,
      key: f.key,
      waveIds: f.playerWaveIds || [],
    });
  }

  separateOverlappingPills(items, viewHeight);

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const { rx, ry, pillW, pillH } = it;

    ctx.beginPath();
    ctx.roundRect(rx, ry, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = 'rgba(10, 12, 17, 0.28)';
    ctx.fill();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.stroke();

    if (hold && hold.key === it.key) {
      const k = Math.min(1, (performance.now() - hold.t0) / FRONT_STOP_HOLD_MS);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(245, 245, 247, 0.5)';
      ctx.fillRect(rx, ry, pillW * k, pillH);
      ctx.restore();
    }
    hits.push({ key: it.key, waveIds: it.waveIds, x: rx, y: ry, w: pillW, h: pillH });

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = it.color;
    ctx.fillText(it.label, rx + pillW * 0.5, ry + pillH * 0.53);
    ctx.shadowBlur = 0;
  }

  ctx.restore();
  return nextCache;
}

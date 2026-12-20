/**
 * Rôle : Rendu vectoriel sur carte (placement, noms, icône d'alliance moderne, réticule naval).
 * Exports : renderSpawnPreview, renderLabels, renderContextReticle.
 * Dépendances : src/core/format.js.
 */

import { formatTroops } from '../core/format.js';

function drawAllianceIcon(ctx, rightEdgeX, centerY, titleSize, strokeColor, shadowColor) {
  const r = Math.max(2.5, titleSize * 0.24);
  const sep = r * 1.12;
  const cxRight = rightEdgeX - r;
  const cxLeft = cxRight - sep;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.25, titleSize * 0.115);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;

  ctx.beginPath();
  ctx.arc(cxLeft, centerY, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cxRight, centerY, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

const FLAG_POLE_PIXELS = [
  [0, -5], [0, -4], [0, -3], [0, -2], [0, -1],
];
const FLAG_FRAMES = [
  {
    main: [[1, -5], [2, -5], [2, -4], [3, -4]],
    tip: [[3, -5], [4, -4], [1, -3], [2, -3]],
  },
  {
    main: [[1, -5], [2, -4], [3, -4], [1, -3], [2, -3]],
    tip: [[2, -5], [3, -3], [4, -3]],
  },
];
const CONTEXT_SHADOW_PIXELS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];
const CONTEXT_ARM_PIXELS = [
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

function withTileCellPainter(ctx, viewWidth, viewHeight, camera, tileX, tileY, minCell, draw) {
  const cx = viewWidth * 0.5 + (tileX + 0.5 - camera.x) * camera.zoom;
  const cy = viewHeight * 0.5 + (tileY + 0.5 - camera.y) * camera.zoom;
  if (cx < -96 || cx > viewWidth + 96 || cy < -96 || cy > viewHeight + 96) return;

  const snapToGrid = camera.zoom >= minCell;
  const cell = snapToGrid ? camera.zoom : minCell;
  const originX = snapToGrid
    ? viewWidth * 0.5 + (tileX - camera.x) * camera.zoom
    : cx - cell * 0.5;
  const originY = snapToGrid
    ? viewHeight * 0.5 + (tileY - camera.y) * camera.zoom
    : cy - cell * 0.5;

  const tr = ctx.getTransform();
  const sx = tr.a || 1;
  const sy = tr.d || 1;
  const baseX = tr.e + originX * sx;
  const baseY = tr.f + originY * sy;
  const stepX = cell * sx;
  const stepY = cell * sy;

  const paintCell = (dx, dy) => {
    const x0 = Math.round(baseX + dx * stepX);
    const y0 = Math.round(baseY + dy * stepY);
    const x1 = Math.round(baseX + (dx + 1) * stepX);
    const y1 = Math.round(baseY + (dy + 1) * stepY);
    ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  draw(paintCell);
  ctx.restore();
}

function paintPixelGroup(paintCell, pixels, fillStyle, ctx) {
  ctx.fillStyle = fillStyle;
  for (let i = 0; i < pixels.length; i++) {
    paintCell(pixels[i][0], pixels[i][1]);
  }
}

function mixRgb(a, b, t) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function renderSpawnPreview(ctx, viewWidth, viewHeight, camera, engine, hoverTile) {
  if (!engine.isValidSpawnTile(hoverTile.x, hoverTile.y)) return;

  withTileCellPainter(ctx, viewWidth, viewHeight, camera, hoverTile.x, hoverTile.y, 2.2, (paintCell) => {
    const now = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0032);
    const frame = FLAG_FRAMES[Math.floor(now / 360) % 2];
    const pal = engine.player ? engine.player.palette : null;
    const fill = pal ? pal.fill : [10, 132, 255];
    const border = pal ? pal.border : [108, 204, 255];
    const wave = pal ? pal.wave : [158, 224, 255];
    const deep = [Math.round(fill[0] * 0.76), Math.round(fill[1] * 0.76), Math.round(fill[2] * 0.76)];
    const isLightFill = fill[0] + fill[1] + fill[2] > 600;

    const colTip = mixRgb(deep, fill, 0.35 * pulse);
    const colMain = mixRgb(fill, border, 0.25 * pulse);
    const colCore = mixRgb(border, wave, 0.45 + 0.55 * pulse);

    paintPixelGroup(paintCell, FLAG_POLE_PIXELS, isLightFill ? '#c4ccd8' : '#e5e7eb', ctx);
    paintPixelGroup(paintCell, frame.tip, colTip, ctx);
    paintPixelGroup(paintCell, frame.main, colMain, ctx);
    ctx.fillStyle = colCore;
    paintCell(1, -4);
    paintCell(0, 0);
  });
}

function tintLabelColor(rgb, whiteMix, alpha) {
  const r = Math.round(rgb[0] + (255 - rgb[0]) * whiteMix);
  const g = Math.round(rgb[1] + (255 - rgb[1]) * whiteMix);
  const b = Math.round(rgb[2] + (255 - rgb[2]) * whiteMix);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function renderLabels(ctx, viewWidth, viewHeight, camera, engine, entityAlphas = null) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isTactical = engine.viewMode === 'tactical';
  const entities = engine.entities;

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (!ent.alive || ent.tileCount < 14) continue;

    const entAlpha = entityAlphas ? entityAlphas[ent.id] : 1;
    if (entAlpha <= 0.01) continue;
    ctx.globalAlpha = entAlpha;

    if (ent.drawLabelX === undefined) {
      ent.drawLabelX = ent.labelX;
      ent.drawLabelY = ent.labelY;
    } else {
      ent.drawLabelX += (ent.labelX - ent.drawLabelX) * 0.14;
      ent.drawLabelY += (ent.labelY - ent.drawLabelY) * 0.14;
    }

    const sx = viewWidth * 0.5 + (ent.drawLabelX - camera.x) * camera.zoom;
    const sy = viewHeight * 0.5 + (ent.drawLabelY - camera.y) * camera.zoom + (1 - entAlpha) * 4;
    if (sx < -80 || sx > viewWidth + 80 || sy < -40 || sy > viewHeight + 40) continue;

    const visualDiameter = Math.sqrt(ent.tileCount) * camera.zoom;
    const borderRgb = ent.palette.border;

    if (ent.type === 'bot') {
      if (visualDiameter < 20) continue;
      const fade = Math.min(1, (visualDiameter - 20) / 10);
      const size = Math.round(Math.max(8.5, Math.min(10.5, 6.6 + visualDiameter * 0.062)) * 2) * 0.5;
      const subSize = Math.max(7.5, size - 1.2);
      const mix = isTactical ? 0.4 : 0.2;

      ctx.shadowColor = `rgba(4, 7, 11, ${(0.88 * fade).toFixed(2)})`;
      ctx.shadowBlur = 2.5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;

      ctx.font = `500 ${size}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
      ctx.fillStyle = tintLabelColor(borderRgb, mix, +(0.8 * fade).toFixed(2));
      ctx.fillText(ent.name, sx, sy - subSize * 0.48);

      const tStr = formatTroops(ent.troops);
      ctx.font = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
      ctx.fillStyle = tintLabelColor(borderRgb, mix + 0.08, +(0.66 * fade).toFixed(2));
      ctx.fillText(tStr, sx, sy + size * 0.48);
      continue;
    }

    if (!ent.isPlayer && visualDiameter < 13) continue;
    const fade = ent.isPlayer ? 1 : Math.min(1, (visualDiameter - 13) / 9);

    const titleSize =
      Math.round(Math.max(10, Math.min(16.5, 8.2 + visualDiameter * 0.075)) * 2) * 0.5;
    const subSize = Math.round(Math.max(8.5, titleSize - 2.2) * 2) * 0.5;
    const nameMix = isTactical ? 0.5 : 0.22;
    const troopMix = isTactical ? 0.58 : 0.32;

    if (engine.state === 'PLAYING' && ent.id === engine.leaderId) {
      const cy = sy - titleSize * 1.08;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 159, 10, 0.45)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#ff9f0a';
      ctx.beginPath();
      ctx.moveTo(sx - 4.8, cy + 2.6);
      ctx.lineTo(sx - 5.6, cy - 2.2);
      ctx.lineTo(sx - 2.2, cy);
      ctx.lineTo(sx, cy - 3.5);
      ctx.lineTo(sx + 2.2, cy);
      ctx.lineTo(sx + 5.6, cy - 2.2);
      ctx.lineTo(sx + 4.8, cy + 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.shadowColor = `rgba(4, 7, 11, ${(0.94 * fade).toFixed(2)})`;
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    const nameAlpha = ent.isPlayer ? 0.98 : +(0.95 * fade).toFixed(2);
    const troopAlpha = ent.isPlayer ? 0.86 : +(0.78 * fade).toFixed(2);

    ctx.font = `600 ${titleSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif`;
    ctx.fillStyle = tintLabelColor(borderRgb, nameMix, nameAlpha);
    ctx.fillText(ent.name, sx, sy - subSize * 0.48);

    if (engine.state === 'PLAYING' && !ent.isPlayer && engine.areAlliedWithPlayer(ent.id)) {
      const nameW = ctx.measureText(ent.name).width;
      const iconColor = tintLabelColor(borderRgb, nameMix, nameAlpha);
      const iconShadow = `rgba(4, 7, 11, ${(0.94 * fade).toFixed(2)})`;
      drawAllianceIcon(ctx, sx - nameW * 0.5 - 5.5, sy - subSize * 0.48, titleSize, iconColor, iconShadow);
    }

    const troopStr = formatTroops(ent.troops);
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
    ctx.fillStyle = tintLabelColor(borderRgb, troopMix, troopAlpha);
    ctx.fillText(troopStr, sx, sy + titleSize * 0.48);
  }

  ctx.restore();
}

export function renderContextReticle(ctx, viewWidth, viewHeight, camera, marker) {
  withTileCellPainter(ctx, viewWidth, viewHeight, camera, marker.x, marker.y, 2.2, (paintCell) => {
    const elapsed = (performance.now() - (marker.openedAt || 0)) * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0);

    ctx.fillStyle = 'rgba(9, 12, 17, 0.26)';
    for (let i = 0; i < CONTEXT_SHADOW_PIXELS.length; i++) {
      paintCell(CONTEXT_SHADOW_PIXELS[i][0], CONTEXT_SHADOW_PIXELS[i][1]);
    }

    const armR = Math.round(232 + 23 * pulse);
    const armG = Math.round(52 + 22 * pulse);
    const armB = Math.round(42 + 22 * pulse);
    ctx.fillStyle = `rgb(${armR}, ${armG}, ${armB})`;
    for (let i = 0; i < CONTEXT_ARM_PIXELS.length; i++) {
      paintCell(CONTEXT_ARM_PIXELS[i][0], CONTEXT_ARM_PIXELS[i][1]);
    }

    const ctrG = Math.round(92 + 34 * pulse);
    const ctrB = Math.round(84 + 34 * pulse);
    ctx.fillStyle = `rgb(255, ${ctrG}, ${ctrB})`;
    paintCell(0, 0);
  });
}

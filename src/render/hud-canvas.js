/**
 * Rôle : Rendu vectoriel sur carte (placement, noms avec icônes diplomatiques là où le joueur les connaît, réticule des destinations, zone d'une expédition).
 * Exports : drawSpawnFlag, renderSpawnPreview, renderLabels, renderSurveyZone, renderContextReticle.
 * Dépendances : src/game/intel.js, src/render/label-icons.js.
 */

import { troopsLabel } from '../game/intel.js';
import { drawAllianceIcon, drawBetrayalIcon, drawLeaderCrown, drawWarIcon } from './label-icons.js';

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

/** Drapeau animé aux couleurs d'un joueur, planté sur une case (coordonnées fractionnaires admises pendant un déplacement). */
export function drawSpawnFlag(ctx, viewWidth, viewHeight, camera, tileX, tileY, pal) {
  withTileCellPainter(ctx, viewWidth, viewHeight, camera, tileX, tileY, 2.2, (paintCell) => {
    const now = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0032);
    const frame = FLAG_FRAMES[Math.floor(now / 360) % 2];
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

export function renderSpawnPreview(ctx, viewWidth, viewHeight, camera, engine, hoverTile) {
  if (!engine.isValidSpawnTile(hoverTile.x, hoverTile.y)) return;
  drawSpawnFlag(ctx, viewWidth, viewHeight, camera, hoverTile.x, hoverTile.y, engine.player ? engine.player.palette : null);
}

// Sans brouillard, un nom se place sur le pays entier
const WHOLE_MAP = { isLive: true };

function tintLabelColor(rgb, whiteMix, alpha) {
  const r = Math.round(rgb[0] + (255 - rgb[0]) * whiteMix);
  const g = Math.round(rgb[1] + (255 - rgb[1]) * whiteMix);
  const b = Math.round(rgb[2] + (255 - rgb[2]) * whiteMix);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Nom écrit sur la carte : à plusieurs, le joueur de cet écran lit le nom de son pays plutôt que « VOUS ». */
function mapName(world, ent) {
  return ent.isPlayer && world.table ? world.table.seats[world.table.seat].name : ent.name;
}

export function renderLabels(ctx, viewWidth, viewHeight, camera, engine, entityAlphas = null) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isPolitical = engine.viewMode === 'political';
  // Vue Politique : noms plus grands et plus clairs, ce sont les États qu'on lit d'abord
  const labelScale = isPolitical ? 1.14 : 1;
  const entities = engine.entities;

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (!ent.alive || ent.tileCount < 14) continue;

    const entAlpha = entityAlphas ? entityAlphas[ent.id] : 1;
    if (entAlpha <= 0.01) continue;
    // Dans le brouillard : au cœur de la partie connue du pays, sans son effectif s'il est hors de vue
    const place = engine.fog || engine.seesOldMap ? engine.whereIs(ent) : WHOLE_MAP;
    if (!place) {
      ent.drawLabelX = undefined;
      continue;
    }
    const placeX = place === WHOLE_MAP ? ent.labelX : place.x;
    const placeY = place === WHOLE_MAP ? ent.labelY : place.y;
    const tiles = place === WHOLE_MAP ? ent.tileCount : place.tiles;
    ctx.globalAlpha = place.isLive ? entAlpha : entAlpha * 0.6;

    if (ent.drawLabelX === undefined) {
      ent.drawLabelX = placeX;
      ent.drawLabelY = placeY;
    } else {
      ent.drawLabelX += (placeX - ent.drawLabelX) * 0.14;
      ent.drawLabelY += (placeY - ent.drawLabelY) * 0.14;
    }

    const sx = viewWidth * 0.5 + (ent.drawLabelX - camera.x) * camera.zoom;
    const sy = viewHeight * 0.5 + (ent.drawLabelY - camera.y) * camera.zoom + (1 - entAlpha) * 4;
    // Marge d'un demi-nom parmi les plus longs, pour qu'il ne disparaisse pas d'un coup au bord
    if (sx < -170 || sx > viewWidth + 170 || sy < -40 || sy > viewHeight + 40) continue;

    const visualDiameter = Math.sqrt(tiles) * camera.zoom;
    const borderRgb = ent.palette.border;

    if (ent.type === 'bot') {
      if (visualDiameter < 20) continue;
      const fade = Math.min(1, (visualDiameter - 20) / 10);
      const size = Math.round(Math.max(8.5, Math.min(10.5, 6.6 + visualDiameter * 0.062)) * labelScale * 2) * 0.5;
      const subSize = Math.max(7.5, size - 1.2);
      const mix = isPolitical ? 0.5 : 0.2;

      ctx.shadowColor = `rgba(4, 7, 11, ${(0.88 * fade).toFixed(2)})`;
      ctx.shadowBlur = 2.5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;

      ctx.font = `500 ${size}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
      ctx.fillStyle = tintLabelColor(borderRgb, mix, +(0.8 * fade).toFixed(2));
      ctx.fillText(ent.name, sx, sy - subSize * 0.48);

      const tStr = place.isLive ? troopsLabel(engine.world, ent) : '';
      ctx.font = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
      ctx.fillStyle = tintLabelColor(borderRgb, mix + 0.08, +(0.66 * fade).toFixed(2));
      ctx.fillText(tStr, sx, sy + size * 0.48);
      continue;
    }

    if (!ent.isPlayer && visualDiameter < 13) continue;
    const fade = ent.isPlayer ? 1 : Math.min(1, (visualDiameter - 13) / 9);

    const titleSize =
      Math.round(Math.max(10, Math.min(16.5, 8.2 + visualDiameter * 0.075)) * labelScale * 2) * 0.5;
    const subSize = Math.round(Math.max(8.5, titleSize - 2.2) * 2) * 0.5;
    const nameMix = isPolitical ? 0.62 : 0.22;
    const troopMix = isPolitical ? 0.66 : 0.32;

    if (engine.state === 'PLAYING' && ent.id === engine.leaderId && !engine.fog) {
      drawLeaderCrown(ctx, sx, sy - titleSize * 1.08);
    }

    ctx.shadowColor = `rgba(4, 7, 11, ${(0.94 * fade).toFixed(2)})`;
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    const nameAlpha = ent.isPlayer ? 0.98 : +(0.95 * fade).toFixed(2);
    const troopAlpha = ent.isPlayer ? 0.86 : +(0.78 * fade).toFixed(2);

    ctx.font = `600 ${titleSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif`;
    ctx.fillStyle = tintLabelColor(borderRgb, nameMix, nameAlpha);
    ctx.fillText(mapName(engine.world, ent), sx, sy - subSize * 0.48);

    // En coalition, les alliés se voient dès le choix de la capitale
    if ((engine.state === 'PLAYING' || ent.camp > 0) && !ent.isPlayer) {
      const isAlly = engine.areAlliedWithPlayer(ent.id);
      const isAtWar = !isAlly && engine.isAtWarWithPlayer(ent.id);
      const betrayalMark = !isAlly && !isAtWar ? engine.getPlayerBetrayalMark(ent.id) : null;
      const isGlobalTraitor = !isAlly && !isAtWar && !betrayalMark && engine.getTraitorRemaining(ent.id) > 0;
      if (isAlly || isAtWar || betrayalMark || isGlobalTraitor) {
        const nameW = ctx.measureText(ent.name).width;
        const rightEdge = sx - nameW * 0.5 - 5.5;
        const iconY = sy - subSize * 0.48;
        const iconShadow = `rgba(4, 7, 11, ${(0.94 * fade).toFixed(2)})`;
        if (isAlly) {
          const iconColor = tintLabelColor(borderRgb, nameMix, nameAlpha);
          drawAllianceIcon(ctx, rightEdge, iconY, titleSize, iconColor, iconShadow);
        } else if (isAtWar) {
          drawWarIcon(ctx, rightEdge, iconY, titleSize, iconShadow);
        } else {
          drawBetrayalIcon(ctx, rightEdge, iconY, titleSize, Boolean(betrayalMark), iconShadow);
        }
      }
    }

    const troopStr = place.isLive ? troopsLabel(engine.world, ent) : '';
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
    ctx.fillStyle = tintLabelColor(borderRgb, troopMix, troopAlpha);
    ctx.fillText(troopStr, sx, sy + titleSize * 0.48);
  }

  ctx.restore();
}

// Taille minimale à l'écran d'un pixel de la zone : en deçà, il couvre plusieurs cases
const ZONE_MIN_CELL = 1.6;

/** Zone qu'une expédition découvrirait autour de son but : disque plein en pixels de carte, sous le réticule. */
export function renderSurveyZone(ctx, viewWidth, viewHeight, camera, { x, y, radius }) {
  const tiles = Math.max(1, Math.ceil(ZONE_MIN_CELL / camera.zoom));
  const cells = Math.round(radius / tiles);
  const cell = tiles * camera.zoom;
  const cx = viewWidth * 0.5 + (x + 0.5 - camera.x) * camera.zoom;
  const cy = viewHeight * 0.5 + (y + 0.5 - camera.y) * camera.zoom;
  const tr = ctx.getTransform();
  const edgeX = (n) => Math.round(tr.e + (cx + n * cell) * tr.a);
  const edgeY = (n) => Math.round(tr.f + (cy + n * cell) * tr.d);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(43, 51, 64, 0.3)';
  // Une bande par ligne de pixels, bord à bord : la transparence reste unie
  for (let row = -cells; row <= cells; row++) {
    const half = Math.floor(Math.sqrt(cells * cells + cells * 0.8 - row * row)) + 0.5;
    const left = edgeX(-half);
    const top = edgeY(row - 0.5);
    ctx.fillRect(left, top, edgeX(half) - left, edgeY(row + 0.5) - top);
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

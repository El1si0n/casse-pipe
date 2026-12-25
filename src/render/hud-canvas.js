/**
 * Rôle : Repères du joueur sur la carte : drapeau de placement, réticule des destinations, zone d'une expédition.
 * Exports : drawSpawnFlag, renderSpawnPreview, renderSurveyZone, renderContextReticle.
 * Dépendances : aucune.
 */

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

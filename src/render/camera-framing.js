/**
 * Rôle : Calculs purs de cadrage terrestre, zoom couverture, dérive menu et panoramique souris borné.
 * Exports : MENU_CAMERA_DAMPING, computeLandBounds, computeLandFraming, computeCoverZoom, computeMenuCameraTarget.
 * Dépendances : src/config/terrain.js.
 */

import { TERRAIN } from '../config/terrain.js';

export const MENU_CAMERA_DAMPING = 0.9;

const DRIFT_FREQ_X = 0.14;
const DRIFT_FREQ_Y = 0.11;
const DRIFT_AMP_X = 0.025;
const DRIFT_AMP_Y = 0.02;
const MOUSE_PAN_AMP_X = 0.018;
const MOUSE_PAN_AMP_Y = 0.015;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function computeLandBounds(mapData) {
  if (mapData.landBounds) {
    return mapData.landBounds;
  }

  const { width, height, terrain } = mapData;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (terrain[row + x] >= TERRAIN.RIVER) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  return found
    ? {
        minX,
        maxX,
        minY,
        maxY,
        cx: (minX + maxX + 1) * 0.5,
        cy: (minY + maxY + 1) * 0.5,
      }
    : {
        minX: 0,
        maxX: width - 1,
        minY: 0,
        maxY: height - 1,
        cx: width * 0.5,
        cy: height * 0.5,
      };
}

export function computeLandFraming(mapW, mapH, viewW, viewH, landBounds, maxZoom) {
  const fitZoom = Math.min((viewW * 0.94) / mapW, (viewH * 0.9) / mapH);
  // Écran plus étroit que la carte (téléphone) : le plancher descend jusqu'à la montrer en entier
  const minZoom = Math.max(Math.min(0.42, fitZoom * 0.9), fitZoom * 0.72);

  if (!landBounds) {
    return { cx: mapW * 0.5, cy: mapH * 0.5, zoom: fitZoom, minZoom };
  }

  const landW = Math.max(60, landBounds.maxX - landBounds.minX + 1);
  const landH = Math.max(40, landBounds.maxY - landBounds.minY + 1);
  const landZoom = Math.min((viewW * 0.88) / landW, (viewH * 0.8) / landH) * 1.14;
  const maxFrameZoom = Math.max(viewW / mapW, viewH / mapH) * 1.62;
  const zoom = clamp(Math.min(maxFrameZoom, landZoom), minZoom, maxZoom);

  return { cx: landBounds.cx, cy: landBounds.cy, zoom, minZoom };
}

export function computeCoverZoom(mapW, mapH, viewW, viewH, landZoom) {
  const coverZoom = Math.max(viewW / mapW, viewH / mapH) * 1.24;
  return Math.max(coverZoom, landZoom * 1.22);
}

export function computeMenuCameraTarget(mapW, mapH, viewW, viewH, zoom, landBounds, timeSec, lookX, lookY) {
  const cx = landBounds ? landBounds.cx : mapW * 0.5;
  const cy = landBounds ? landBounds.cy : mapH * 0.5;
  const safeZoom = Math.max(0.01, zoom);

  const driftX = Math.sin(timeSec * DRIFT_FREQ_X) * (mapW * DRIFT_AMP_X);
  const driftY = Math.cos(timeSec * DRIFT_FREQ_Y) * (mapH * DRIFT_AMP_Y);
  const mouseX = clamp(lookX, -1, 1) * (mapW * MOUSE_PAN_AMP_X);
  const mouseY = clamp(lookY, -1, 1) * (mapH * MOUSE_PAN_AMP_Y);

  const halfW = (viewW * 0.5) / safeZoom;
  const halfH = (viewH * 0.5) / safeZoom;
  const x = halfW * 2 >= mapW ? mapW * 0.5 : clamp(cx + driftX + mouseX, halfW, mapW - halfW);
  const y = halfH * 2 >= mapH ? mapH * 0.5 : clamp(cy + driftY + mouseY, halfH, mapH - halfH);

  return { x, y };
}

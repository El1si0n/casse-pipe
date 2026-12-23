/**
 * Rôle : Caméra 2D amortie gérant pan inertiel, zoom ancré, vols fluides et vue menu réactive.
 * Exports : Camera.
 * Dépendances : camera-framing.js.
 */

import {
  computeCoverZoom,
  computeLandBounds,
  computeLandFraming,
  computeMenuCameraTarget,
  MENU_CAMERA_DAMPING,
} from './camera-framing.js';

const MENU_LOOK_DAMPING = 1.1;

export class Camera {
  constructor() {
    this.x = 280;
    this.y = 180;
    this.zoom = 1.5;

    this.targetX = 280;
    this.targetY = 180;
    this.targetZoom = 1.5;

    this.minZoom = 0.6;
    this.maxZoom = 14;
    this.mapW = 560;
    this.mapH = 360;
    this.viewW = 1280;
    this.viewH = 720;
    this.menuLookX = 0;
    this.menuLookY = 0;
    this.menuLookTargetX = 0;
    this.menuLookTargetY = 0;
    this.landBounds = null;
    this._flight = null;
    this._timeSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  }

  setViewport(viewW, viewH) {
    if (viewW > 0) this.viewW = viewW;
    if (viewH > 0) this.viewH = viewH;
    // Téléphone qu'on tourne en pleine partie : le recul maximal suit le nouveau format
    this.minZoom = computeLandFraming(this.mapW, this.mapH, this.viewW, this.viewH, this.landBounds, this.maxZoom).minZoom;
    this.targetZoom = Math.max(this.minZoom, this.targetZoom);
  }

  setMenuLook(nx, ny) {
    this.menuLookTargetX = Math.max(-1, Math.min(1, nx || 0));
    this.menuLookTargetY = Math.max(-1, Math.min(1, ny || 0));
  }

  setMapBounds(mapData) {
    this.mapW = mapData.width;
    this.mapH = mapData.height;
    this.landBounds = computeLandBounds(mapData);
  }

  _getMenuTarget(timeSec, zoom = this.targetZoom) {
    return computeMenuCameraTarget(
      this.mapW,
      this.mapH,
      this.viewW,
      this.viewH,
      zoom,
      this.landBounds,
      timeSec,
      this.menuLookX,
      this.menuLookY
    );
  }

  fitMap(mapW, mapH, viewW, viewH, immediate = true, cover = false, duration = 1.45, followDrift = cover) {
    this.mapW = mapW;
    this.mapH = mapH;
    this.setViewport(viewW, viewH);
    const framing = computeLandFraming(mapW, mapH, viewW, viewH, this.landBounds, this.maxZoom);
    this.minZoom = framing.minZoom;

    let desiredZoom = cover ? computeCoverZoom(mapW, mapH, viewW, viewH, framing.zoom) : framing.zoom;
    desiredZoom = Math.max(this.minZoom, Math.min(this.maxZoom, desiredZoom));

    let targetX = framing.cx;
    let targetY = framing.cy;
    if (followDrift) {
      const target = this._getMenuTarget(this._timeSec, desiredZoom);
      targetX = target.x;
      targetY = target.y;
    }

    if (immediate) {
      this._flight = null;
      this.targetX = targetX;
      this.targetY = targetY;
      this.targetZoom = desiredZoom;
      this.x = targetX;
      this.y = targetY;
      this.zoom = desiredZoom;
    } else {
      this.flyTo(targetX, targetY, desiredZoom, duration, followDrift);
    }
  }

  flyTo(wx, wy, zoom = null, duration = 0.82, followDrift = false) {
    this.targetX = wx;
    this.targetY = wy;
    if (zoom !== null) {
      this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
    }
    this.clampTargets();

    if (duration <= 0.01) {
      this._flight = null;
      this.x = this.targetX;
      this.y = this.targetY;
      this.zoom = this.targetZoom;
      return;
    }

    this._flight = {
      startX: this.x,
      startY: this.y,
      startZoom: this.zoom,
      endX: this.targetX,
      endY: this.targetY,
      endZoom: this.targetZoom,
      elapsed: 0,
      duration,
      followDrift,
    };
  }

  cancelFlight() {
    if (!this._flight) return;
    this._flight = null;
    this.targetX = this.x;
    this.targetY = this.y;
    this.targetZoom = this.zoom;
  }

  panScreen(dx, dy) {
    this.cancelFlight();
    this.targetX -= dx / this.targetZoom;
    this.targetY -= dy / this.targetZoom;
    this.clampTargets();
  }

  zoomAt(screenX, screenY, viewW, viewH, factor) {
    this.cancelFlight();
    const worldBeforeX = this.targetX + (screenX - viewW * 0.5) / this.targetZoom;
    const worldBeforeY = this.targetY + (screenY - viewH * 0.5) / this.targetZoom;

    const nextZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetZoom * factor));
    this.targetZoom = nextZoom;

    this.targetX = worldBeforeX - (screenX - viewW * 0.5) / nextZoom;
    this.targetY = worldBeforeY - (screenY - viewH * 0.5) / nextZoom;
    this.clampTargets();
  }

  centerOn(wx, wy, zoom = null, duration = 0) {
    if (duration > 0) {
      this.flyTo(wx, wy, zoom, duration);
      return;
    }
    this.cancelFlight();
    this.targetX = wx;
    this.targetY = wy;
    if (zoom !== null) {
      this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
    }
    this.clampTargets();
  }

  screenToWorld(sx, sy, viewW, viewH) {
    const wx = Math.floor(this.x + (sx - viewW * 0.5) / this.zoom);
    const wy = Math.floor(this.y + (sy - viewH * 0.5) / this.zoom);
    return { x: wx, y: wy };
  }

  clampTargets() {
    const marginX = this.mapW * 0.15;
    const marginY = this.mapH * 0.15;
    this.targetX = Math.max(-marginX, Math.min(this.mapW + marginX, this.targetX));
    this.targetY = Math.max(-marginY, Math.min(this.mapH + marginY, this.targetY));
  }

  update(dt, driftActive = false, timeSec = 0) {
    this._timeSec = timeSec;
    const safeDt = Math.min(dt, 0.05);

    const lookAlpha = 1 - Math.exp(-MENU_LOOK_DAMPING * safeDt);
    this.menuLookX += (this.menuLookTargetX - this.menuLookX) * lookAlpha;
    this.menuLookY += (this.menuLookTargetY - this.menuLookY) * lookAlpha;

    if (this._flight) {
      const f = this._flight;
      f.elapsed += safeDt;
      const t = Math.min(1, f.elapsed / f.duration);
      const s = t * t * (3 - 2 * t);
      const o = 1 - Math.pow(1 - t, 3);
      const ease = s * 0.35 + o * 0.65;
      let endX = f.endX;
      let endY = f.endY;
      if (f.followDrift && driftActive) {
        const target = this._getMenuTarget(timeSec, f.endZoom);
        endX = target.x;
        endY = target.y;
      }
      this.x = f.startX + (endX - f.startX) * ease;
      this.y = f.startY + (endY - f.startY) * ease;
      this.zoom = f.startZoom * Math.pow(f.endZoom / Math.max(0.01, f.startZoom), ease);
      if (t >= 1) {
        this.x = endX;
        this.y = endY;
        this.zoom = f.endZoom;
        this.targetX = endX;
        this.targetY = endY;
        this.targetZoom = f.endZoom;
        this._flight = null;
      }
      return;
    }

    if (driftActive) {
      const target = this._getMenuTarget(timeSec, this.targetZoom);
      this.targetX = target.x;
      this.targetY = target.y;
    }

    const damping = driftActive ? MENU_CAMERA_DAMPING : 16;
    const alpha = 1 - Math.exp(-damping * safeDt);
    this.x += (this.targetX - this.x) * alpha;
    this.y += (this.targetY - this.y) * alpha;
    this.zoom += (this.targetZoom - this.zoom) * alpha;
  }
}

/**
 * Rôle : Transition de banc de nuages blancs volumétriques allongés traversant l'écran de gauche à droite.
 * Exports : FogTransitionFX.
 * Dépendances : fog-textures.js, camera-framing.js.
 */

import { computeMenuCameraTarget, MENU_CAMERA_DAMPING } from './camera-framing.js';
import { CLOUD_LAYOUTS, drawCloudLayers, fillSwirlingCloudCore, getFogAssets } from './fog-textures.js';

const SWEEP_DURATION = 1.75;
const BOOT_DURATION = 1.4;
const HOLD_SOFT_START = 0.34;
const HOLD_PROGRESS = 0.52;

function easeMotion(t) {
  const smooth = t * t * (3 - 2 * t);
  return smooth * 0.62 + t * 0.38;
}

export class FogTransitionFX {
  constructor() {
    this.phase = 'boot-wait';
    this.waitingForMap = true;
    this._progress = 0;
    this._sweepSpeed = 1 / SWEEP_DURATION;
    this._lastTime = null;
    this._bootAt = performance.now();
    this._justReady = false;
    this._lastRevealX = 0;
    this._layoutIdx = Math.floor(Math.random() * CLOUD_LAYOUTS.length);

    this._prevCanvas = null;
    this._hasPrev = false;
    this._prevCam = { x: 0, y: 0, zoom: 1 };
    this._prevMeta = null;
    this._cloudCanvas = document.createElement('canvas');
    this._cloudCtx = this._cloudCanvas.getContext('2d');
    this._pattern = null;
  }

  get active() {
    return this.phase !== 'idle';
  }

  get revealClipX() {
    return this._lastRevealX;
  }

  isHoldingCanvas(canvas) {
    return this._hasPrev && this._prevCanvas === canvas;
  }

  _pickNextLayout() {
    const count = CLOUD_LAYOUTS.length;
    if (count <= 1) return;
    let next = Math.floor(Math.random() * (count - 1));
    if (next >= this._layoutIdx) next++;
    this._layoutIdx = next;
  }

  beginLoading(prevCanvas, camera, followMenu = false) {
    this.waitingForMap = true;

    if (this.phase === 'boot-wait' || !prevCanvas || prevCanvas.width === 0 || !camera) {
      this._lastTime = null;
      this.phase = 'boot-wait';
      this._clearPrev();
      this._progress = 0;
      return;
    }

    if (this.phase === 'sweep' && this._progress < HOLD_PROGRESS) {
      return;
    }

    this._clearPrev();
    this._lastTime = null;
    this._pickNextLayout();
    this._prevCanvas = prevCanvas;
    this._prevCam.x = camera.x;
    this._prevCam.y = camera.y;
    this._prevCam.zoom = camera.zoom;
    this._prevMeta = {
      mapW: camera.mapW,
      mapH: camera.mapH,
      landBounds: camera.landBounds,
      followMenu,
    };
    this._hasPrev = true;
    this.phase = 'sweep';
    this._progress = 0;
    this._sweepSpeed = 1 / SWEEP_DURATION;
  }

  onMapReady() {
    this.waitingForMap = false;
    if (this.phase === 'boot-wait' || this.phase === 'idle') {
      this._lastTime = null;
      this._justReady = true;
      this.phase = 'boot-clear';
      this._progress = 0;
    }
  }

  _clearPrev(activeDrawable = null) {
    if (this._prevCanvas && this._prevCanvas !== activeDrawable && typeof this._prevCanvas.close === 'function') {
      this._prevCanvas.close();
    }
    this._hasPrev = false;
    this._prevCanvas = null;
    this._prevMeta = null;
  }

  _updatePrevCamera(dt, viewW, viewH, camera, timeSec) {
    if (!this._hasPrev || !camera) return;
    if (this.waitingForMap) {
      this._prevCam.x = camera.x;
      this._prevCam.y = camera.y;
      this._prevCam.zoom = camera.zoom;
      return;
    }
    if (!this._prevMeta || !this._prevMeta.followMenu) return;
    const m = this._prevMeta;
    const target = computeMenuCameraTarget(m.mapW, m.mapH, viewW, viewH, this._prevCam.zoom, m.landBounds, timeSec, camera.menuLookX, camera.menuLookY);
    const alpha = 1 - Math.exp(-MENU_CAMERA_DAMPING * dt);
    this._prevCam.x += (target.x - this._prevCam.x) * alpha;
    this._prevCam.y += (target.y - this._prevCam.y) * alpha;
  }

  _getPattern(ctx) {
    if (!this._pattern) {
      this._pattern = ctx.createPattern(getFogAssets().coreTile, 'repeat');
    }
    return this._pattern;
  }

  _drawWorldCanvas(ctx, viewW, viewH, camX, camY, camZoom, canvas) {
    if (!canvas) return;
    ctx.save();
    ctx.translate(viewW * 0.5 - camX * camZoom, viewH * 0.5 - camY * camZoom);
    ctx.scale(camZoom, camZoom);
    ctx.imageSmoothingEnabled = camZoom < 1.8;
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  }

  _renderCloudPass(ctx, viewW, viewH, coreLeft, coreRight, edgeW, visL, visR, timeSec, motionT, trailingOnly, detailAlpha = 1) {
    const scale = Math.min(0.5, 960 / Math.max(1, viewW), 540 / Math.max(1, viewH));
    const cw = Math.max(64, Math.round(viewW * scale));
    const ch = Math.max(64, Math.round(viewH * scale));
    if (this._cloudCanvas.width !== cw || this._cloudCanvas.height !== ch) {
      this._cloudCanvas.width = cw;
      this._cloudCanvas.height = ch;
      this._pattern = null;
    }

    const cctx = this._cloudCtx;
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, cw, ch);
    cctx.setTransform(cw / viewW, 0, 0, ch / viewH, 0, 0);

    if (visR > visL) {
      fillSwirlingCloudCore(cctx, this._getPattern(cctx), visL, 0, visR - visL, viewH, timeSec, detailAlpha);
    }
    drawCloudLayers(cctx, this._layoutIdx, coreLeft, coreRight, edgeW, viewW, viewH, timeSec, motionT, trailingOnly, detailAlpha);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this._cloudCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  stepAndRender(ctx, viewW, viewH, camera, baseCanvas, isTactical, now, drawNewWorldExtras = null) {
    let dt = this._lastTime === null ? 1 / 60 : Math.min(0.033, Math.max(0, (now - this._lastTime) * 0.001));
    if (this._justReady) {
      dt = Math.min(dt, 0.016);
      this._justReady = false;
    }
    this._lastTime = now;
    const timeSec = now * 0.001;

    if (this.phase === 'idle') {
      this._lastRevealX = viewW;
      return false;
    }

    const coreHalfW = Math.max(140, viewW * 0.18);
    const edgeW = Math.max(220, viewW * 0.28);
    const leadReach = edgeW * 0.96 + viewH * 0.46;
    const bgHex = isTactical ? '#122032' : '#172940';

    if (this.phase === 'boot-wait' || !baseCanvas) {
      const bootBlend = Math.min(1, 0.55 + (now - this._bootAt) / 220);
      this._lastRevealX = 0;
      this._renderCloudPass(ctx, viewW, viewH, -edgeW * 0.25, viewW + edgeW * 0.25, edgeW, 0, viewW, timeSec, 0.5, false, bootBlend);
      return true;
    }

    if (this.phase === 'boot-clear') {
      this._progress += dt / BOOT_DURATION;
      if (this._progress >= 1) {
        this.phase = 'idle';
        this._clearPrev();
        this._lastRevealX = viewW;
        return false;
      }
      const e = easeMotion(this._progress);
      const coreLeft = -edgeW * 0.2 + e * (viewW + leadReach + 70 + edgeW * 0.2);
      const bootBlend = Math.min(1, 0.55 + (now - this._bootAt) / 220);
      this._lastRevealX = Math.max(0, Math.min(viewW, coreLeft));

      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, viewW, viewH);
      this._drawWorldCanvas(ctx, viewW, viewH, camera.x, camera.y, camera.zoom, baseCanvas);
      if (drawNewWorldExtras) drawNewWorldExtras();

      const visL = Math.max(0, coreLeft);
      this._renderCloudPass(ctx, viewW, viewH, coreLeft, coreLeft + coreHalfW * 2, edgeW, visL, viewW, timeSec, e, true, bootBlend);
      return true;
    }

    this._updatePrevCamera(dt, viewW, viewH, camera, timeSec);

    const baseSpeed = 1 / SWEEP_DURATION;
    let targetSpeed = baseSpeed;
    if (this.waitingForMap && this._progress > HOLD_SOFT_START) {
      const remain = Math.max(0, (HOLD_PROGRESS - this._progress) / (HOLD_PROGRESS - HOLD_SOFT_START));
      targetSpeed = baseSpeed * Math.max(0.05, remain * remain);
    }
    const speedBlend = 1 - Math.exp(-(this.waitingForMap ? 5.5 : 7.0) * dt);
    this._sweepSpeed += (targetSpeed - this._sweepSpeed) * speedBlend;
    this._progress += this._sweepSpeed * dt;
    if (this.waitingForMap && this._progress > HOLD_PROGRESS) {
      this._progress = HOLD_PROGRESS;
    }

    if (!this.waitingForMap && this._progress >= 1) {
      this.phase = 'idle';
      this._clearPrev(baseCanvas);
      this._lastRevealX = viewW;
      return false;
    }

    const e = easeMotion(Math.min(1, this._progress));
    const startCenter = -(coreHalfW + leadReach);
    const centerX = startCenter + e * (viewW + coreHalfW + leadReach + 70 - startCenter);
    const coreLeft = centerX - coreHalfW;
    const coreRight = centerX + coreHalfW;

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, viewW, viewH);

    if (this.waitingForMap) {
      this._lastRevealX = 0;
      if (this._hasPrev) {
        this._drawWorldCanvas(ctx, viewW, viewH, this._prevCam.x, this._prevCam.y, this._prevCam.zoom, this._prevCanvas);
      }
    } else {
      const swapX = Math.max(0, Math.min(viewW, centerX));
      this._lastRevealX = swapX;
      if (this._hasPrev && swapX < viewW) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(swapX, 0, viewW - swapX, viewH);
        ctx.clip();
        this._drawWorldCanvas(ctx, viewW, viewH, this._prevCam.x, this._prevCam.y, this._prevCam.zoom, this._prevCanvas);
        ctx.restore();
      }
      if (swapX > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, swapX, viewH);
        ctx.clip();
        this._drawWorldCanvas(ctx, viewW, viewH, camera.x, camera.y, camera.zoom, baseCanvas);
        if (drawNewWorldExtras) drawNewWorldExtras();
        ctx.restore();
      }
    }

    const visL = Math.max(0, coreLeft);
    const visR = Math.min(viewW, coreRight);
    this._renderCloudPass(ctx, viewW, viewH, coreLeft, coreRight, edgeW, visL, visR, timeSec, e, false, 1);
    return true;
  }
}

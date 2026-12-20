/**
 * Rôle : Calque pixel de surbrillance douce des territoires alliés ou ciblés par une offre.
 * Exports : AllyHighlightLayer.
 * Dépendances : src/core/format.js.
 */

import { packRGBA } from '../core/format.js';

const FILL_GLOW_RELIEF = packRGBA(255, 255, 255, 44);
const FILL_GLOW_TACTICAL = packRGBA(255, 255, 255, 96);
const BORDER_GLOW_RELIEF = packRGBA(255, 255, 255, 188);
const BORDER_GLOW_TACTICAL = packRGBA(255, 255, 255, 250);

export class AllyHighlightLayer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.imageData = null;
    this.u32 = null;
    this.width = 0;
    this.height = 0;
    this._dirtyPixels = [];
    this._cacheKey = '';
    this._active = false;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.imageData = this.ctx.createImageData(width, height);
    this.u32 = new Uint32Array(this.imageData.data.buffer);
    this._dirtyPixels = [];
    this._cacheKey = '';
    this._active = false;
  }

  invalidate() {
    this._cacheKey = '';
  }

  clear() {
    if (!this._active && this._dirtyPixels.length === 0) return;
    for (let i = 0; i < this._dirtyPixels.length; i++) {
      this.u32[this._dirtyPixels[i]] = 0;
    }
    this._dirtyPixels.length = 0;
    this.ctx.putImageData(this.imageData, 0, 0);
    this._active = false;
    this._cacheKey = '';
  }

  draw(ctx, engine, hoverTile, focusEntityId = 0) {
    if (!this.u32 || engine.state !== 'PLAYING' || !engine.map || !engine.ownerGrid) {
      this.clear();
      return;
    }

    const { width, height } = engine.map;
    let targetIds = null;
    let cachePrefix = '';

    if (focusEntityId > 0) {
      const focused = engine.getEntity(focusEntityId);
      if (focused && focused.alive && focused.tileCount > 0) {
        targetIds = [focused.id];
        cachePrefix = `focus:${focused.id}`;
      }
    }

    if (!targetIds) {
      if (!hoverTile || hoverTile.x < 0 || hoverTile.x >= width || hoverTile.y < 0 || hoverTile.y >= height) {
        this.clear();
        return;
      }
      const ownerId = engine.ownerGrid[hoverTile.y * width + hoverTile.x];
      const hovered = ownerId !== 0 ? engine.getEntity(ownerId) : null;
      if (!hovered || !hovered.alive || hovered.type === 'bot') {
        this.clear();
        return;
      }
      const allyIds = engine.getEntityAllyIds(hovered.id);
      if (!allyIds || allyIds.length === 0) {
        this.clear();
        return;
      }
      targetIds = allyIds;
      cachePrefix = `allies:${hovered.id}`;
    }

    const nextKey = `${cachePrefix}|${targetIds.join(',')}|${engine.viewMode}`;
    if (nextKey !== this._cacheKey) {
      for (let i = 0; i < this._dirtyPixels.length; i++) {
        this.u32[this._dirtyPixels[i]] = 0;
      }
      this._dirtyPixels.length = 0;

      const owner = engine.ownerGrid;
      const isTactical = engine.viewMode === 'tactical';
      const fillCol = isTactical ? FILL_GLOW_TACTICAL : FILL_GLOW_RELIEF;
      const borderCol = isTactical ? BORDER_GLOW_TACTICAL : BORDER_GLOW_RELIEF;

      for (let a = 0; a < targetIds.length; a++) {
        const ally = engine.getEntity(targetIds[a]);
        if (!ally || !ally.alive || ally.tileCount === 0) continue;
        const minX = Math.max(0, ally.minX);
        const maxX = Math.min(width - 1, ally.maxX);
        const minY = Math.max(0, ally.minY);
        const maxY = Math.min(height - 1, ally.maxY);

        for (let y = minY; y <= maxY; y++) {
          const row = y * width;
          for (let x = minX; x <= maxX; x++) {
            const idx = row + x;
            if (owner[idx] !== ally.id) continue;
            const isBorder =
              x === 0 ||
              x === width - 1 ||
              y === 0 ||
              y === height - 1 ||
              owner[idx - 1] !== ally.id ||
              owner[idx + 1] !== ally.id ||
              owner[idx - width] !== ally.id ||
              owner[idx + width] !== ally.id;
            this.u32[idx] = isBorder ? borderCol : fillCol;
            this._dirtyPixels.push(idx);
          }
        }
      }

      this.ctx.putImageData(this.imageData, 0, 0);
      this._cacheKey = nextKey;
      this._active = this._dirtyPixels.length > 0;
    }

    if (!this._active) return;

    const pulse = 0.86 + 0.14 * Math.sin(performance.now() * 0.0042);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();
  }
}

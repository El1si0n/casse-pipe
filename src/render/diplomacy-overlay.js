/**
 * Rôle : Calque pixel de surbrillance douce des alliés, offres survolées et trêves post-trahison.
 * Exports : AllyHighlightLayer.
 * Dépendances : src/core/format.js.
 */

import { packRGBA } from '../core/format.js';

const FILL_GLOW_LANDSCAPE = packRGBA(255, 255, 255, 44);
const FILL_GLOW_POLITICAL = packRGBA(255, 255, 255, 96);
const BORDER_GLOW_LANDSCAPE = packRGBA(255, 255, 255, 188);
const BORDER_GLOW_POLITICAL = packRGBA(255, 255, 255, 250);
const DANGER_FILL_LANDSCAPE = packRGBA(255, 69, 58, 66);
const DANGER_FILL_POLITICAL = packRGBA(255, 69, 58, 120);
const DANGER_BORDER_LANDSCAPE = packRGBA(255, 105, 97, 228);
const DANGER_BORDER_POLITICAL = packRGBA(255, 105, 97, 255);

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

  _paintEntities(engine, ids, fillCol, borderCol) {
    const { width, height } = engine.map;
    const owner = engine.shownGrid;
    for (let a = 0; a < ids.length; a++) {
      const ent = engine.getEntity(ids[a]);
      if (!ent || !ent.alive || ent.tileCount === 0) continue;
      const minX = Math.max(0, ent.minX);
      const maxX = Math.min(width - 1, ent.maxX);
      const minY = Math.max(0, ent.minY);
      const maxY = Math.min(height - 1, ent.maxY);

      for (let y = minY; y <= maxY; y++) {
        const row = y * width;
        for (let x = minX; x <= maxX; x++) {
          const idx = row + x;
          if (owner[idx] !== ent.id) continue;
          const isBorder =
            x === 0 ||
            x === width - 1 ||
            y === 0 ||
            y === height - 1 ||
            owner[idx - 1] !== ent.id ||
            owner[idx + 1] !== ent.id ||
            owner[idx - width] !== ent.id ||
            owner[idx + width] !== ent.id;
          if (this.u32[idx] === 0) this._dirtyPixels.push(idx);
          this.u32[idx] = isBorder ? borderCol : fillCol;
        }
      }
    }
  }

  draw(ctx, engine, hoverTile, focusEntityId = 0) {
    if (!this.u32 || engine.state !== 'PLAYING' || !engine.map || !engine.ownerGrid) {
      this.clear();
      return;
    }

    const { width, height } = engine.map;
    const dangerIds = engine.getActiveBetrayalTruceIds();
    let whiteIds = null;
    let cachePrefix = '';

    if (focusEntityId > 0) {
      const focused = engine.getEntity(focusEntityId);
      if (focused && focused.alive && focused.tileCount > 0) {
        whiteIds = [focused.id];
        cachePrefix = `focus:${focused.id}`;
      }
    }

    if (!whiteIds && hoverTile && hoverTile.x >= 0 && hoverTile.x < width && hoverTile.y >= 0 && hoverTile.y < height) {
      const ownerId = engine.shownGrid[hoverTile.y * width + hoverTile.x];
      const hovered = ownerId !== 0 ? engine.getEntity(ownerId) : null;
      if (hovered && hovered.alive && hovered.type !== 'bot') {
        const allyIds = engine.getEntityAllyIds(hovered.id);
        if (allyIds && allyIds.length > 0) {
          whiteIds = allyIds;
          cachePrefix = `allies:${hovered.id}`;
        }
      }
    }

    if (!whiteIds && dangerIds.length === 0) {
      this.clear();
      return;
    }

    const nextKey = `${cachePrefix}|${whiteIds ? whiteIds.join(',') : ''}|d:${dangerIds.join(',')}|${engine.viewMode}`;
    if (nextKey !== this._cacheKey) {
      for (let i = 0; i < this._dirtyPixels.length; i++) {
        this.u32[this._dirtyPixels[i]] = 0;
      }
      this._dirtyPixels.length = 0;

      const isPolitical = engine.viewMode === 'political';
      if (whiteIds) {
        this._paintEntities(
          engine,
          whiteIds,
          isPolitical ? FILL_GLOW_POLITICAL : FILL_GLOW_LANDSCAPE,
          isPolitical ? BORDER_GLOW_POLITICAL : BORDER_GLOW_LANDSCAPE
        );
      }
      if (dangerIds.length > 0) {
        this._paintEntities(
          engine,
          dangerIds,
          isPolitical ? DANGER_FILL_POLITICAL : DANGER_FILL_LANDSCAPE,
          isPolitical ? DANGER_BORDER_POLITICAL : DANGER_BORDER_LANDSCAPE
        );
      }

      this.ctx.putImageData(this.imageData, 0, 0);
      this._cacheKey = nextKey;
      this._active = this._dirtyPixels.length > 0;
    }

    if (!this._active) return;

    const pulse = dangerIds.length > 0
      ? 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(performance.now() * 0.0065))
      : 0.86 + 0.14 * Math.sin(performance.now() * 0.0042);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();
  }
}

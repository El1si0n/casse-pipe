/**
 * Rôle : Calques saisonniers sous les territoires : manteau neigeux qui gagne les terres froides en hiver, terres détrempées sous la mousson.
 * Exports : SeasonOverlay.
 * Dépendances : src/core/format.js, src/game/seasons.js.
 */

import { packRGBA } from '../core/format.js';
import { tileSeasonExposure } from '../game/seasons.js';

const SNOW = [238, 242, 248];
const MONSOON = [34, 70, 84];
// Opacité au cœur de la saison, plus discrète en vues Politique et Géographie où la couleur porte l'information
const VIEW_ALPHA = { landscape: 0.62, political: 0.34, climate: 0.3 };

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export class SeasonOverlay {
  constructor() {
    this.map = null;
    this.snowCanvas = null;
    this.monsoonCanvas = null;
  }

  // Calques préparés une fois par carte : seule leur opacité suit ensuite la saison
  _build(map) {
    this.map = map;
    const { width, height } = map;
    this.snowCanvas = makeCanvas(width, height);
    this.monsoonCanvas = makeCanvas(width, height);
    const snowCtx = this.snowCanvas.getContext('2d');
    const wetCtx = this.monsoonCanvas.getContext('2d');
    const snowImg = snowCtx.createImageData(width, height);
    const wetImg = wetCtx.createImageData(width, height);
    const snow = new Uint32Array(snowImg.data.buffer);
    const wet = new Uint32Array(wetImg.data.buffer);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const ex = tileSeasonExposure(map, idx);
        if (!ex) continue;
        // Neige en plaques : le grain fait apparaître les premières taches avant le manteau complet
        const grain = ((x * 73856093) ^ (y * 19349663)) & 255;
        const cover = ex.cold * (0.78 + grain / 1160);
        if (cover > 0.04) snow[idx] = packRGBA(SNOW[0], SNOW[1], SNOW[2], Math.min(255, Math.round(cover * 255)));
        if (ex.wetTropic > 0.04) wet[idx] = packRGBA(MONSOON[0], MONSOON[1], MONSOON[2], Math.round(ex.wetTropic * 150));
      }
    }
    snowCtx.putImageData(snowImg, 0, 0);
    wetCtx.putImageData(wetImg, 0, 0);
  }

  // À appeler dans le repère monde (après translation et zoom de la caméra), avant les territoires
  draw(ctx, map, engine) {
    const season = engine.season;
    if (!map || !season || (season.winter <= 0.02 && season.monsoon <= 0.02)) return;
    if (this.map !== map) this._build(map);
    const viewAlpha = VIEW_ALPHA[engine.viewMode] ?? VIEW_ALPHA.landscape;
    const prevAlpha = ctx.globalAlpha;
    if (season.winter > 0.02) {
      ctx.globalAlpha = season.winter * viewAlpha;
      ctx.drawImage(this.snowCanvas, 0, 0);
    }
    if (season.monsoon > 0.02) {
      ctx.globalAlpha = season.monsoon * viewAlpha;
      ctx.drawImage(this.monsoonCanvas, 0, 0);
    }
    ctx.globalAlpha = prevAlpha;
  }
}

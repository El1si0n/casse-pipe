/**
 * Rôle : Calques saisonniers sous les territoires : neige, banquise et eaux douces gelées, qui avancent et reculent du même pas que l'hiver, terres détrempées sous la mousson.
 * Exports : SeasonOverlay.
 * Dépendances : src/config/seasons.js, src/config/terrain.js, src/core/format.js, src/core/noise.js, src/game/seasons.js, frost-layer.js, ice-texture.js, snow-texture.js. Lit les zones et les rivières de map.ice (src/game/sea-ice.js).
 */

import { FROST_FADE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import { packRGBA } from '../core/format.js';
import { createNoise2D } from '../core/noise.js';
import { tileSeasonExposure } from '../game/seasons.js';
import { FrostLayer } from './frost-layer.js';
import { freshIcePixel, seaIcePixel } from './ice-texture.js';
import { snowDrift, snowPixel } from './snow-texture.js';

const MONSOON = [34, 70, 84];
// Opacité par vue : la neige du Paysage est une vraie matière ; ailleurs la couleur porte l'information
const SNOW_ALPHA = { landscape: 1, political: 0.24, climate: 0.3 };
const ICE_ALPHA = { landscape: 1, political: 0.7, climate: 0.9 };
const MONSOON_ALPHA = { landscape: 0.62, political: 0.34, climate: 0.3 };
// Lignes de carte traitées à chaque étape de la préparation
const BUILD_ROWS = 12;

export class SeasonOverlay {
  constructor() {
    this.map = null;
    this.drift = createNoise2D(7411);
  }

  _begin(map) {
    const { width, height } = map;
    this.map = map;
    this.builtRows = 0;
    this.ice = undefined;
    this.frost = new FrostLayer(width, height);
    this.monsoon = document.createElement('canvas');
    this.monsoon.width = width;
    this.monsoon.height = height;
    this.monsoonImg = new ImageData(width, height);
    this.monsoonPx = new Uint32Array(this.monsoonImg.data.buffer);
  }

  /**
   * Prépare la neige, les glaces et la mousson pendant les temps morts ; true une fois la carte prête.
   * Sans cela, tout serait calculé d'un bloc au premier hiver. ice : eaux qui gèleront, s'il y en a.
   */
  prepare(map, ice, budgetMs) {
    if (this.map !== map) this._begin(map);
    if (this.ice !== (ice || null)) {
      this.ice = ice || null;
      this.steps = this._buildSteps();
    }
    const end = performance.now() + budgetMs;
    while (this.steps) {
      if (this.steps.next().done) this.steps = null;
      else if (performance.now() >= end) return false;
    }
    return true;
  }

  // Reprise pour d'autres glaces : les lignes de neige déjà faites le restent
  *_buildSteps() {
    const { map, ice, frost } = this;
    while (this.builtRows < map.height) {
      this._buildRows(this.builtRows, Math.min(map.height, this.builtRows + BUILD_ROWS));
      yield;
    }
    frost.clearIce();
    yield;
    if (ice) yield* this._placeIce();
    yield* frost.sort();
  }

  // Heure d'enneigement et couleur de chaque tuile, préparées une fois par carte
  _buildRows(y0, y1) {
    const { map, frost } = this;
    const { width, height } = map;
    // Terrain sans glace : la carte peut déjà être gelée, et ce calque sert toute l'année
    const terrain = map.ground || map.terrain;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const tid = terrain[idx];
        if (tid < TERRAIN.RIVER) continue;
        const ex = tileSeasonExposure(map, idx);
        if (!ex) continue;
        if (ex.wetTropic > 0.04) {
          this.monsoonPx[idx] = packRGBA(MONSOON[0], MONSOON[1], MONSOON[2], Math.round(ex.wetTropic * 150));
        }
        // Neiges éternelles déjà blanches, rivières laissées visibles
        if (tid === TERRAIN.RIVER || tid === TERRAIN.GLACIER || tid === TERRAIN.PEAK || ex.cold <= 0) continue;
        // Hiver nécessaire, bords en plaques
        const need = 1 - ex.cold * 0.8 + this.drift(x * 0.045, y * 0.045) * 0.1 + snowDrift(x, y) * 0.12;
        if (need <= 0.985) frost.place(idx, need, snowPixel(map, idx, x, y), false);
      }
    }
    this.builtRows = y1;
    if (y1 < height) return;
    this.monsoon.getContext('2d').putImageData(this.monsoonImg, 0, 0);
    this.monsoonImg = null;
    this.monsoonPx = null;
  }

  // Cases d'eau, chacune à l'heure où la glace la gagne dans sa zone
  *_placeIce() {
    const { map, ice, frost } = this;
    for (const { tiles, kind, winterStart, winterSpan } of ice.zones) {
      const pace = (winterSpan - FROST_FADE) / tiles.length;
      for (let i = 0; i < tiles.length; i++) {
        const color = kind === 'sea' ? seaIcePixel(map, tiles[i]) : freshIcePixel(map, tiles[i]);
        frost.place(tiles[i], winterStart + pace * i, color, true);
      }
      yield;
    }
    const { tiles, needs } = ice.rivers;
    for (let i = 0; i < tiles.length; i++) frost.place(tiles[i], needs[i], freshIcePixel(map, tiles[i]), true);
    yield;
  }

  // À appeler dans le repère monde (après translation et zoom de la caméra), avant les territoires
  draw(ctx, map, engine) {
    const { season } = engine;
    if (!map || !season || (season.winter === 0 && season.monsoon <= 0.02)) return;
    this.prepare(map, engine.rules.seaIce && map.ice, Infinity);
    const view = engine.viewMode in SNOW_ALPHA ? engine.viewMode : 'landscape';
    if (season.winter > 0) this.frost.draw(ctx, season.winter, SNOW_ALPHA[view], ICE_ALPHA[view]);
    if (season.monsoon > 0.02) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = season.monsoon * MONSOON_ALPHA[view];
      ctx.drawImage(this.monsoon, 0, 0);
      ctx.globalAlpha = prevAlpha;
    }
  }
}

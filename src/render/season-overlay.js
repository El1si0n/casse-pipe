/**
 * Rôle : Calques saisonniers sous les territoires : neige opaque dont la limite avance avec l'hiver, banquise qui prend et fond en continu, terres détrempées sous la mousson.
 * Exports : SeasonOverlay.
 * Dépendances : src/config/seasons.js, src/config/terrain.js, src/core/format.js, src/core/noise.js, src/game/seasons.js.
 */

import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import { clampByte, packRGBA } from '../core/format.js';
import { createNoise2D } from '../core/noise.js';
import { tileSeasonExposure } from '../game/seasons.js';

// Blancs retenus : noms des nations et journal, clairs, doivent rester lisibles par-dessus
const SNOW = [178, 188, 200];
const ICE = [112, 140, 162];
const MONSOON = [34, 70, 84];
// Opacité par vue : la neige du Paysage est une vraie matière ; ailleurs la couleur porte l'information
const SNOW_ALPHA = { landscape: 1, political: 0.4, climate: 0.45 };
const ICE_ALPHA = { landscape: 1, political: 0.7, climate: 0.9 };
const MONSOON_ALPHA = { landscape: 0.62, political: 0.34, climate: 0.3 };
// Paliers d'avancée du manteau neigeux : le calque n'est repeint qu'au changement de palier
const SNOW_STEPS = 48;
// Avancée du gel entre deux repeintes de la banquise : assez petite pour que le fondu paraisse continu
const ICE_REPAINT_STEP = 0.004;
// Lignes de carte traitées à chaque étape de la préparation
const BUILD_ROWS = 24;

function makeLayer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  return { canvas, ctx, img, px: new Uint32Array(img.data.buffer) };
}

function grainAt(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) & 255) / 255;
}

// Part de neige posée sur la tuile : les cimes des arbres percent le manteau, les terrains ouverts blanchissent
function snowDepth(tid, grain) {
  if (tid === TERRAIN.FOREST || tid === TERRAIN.TAIGA) return grain < 0.42 ? 0.22 : 0.74;
  if (tid === TERRAIN.MARSH) return grain < 0.25 ? 0.3 : 0.78;
  if (tid === TERRAIN.MOUNTAIN || tid === TERRAIN.HIGHLANDS) return 0.8;
  return 0.88;
}

export class SeasonOverlay {
  constructor() {
    this.map = null;
    this.builtRows = 0;
    this.snow = null;
    this.iceLayers = [];
    this.monsoon = null;
    this.snowThreshold = null;
    this.snowColor = null;
    this.snowStep = -1;
    this.iceSource = null;
  }

  _begin(map) {
    this.map = map;
    this.builtRows = 0;
    const { width, height } = map;
    this.snow = makeLayer(width, height);
    this.monsoon = makeLayer(width, height);
    this.snowThreshold = new Uint8Array(width * height);
    this.snowColor = new Uint32Array(width * height);
    this.snowStep = -1;
    this.iceSource = null;
    this.drift = createNoise2D(7411);
  }

  /**
   * Prépare la neige et la mousson pendant les temps morts, par bandes de lignes ; true une fois la carte prête.
   * Sans cela, tout serait calculé d'un bloc au premier hiver.
   */
  prepare(map, budgetMs) {
    if (this.map !== map) this._begin(map);
    const end = performance.now() + budgetMs;
    while (this.builtRows < map.height) {
      this._buildRows(this.builtRows, Math.min(map.height, this.builtRows + BUILD_ROWS));
      if (performance.now() >= end) break;
    }
    return this.builtRows >= map.height;
  }

  // Seuil d'enneigement et couleur de chaque tuile, préparés une fois par carte
  _buildRows(y0, y1) {
    const { map } = this;
    const { width, height, terrain, shade, landscapePixels } = map;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const tid = terrain[idx];
        if (tid === TERRAIN.SEA_ICE) continue;
        const ex = tileSeasonExposure(map, idx);
        if (!ex) continue;
        if (ex.wetTropic > 0.04) {
          this.monsoon.px[idx] = packRGBA(MONSOON[0], MONSOON[1], MONSOON[2], Math.round(ex.wetTropic * 150));
        }
        // Neiges éternelles déjà blanches, rivières laissées visibles
        if (tid === TERRAIN.RIVER || tid === TERRAIN.GLACIER || tid === TERRAIN.PEAK || ex.cold <= 0) continue;
        const grain = grainAt(x, y);
        // Hiver nécessaire : bords en plaques, fondus par le grain plutôt que par la transparence
        const need = 1 - ex.cold * 0.8 + this.drift(x * 0.045, y * 0.045) * 0.1 + (grain - 0.5) * 0.1;
        if (need > 0.985) continue;
        this.snowThreshold[idx] = Math.max(1, Math.round(need * SNOW_STEPS));

        const k = snowDepth(tid, grain);
        const light = Math.max(0.78, Math.min(1.06, 0.97 + (shade[idx] - 1) * 0.75)) + (grain - 0.5) * 0.025;
        const p = landscapePixels[idx];
        const mix = (base, s) => clampByte(base * (1 - k) + s * light * k);
        this.snowColor[idx] = packRGBA(mix(p & 255, SNOW[0]), mix((p >> 8) & 255, SNOW[1]), mix((p >> 16) & 255, SNOW[2]), 255);
      }
    }
    this.builtRows = y1;
    if (y1 >= height) this.monsoon.ctx.putImageData(this.monsoon.img, 0, 0);
  }

  _paintSnow(step) {
    this.snowStep = step;
    const { px, ctx, img } = this.snow;
    const thr = this.snowThreshold;
    const col = this.snowColor;
    for (let i = 0; i < px.length; i++) px[i] = thr[i] !== 0 && thr[i] <= step ? col[i] : 0;
    ctx.putImageData(img, 0, 0);
  }

  // Un petit calque par zone de gel, couleurs préparées une fois : plaques pâles parcourues de fractures bleutées,
  // liseré sombre là où l'eau ne gèle jamais
  _buildIce(ice) {
    this.iceSource = ice;
    this.iceLayers = ice.zones.map((zone) => {
      const layer = makeLayer(zone.maxX - zone.minX + 3, zone.maxY - zone.minY + 3);
      const color = Uint32Array.from(zone.tiles, (idx) => this._iceColorAt(ice.zoneAt, idx));
      return { zone, layer, color, solid: 0, reach: 0, front: 0 };
    });
  }

  _iceColorAt(zoneAt, idx) {
    const { width, terrain } = this.map;
    const x = idx % width;
    const y = (idx / width) | 0;
    const warpX = this.drift(x * 0.03 + 40, y * 0.03) * 0.5;
    const warpY = this.drift(x * 0.03, y * 0.03 + 170) * 0.5;
    const crack = Math.abs(this.drift(x * 0.024 + warpX, y * 0.024 + warpY));
    const openSea = (i) => zoneAt[i] === 0 && terrain[i] <= TERRAIN.SHALLOW_WATER;
    let k = 1 + this.drift(x * 0.02, y * 0.02 + 90) * 0.05 + (grainAt(x, y) - 0.5) * 0.04;
    if (crack < 0.022) k *= 0.84;
    if (openSea(idx - 1) || openSea(idx + 1) || openSea(idx - width) || openSea(idx + width)) k *= 0.86;
    return packRGBA(clampByte(ICE[0] * k), clampByte(ICE[1] * k), clampByte(ICE[2] * (0.35 + k * 0.65)), 0);
  }

  // Les cases étant triées par ordre de gel, seules celles en train de prendre ou de fondre sont repeintes
  _paintIce(entry) {
    const { zone, layer, color } = entry;
    const { tiles, minX, minY, front } = zone;
    const { width } = this.map;
    const w = layer.canvas.width;
    const n = tiles.length;
    const head = front * (1 + SEA_ICE.fade);
    const solid = Math.max(0, Math.min(n, Math.floor((head - SEA_ICE.fade) * n)));
    const reach = Math.min(n, Math.ceil(head * n));
    const to = Math.max(reach, entry.reach);
    for (let i = Math.min(solid, entry.solid); i < to; i++) {
      const a = Math.max(0, Math.min(1, (head - i / n) / SEA_ICE.fade));
      const at = (((tiles[i] / width) | 0) - minY + 1) * w + (tiles[i] % width) - minX + 1;
      layer.px[at] = a === 0 ? 0 : (color[i] | (Math.round(a * a * (3 - 2 * a) * 255) << 24)) >>> 0;
    }
    entry.solid = solid;
    entry.reach = reach;
    entry.front = front;
    layer.ctx.putImageData(layer.img, 0, 0);
  }

  _drawIce(ctx, ice) {
    if (this.iceSource !== ice) this._buildIce(ice);
    for (const entry of this.iceLayers) {
      const { front, minX, minY } = entry.zone;
      const moved = Math.abs(front - entry.front);
      if (moved >= ICE_REPAINT_STEP || (moved > 0 && (front === 0 || front === 1))) this._paintIce(entry);
      if (front > 0) ctx.drawImage(entry.layer.canvas, minX - 1, minY - 1);
    }
  }

  // À appeler dans le repère monde (après translation et zoom de la caméra), avant les territoires
  draw(ctx, map, engine) {
    const season = engine.season;
    const iceFront = map && map.ice ? map.ice.front : 0;
    if (!map || !season || (season.winter <= 0.02 && season.monsoon <= 0.02 && iceFront === 0)) return;
    if (this.map !== map || this.builtRows < map.height) this.prepare(map, Infinity);
    const view = engine.viewMode in SNOW_ALPHA ? engine.viewMode : 'landscape';
    const prevAlpha = ctx.globalAlpha;

    if (iceFront > 0) {
      ctx.globalAlpha = ICE_ALPHA[view];
      this._drawIce(ctx, map.ice);
    }
    // Un hiver extrême dépasse 1 : la neige est alors entière plus longtemps
    const step = Math.floor(Math.min(1, season.winter) * SNOW_STEPS);
    if (step > 0) {
      if (step !== this.snowStep) this._paintSnow(step);
      ctx.globalAlpha = SNOW_ALPHA[view];
      ctx.drawImage(this.snow.canvas, 0, 0);
    }
    if (season.monsoon > 0.02) {
      ctx.globalAlpha = season.monsoon * MONSOON_ALPHA[view];
      ctx.drawImage(this.monsoon.canvas, 0, 0);
    }
    ctx.globalAlpha = prevAlpha;
  }
}

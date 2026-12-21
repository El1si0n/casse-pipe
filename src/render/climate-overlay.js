/**
 * Rôle : Surcouche vectorielle de l'Atlas : vents dominants et courants côtiers (lecture Vents), sens de déplacement des plaques (lecture Plaques).
 * Exports : ClimateOverlay.
 * Dépendances : src/config/terrain.js, src/map/climate.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { coastalCurrentAt, latitudeOf, prevailingWind } from '../map/climate.js';

// Espacement visé à l'écran entre deux flèches, arrondi à une puissance de deux en monde pour éviter le scintillement au zoom
const WIND_SCREEN_SPACING = 60;
const COLD_CURRENT = 'rgba(122, 176, 226, 0.9)';
const WARM_CURRENT = 'rgba(222, 164, 96, 0.9)';
const WIND_STROKE = 'rgba(245, 245, 247, 0.5)';

function isSeaTile(map, idx) {
  const t = map.terrain[idx];
  return t === TERRAIN.DEEP_OCEAN || t === TERRAIN.SHALLOW_WATER;
}

function arrow(ctx, x, y, dx, dy, len, head) {
  const ex = x + dx * len;
  const ey = y + dy * len;
  ctx.moveTo(x - dx * len * 0.5, y - dy * len * 0.5);
  ctx.lineTo(ex - dx * len * 0.5, ey - dy * len * 0.5);
  const hx = ex - dx * len * 0.5;
  const hy = ey - dy * len * 0.5;
  ctx.moveTo(hx - dx * head - dy * head * 0.6, hy - dy * head + dx * head * 0.6);
  ctx.lineTo(hx, hy);
  ctx.lineTo(hx - dx * head + dy * head * 0.6, hy - dy * head - dx * head * 0.6);
}

export class ClimateOverlay {
  constructor() {
    this.map = null;
    this.rows = null;
    this.plateCentroids = null;
  }

  // Vent dominant par ligne, partagé avec l'inspecteur (src/map/climate.js)
  _build(map) {
    this.map = map;
    this.plateCentroids = null;
    const band = map.latitudeBand;
    this.rows = new Float32Array(map.height * 3);
    if (!band) return;
    for (let y = 0; y < map.height; y++) {
      const wind = prevailingWind(y, map.height, band);
      this.rows[y * 3] = wind.dx;
      this.rows[y * 3 + 1] = wind.dy;
      this.rows[y * 3 + 2] = wind.strength;
    }
  }

  _centroids(map) {
    const field = map.plateField;
    const sums = field.plates.map(() => ({ x: 0, y: 0, n: 0 }));
    for (let hy = 0; hy < field.hh; hy += 2) {
      for (let hx = 0; hx < field.hw; hx += 2) {
        const s = sums[field.ids[hy * field.hw + hx]];
        s.x += hx * 2;
        s.y += hy * 2;
        s.n++;
      }
    }
    return sums.map((s, i) => (s.n > 40 ? { x: s.x / s.n, y: s.y / s.n, plate: field.plates[i] } : null)).filter(Boolean);
  }

  // Repère monde (après translation et zoom de la caméra), au-dessus du fond et sous les territoires
  draw(ctx, map, engine, camera, viewW, viewH) {
    const lens = engine.climateLens;
    if (!map || engine.viewMode !== 'climate' || (lens !== 'winds' && lens !== 'plates')) return;
    if (this.map !== map) this._build(map);
    const zoom = camera.zoom;
    const x0 = Math.max(0, camera.x - viewW / (2 * zoom));
    const x1 = Math.min(map.width - 1, camera.x + viewW / (2 * zoom));
    const y0 = Math.max(0, camera.y - viewH / (2 * zoom));
    const y1 = Math.min(map.height - 1, camera.y + viewH / (2 * zoom));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (lens === 'plates') this._drawPlates(ctx, map, zoom);
    else this._drawAirAndSea(ctx, map, zoom, x0, x1, y0, y1);
    ctx.restore();
  }

  _drawAirAndSea(ctx, map, zoom, x0, x1, y0, y1) {
    const spacing = 16 * Math.pow(2, Math.max(0, Math.ceil(Math.log2(WIND_SCREEN_SPACING / zoom / 16))));
    const { width, coastDist } = map;
    const sx = Math.floor(x0 / spacing) * spacing + spacing * 0.5;
    const sy = Math.floor(y0 / spacing) * spacing + spacing * 0.5;

    // Vents : seulement au large, pour ne pas brouiller les côtes
    ctx.strokeStyle = WIND_STROKE;
    ctx.lineWidth = 1.3 / zoom;
    ctx.beginPath();
    for (let y = sy; y <= y1; y += spacing) {
      const row = y | 0;
      const strength = this.rows[row * 3 + 2];
      if (strength < 0.15) continue;
      for (let x = sx; x <= x1; x += spacing) {
        const idx = row * width + (x | 0);
        if (!isSeaTile(map, idx) || coastDist[idx] < 4) continue;
        arrow(ctx, x, y, this.rows[row * 3], this.rows[row * 3 + 1], spacing * 0.42 * strength, 4 / zoom);
      }
    }
    ctx.stroke();

    // Courants côtiers des basses latitudes : froid le long des façades ouest, chaud le long des façades est
    const band = map.latitudeBand;
    if (!band) return;
    const step = spacing * 0.5;
    const probe = Math.max(6, step * 0.6) | 0;
    ctx.lineWidth = 2 / zoom;
    for (const [color, cold] of [[COLD_CURRENT, true], [WARM_CURRENT, false]]) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let y = Math.floor(y0 / step) * step + step * 0.5; y <= y1; y += step) {
        const row = y | 0;
        const lat = latitudeOf(row / map.height, band);
        if (lat > 0.46) continue;
        const poleward = Math.sign(latitudeOf(Math.min(1, row / map.height + 0.01), band) - lat) || 1;
        for (let x = Math.floor(x0 / step) * step + step * 0.5; x <= x1; x += step) {
          const current = coastalCurrentAt(map, row * width + (x | 0), probe);
          if (current !== (cold ? 'cold' : 'warm')) continue;
          // Courant froid vers l'équateur, courant chaud vers le pôle
          const dy = cold ? -poleward : poleward;
          arrow(ctx, x, y, 0, dy, step * 0.7, 3 / zoom);
        }
      }
      ctx.stroke();
    }
  }

  _drawPlates(ctx, map, zoom) {
    if (!map.plateField) return;
    if (!this.plateCentroids) this.plateCentroids = this._centroids(map);
    const len = Math.min(map.width, map.height) * 0.09;
    ctx.strokeStyle = 'rgba(245, 245, 247, 0.92)';
    ctx.lineWidth = 2.2 / zoom;
    ctx.beginPath();
    for (const c of this.plateCentroids) {
      const speed = Math.hypot(c.plate.vx, c.plate.vy);
      if (speed < 1e-3) continue;
      arrow(ctx, c.x, c.y, c.plate.vx / speed, c.plate.vy / speed, len * (0.5 + speed * 0.5), 9 / zoom);
    }
    ctx.stroke();
  }
}

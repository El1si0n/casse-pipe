/**
 * Rôle : Primitives de forme : lobes continentaux, golfes/fjords et arcs (vieux massifs érodés, la tectonique active vient de plates.js), remplies par le module de chaque archétype.
 * Exports : buildTectonicPrimitives.
 * Dépendances : src/map/tectonics-continents.js, tectonics-pangea.js, tectonics-fjords.js, tectonics-archipelago.js, det-math.js.
 */

import * as DMath from '../core/det-math.js';
import { buildArchipelagoPrimitives } from './tectonics-archipelago.js';
import { buildContinentsPrimitives } from './tectonics-continents.js';
import { buildFjordsPrimitives } from './tectonics-fjords.js';
import { buildPangeaPrimitives } from './tectonics-pangea.js';

const BUILDERS = {
  continents: buildContinentsPrimitives,
  pangea: buildPangeaPrimitives,
  archipelago: buildArchipelagoPrimitives,
  fjords: buildFjordsPrimitives,
};

/**
 * Primitives du monde, dans un repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 * gain : agrandissement des terres (paramètre « Part des terres »), sans effet sur les tirages rng().
 * landRatio : part de la carte à faire émerger, que le niveau de la mer règle ensuite.
 */
export function buildTectonicPrimitives(archetype, aspect, rng, gain = 1) {
  const lobes = [];
  const bays = [];
  const mountainArcs = [];

  const pushLobe = (x, y, rx, ry, angle, strength) => {
    const cosA = DMath.cos(angle);
    const sinA = DMath.sin(angle);
    const rBound = Math.max(rx, ry) * 1.18;
    lobes.push({
      x, y, invRx: 1 / rx, invRy: 1 / ry, cosA, sinA, strength,
      minX: x - rBound, maxX: x + rBound, minY: y - rBound, maxY: y + rBound,
    });
  };

  const pushMountainArc = (x1, y1, x2, y2, w, h) => {
    const vx = x2 - x1;
    const vy = y2 - y1;
    mountainArcs.push({
      x1, y1, vx, vy,
      invLenSq: 1 / (vx * vx + vy * vy || 1e-6),
      maxD: w * 2.4, invMaxD: 1 / (w * 2.4), height: h,
    });
  };

  const pushTrench = (x1, y1, x2, y2, iw1, ow1, iw2, ow2, depth) => {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const pad = Math.max(ow1, ow2) + 0.032;
    bays.push({
      isFjord: true, x1, y1, vx, vy, invLenSq: 1 / (vx * vx + vy * vy || 1e-6),
      innerW1: iw1, outerW1: ow1, innerW2: iw2, outerW2: ow2, depth,
      minX: Math.min(x1, x2) - pad, maxX: Math.max(x1, x2) + pad,
      minY: Math.min(y1, y2) - pad, maxY: Math.max(y1, y2) + pad,
    });
  };

  const pushKinked = (cfg) => {
    let cx = cfg.x;
    let cy = cfg.y;
    let dir = cfg.angle;
    let branches = cfg.branches;
    const segLen = cfg.length / cfg.segments;
    for (let s = 0; s < cfg.segments; s++) {
      const t0 = s / cfg.segments;
      const t1 = (s + 1) / cfg.segments;
      const w0 = cfg.width * (1.0 - t0 * 0.56);
      const w1 = cfg.width * (1.0 - t1 * 0.56);
      const nx = cx + DMath.cos(dir) * segLen;
      const ny = cy + DMath.sin(dir) * segLen;
      pushTrench(cx, cy, nx, ny, w0 * 0.3, w0 * 1.15, w1 * 0.24, w1 * 1.04, cfg.depth * (1 - t0 * 0.14));
      if (branches > 0 && s < cfg.segments - 1 && (s > 0 || rng() < 0.72)) {
        const bAng = dir + (rng() < 0.5 ? -1 : 1) * (0.58 + rng() * 0.55);
        const bLen = cfg.length * (0.34 + rng() * 0.24);
        const frac = 0.45 + rng() * 0.45;
        const bx1 = cx + (nx - cx) * frac;
        const by1 = cy + (ny - cy) * frac;
        const bw = w1 * (0.72 + rng() * 0.2);
        pushTrench(bx1, by1, bx1 + DMath.cos(bAng) * bLen, by1 + DMath.sin(bAng) * bLen, bw * 0.28, bw * 1.08, bw * 0.2, bw * 0.85, cfg.depth * 0.9);
        branches--;
      }
      cx = nx;
      cy = ny;
      dir += (rng() - 0.5) * 0.82;
    }
  };

  const build = BUILDERS[archetype] || BUILDERS.continents;
  const landRatio = build(aspect, rng, gain, { pushLobe, pushKinked, pushMountainArc });
  return { lobes, bays, mountainArcs, landRatio };
}

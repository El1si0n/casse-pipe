/**
 * Rôle : Disposition des masses du type Continents : familles de silhouettes tirées par la graine (rivaux, trio, géant, chapelet, mer intérieure, isthme, croissant).
 * Exports : LAYOUT_FAMILIES, planContinents.
 * Dépendances : det-math.js, land-masses.js.
 */

import * as DMath from '../core/det-math.js';
import { addSmaller, arcMass, between, chainMass, closestPebbles, FRAME_AREA, pickCount, settle, TURN } from './land-masses.js';

// Chaque famille reçoit land (surface de terres à répartir) et rend ses masses
const FAMILIES = {
  /** Deux blocs, égaux ou non, de part et d'autre d'un bras de mer. */
  rivals(rng, aspect, land) {
    const major = between(rng, 0.46, 0.64);
    const ang = rng() * TURN;
    const cx = aspect * 0.5 + (rng() - 0.5) * 0.24;
    const cy = 0.5 + (rng() - 0.5) * 0.16;
    const masses = [major, 0.95 - major].map((share, k) => {
      const side = k === 0 ? 1 : -1;
      return chainMass(rng, {
        x: cx + DMath.cos(ang) * 0.42 * side, y: cy + DMath.sin(ang) * 0.3 * side,
        area: land * share, count: pickCount(rng, 2, 4),
      });
    });
    addSmaller(rng, masses, aspect, [land * 0.05]);
    return { masses };
  },

  /** Trois blocs inégaux, en triangle ou presque en ligne. */
  trio(rng, aspect, land) {
    const shares = [between(rng, 0.4, 0.5), between(rng, 0.28, 0.34)];
    shares.push(0.97 - shares[0] - shares[1]);
    const start = rng() * TURN;
    const flat = between(rng, 0.1, 0.36);
    const masses = shares.map((share, k) => {
      const t = start + (k / 3) * TURN + (rng() - 0.5) * 0.7;
      return chainMass(rng, {
        x: aspect * 0.5 + DMath.cos(t) * 0.5, y: 0.5 + DMath.sin(t) * flat, area: land * share, count: pickCount(rng, 2, 4),
      });
    });
    return { masses };
  },

  /** Un géant décentré et des terres bien plus petites au large. */
  giant(rng, aspect, land) {
    const major = between(rng, 0.6, 0.7);
    const masses = [chainMass(rng, {
      x: between(rng, 0.45, aspect - 0.45), y: between(rng, 0.38, 0.62), area: land * major, count: pickCount(rng, 3, 5), stride: 0.95,
    })];
    const rest = 1 - major;
    const cuts = rng() < 0.5 ? [0.5, 0.3, 0.2] : [0.38, 0.28, 0.2, 0.14];
    addSmaller(rng, masses, aspect, cuts.map((c) => land * rest * c));
    return { masses };
  },

  /** Quatre à six terres moyennes semées sur toute la carte. */
  scattered(rng, aspect, land) {
    const weights = Array.from({ length: pickCount(rng, 4, 6) }, () => between(rng, 0.6, 1.6));
    const sum = weights.reduce((acc, w) => acc + w, 0);
    const masses = [];
    addSmaller(rng, masses, aspect, weights.map((w) => (land * w) / sum));
    return { masses };
  },

  /** Une mer fermée par deux ou trois terres en anneau, dont les détroits, étroits ou béants, sont les seules portes. */
  innerSea(rng, aspect, land) {
    const rx = between(rng, 0.45, 0.6);
    const ry = between(rng, 0.3, 0.36);
    const cx = aspect * 0.5 + (rng() - 0.5) * (1.2 - rx * 2);
    const cy = 0.5 + (rng() - 0.5) * 0.06;
    const parts = pickCount(rng, 2, 3);
    const weights = Array.from({ length: parts }, () => between(rng, 0.5, 1.5));
    const doors = Array.from({ length: parts }, () => (rng() < 0.4 ? between(rng, 0.5, 1) : between(rng, 0.12, 0.3)));
    const sum = weights.reduce((acc, w) => acc + w, 0);
    const shore = TURN - doors.reduce((acc, d) => acc + d, 0);
    // Un anneau serré porte moins de terres, sinon elles combleraient sa mer : le reste part au large
    const ring = 1.18 * (rx + ry) - between(rng, 0.28, 0.35);
    const masses = [];
    let from = rng() * TURN;
    weights.forEach((w, k) => {
      const span = (w / sum) * shore;
      masses.push(arcMass(rng, {
        x: cx, y: cy, rx, ry, from, to: from + span, swell: 0.4,
        count: Math.max(2, Math.round((w / sum) * 9)), area: (land * ring * w) / sum,
      }));
      from += span + doors[k];
    });
    const rest = land * (0.97 - ring);
    addSmaller(rng, masses, aspect, ring < 0.72 ? [rest * 0.65, rest * 0.35] : [rest], { x: cx, y: cy, rx, ry });
    const basin = { x: cx, y: cy, length: rx * between(rng, 1, 1.25), width: ry * between(rng, 0.26, 0.38), angle: (rng() - 0.5) * 0.4 };
    const islet = rng() < 0.4 ? { x: cx, y: cy, r: between(rng, 0.03, 0.05) } : null;
    return { masses, basin, islet };
  },

  /** Deux blocs reliés par une langue de terre, et un troisième au large. */
  isthmus(rng, aspect, land) {
    const major = between(rng, 0.4, 0.5);
    const ang = (rng() - 0.5) * 1.5 + (rng() < 0.5 ? Math.PI : 0);
    const cx = aspect * 0.5 + (rng() - 0.5) * 0.14;
    const cy = 0.5 + (rng() - 0.5) * 0.12;
    const masses = [major, 0.84 - major].map((share, k) => {
      const side = k === 0 ? 1 : -1;
      return chainMass(rng, {
        x: cx + DMath.cos(ang) * 0.46 * side, y: cy + DMath.sin(ang) * 0.34 * side,
        area: land * share, count: pickCount(rng, 2, 3), stride: 0.9,
      });
    });
    addSmaller(rng, masses, aspect, [land * 0.12, land * 0.04]);
    return { masses, bridge: { from: masses[0], to: masses[1], bow: (rng() - 0.5) * 0.24 }, strait: between(rng, 0.13, 0.2) };
  },

  /** Un continent en croissant autour d'un grand golfe, une terre rivale devant l'ouverture. */
  crescent(rng, aspect, land) {
    const mouth = rng() * TURN;
    const open = between(rng, 2.1, 3.2);
    const cx = aspect * 0.5 - DMath.cos(mouth) * 0.16;
    const cy = 0.5 - DMath.sin(mouth) * 0.05;
    const major = between(rng, 0.6, 0.7);
    const masses = [arcMass(rng, {
      x: cx, y: cy, rx: between(rng, 0.38, 0.5), ry: between(rng, 0.27, 0.34), swell: 0.35,
      from: mouth + open * 0.5, to: mouth + TURN - open * 0.5, count: 6, area: land * major,
    })];
    masses.push(chainMass(rng, {
      x: cx + DMath.cos(mouth) * between(rng, 0.3, 0.75), y: cy + DMath.sin(mouth) * between(rng, 0.2, 0.4),
      area: land * (0.92 - major) * 0.72, count: pickCount(rng, 1, 3),
    }));
    addSmaller(rng, masses, aspect, [land * (0.92 - major) * 0.28]);
    return { masses };
  },
};

// Part de terres visée par chaque famille : les terres dispersées demandent plus d'eau autour d'elles
export const LAYOUT_FAMILIES = {
  rivals: { land: 0.33 },
  trio: { land: 0.33 },
  giant: { land: 0.35 },
  scattered: { land: 0.29 },
  innerSea: { land: 0.32 },
  isthmus: { land: 0.32 },
  crescent: { land: 0.33 },
};

/**
 * Plan des continents d'une carte : masses de galets posées et écartées, détroits à creuser entre voisines, et, selon la
 * famille, bassin (basin), îlot central (islet) ou langue de terre (bridge). landRatio : part de la carte à émerger.
 * gain : agrandissement demandé par le paramètre « Part des terres », sans effet sur les tirages rng().
 */
export function planContinents(aspect, rng, gain = 1) {
  const names = Object.keys(LAYOUT_FAMILIES);
  const family = names[Math.floor(rng() * names.length)];
  const landRatio = LAYOUT_FAMILIES[family].land * between(rng, 0.94, 1.06) * gain;
  const plan = FAMILIES[family](rng, aspect, landRatio * aspect * FRAME_AREA);
  const strait = plan.strait || between(rng, 0.045, 0.11);
  settle(plan.masses, aspect, strait);

  const straits = [];
  for (let i = 0; i < plan.masses.length; i++) {
    for (let j = i + 1; j < plan.masses.length; j++) {
      if (plan.bridge && i === 0 && j === 1) continue;
      const near = closestPebbles(plan.masses[i], plan.masses[j]);
      if (near.gap < 0.16) straits.push(near);
    }
  }
  return { ...plan, family, landRatio, straits };
}

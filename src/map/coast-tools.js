/**
 * Rôle : Outils communs aux mondes dessinés par galets : point de côte au hasard, terres d'une masse, chaîne de montagnes le long de points.
 * Exports : findCoast, raiseMass, pushRange.
 * Dépendances : land-masses.js, det-math.js.
 */

import * as DMath from '../core/det-math.js';
import { between, TURN } from './land-masses.js';

const COAST_TRIES = 14;

/** Point de côte tiré au hasard : un galet d'au moins minRadius et une direction (ang) dans laquelle aucun autre ne le couvre ; accept filtre les points. */
export function findCoast(pebbles, rng, minRadius = 0, accept = null) {
  let spot = null;
  for (let k = 0; k < COAST_TRIES; k++) {
    const p = pebbles[Math.floor(rng() * pebbles.length)];
    const ang = rng() * TURN;
    if (spot || p.r < minRadius) continue;
    const x = p.x + DMath.cos(ang) * p.r * 1.12;
    const y = p.y + DMath.sin(ang) * p.r * 1.12;
    if (pebbles.some((q) => q !== p && DMath.sq(x - q.x) + DMath.sq(y - q.y) < q.r * q.r * 1.1)) continue;
    if (!accept || accept({ p, ang, x, y })) spot = { p, ang, x, y };
  }
  return spot;
}

/** Terres d'une masse : une ellipse un peu bosselée par galet. */
export function raiseMass({ pebbles }, rng, pushLobe) {
  for (const p of pebbles) {
    pushLobe(p.x, p.y, p.r * between(rng, 1.02, 1.22), p.r * between(rng, 0.86, 1), rng() * Math.PI, between(rng, 0.92, 1));
  }
}

/** Chaîne brisée le long d'une suite de points, plus basse à ses deux bouts. */
export function pushRange(points, rng, width, height, pushMountainArc) {
  for (let k = 1; k < points.length; k++) {
    const isEnd = k === 1 || k === points.length - 1;
    pushMountainArc(points[k - 1].x, points[k - 1].y, points[k].x, points[k].y, width, height * (isEnd ? 0.86 : 1) * between(rng, 0.9, 1));
  }
}

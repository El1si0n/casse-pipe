/**
 * Rôle : Bras de mer creusés dans les masses de terre : détroits entre voisines et golfes tracés d'un point à un autre.
 * Exports : digStrait, digCut.
 * Dépendances : det-math.js, land-masses.js. Tranchées posées par pushKinked (tectonics.js).
 */

import * as DMath from '../core/det-math.js';
import { between } from './land-masses.js';

/** Détroit entre deux masses voisines (closestPebbles) : creusé depuis le point de contact vers les deux bouts. */
export function digStrait({ p, q, dist, gap }, rng, pushKinked) {
  const t = (p.r + gap * 0.5) / dist;
  const x = p.x + (q.x - p.x) * t;
  const y = p.y + (q.y - p.y) * t;
  const across = DMath.atan2(q.y - p.y, q.x - p.x) + Math.PI * 0.5;
  const width = between(rng, 0.034, 0.052);
  for (const side of [0, Math.PI]) {
    pushKinked({
      x, y, angle: across + side + (rng() - 0.5) * 0.3, length: Math.min(p.r, q.r) * 1.7 + 0.08,
      segments: 2, width, depth: 0.95, branches: 0,
    });
  }
}

/** Bras de mer de (x1, y1) à (x2, y2), sinueux, plus large à son départ. */
export function digCut({ x1, y1, x2, y2, width }, rng, pushKinked) {
  pushKinked({
    x: x1, y: y1, angle: DMath.atan2(y2 - y1, x2 - x1) + (rng() - 0.5) * 0.2, length: DMath.hypot(x2 - x1, y2 - y1),
    segments: 3, width, depth: 0.95, branches: rng() < 0.4 ? 1 : 0,
  });
}

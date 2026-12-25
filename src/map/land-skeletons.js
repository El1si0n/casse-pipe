/**
 * Rôle : Terres dessinées par leur squelette : galets semés le long d'une courbe, largeur ondulante, puis calage de l'ensemble dans le cadre.
 * Exports : trace, strip, swelling, fitToFrame.
 * Dépendances : det-math.js, land-masses.js. Un squelette se dessine autour de (0, 0).
 */

import * as DMath from '../core/det-math.js';
import { between, FRAME_PAD, TURN, unionArea } from './land-masses.js';

const FIT_STEPS = 6;

/** Galets semés le long d'une courbe, de t = 0 à 1 ; radius(t) : largeur relative de la terre à cet endroit. */
export function trace(rng, count, at, radius, wobble = 0.05) {
  return Array.from({ length: count }, (_, k) => {
    const t = count > 1 ? k / (count - 1) : 0.5;
    const [x, y] = at(t);
    return { x: x + (rng() - 0.5) * wobble, y: y + (rng() - 0.5) * wobble, r: radius(t) * between(rng, 0.88, 1.14) };
  });
}

/** Bande de terre de longueur 2 * half, inclinée de lean, cintrée de bow, autour de (x, y). */
export function strip(rng, count, { x, y, half, lean, bow }, radius, wobble = 0.03) {
  const ux = DMath.cos(lean);
  const uy = DMath.sin(lean);
  return trace(rng, count, (t) => {
    const s = t * 2 - 1;
    const b = bow * (1 - s * s);
    return [x + ux * half * s - uy * b, y + uy * half * s + ux * b];
  }, radius, wobble);
}

/** Largeur qui ondule le long du tracé : provinces massives et étranglements, jamais deux fois aux mêmes endroits. */
export function swelling(rng, depth) {
  const turns = between(rng, 0.7, 2.2);
  const phase = rng() * TURN;
  return (t) => 1 + depth * DMath.cos(phase + t * turns * TURN);
}

// Étendue des galets sur un axe, et marge des galets extrêmes
function reachOf(pebbles, axis) {
  let lo = pebbles[0];
  let hi = pebbles[0];
  for (const p of pebbles) {
    if (p[axis] - p.r < lo[axis] - lo.r) lo = p;
    if (p[axis] + p.r > hi[axis] + hi.r) hi = p;
  }
  return { min: lo[axis] - lo.r, max: hi[axis] + hi.r, core: hi[axis] - lo[axis], rims: lo.r + hi.r };
}

/**
 * Cale les squelettes (groups : pebbles, et share, part de la surface) dans le cadre : les rayons s'ajustent à la surface voulue,
 * les axes trop longs se resserrent, puis la place restante décale le tout (shiftX, shiftY de 0 à 1). Les bras de mer (cuts : de
 * x1, y1 vers x2, y2) suivent le même mouvement. Rend une masse par squelette.
 */
export function fitToFrame({ groups, cuts = [] }, area, aspect, shiftX, shiftY) {
  const all = groups.flatMap((g) => g.pebbles);
  const room = { x: aspect - FRAME_PAD * 2, y: 1 - FRAME_PAD * 2 };
  const squeeze = (axis, k) => {
    for (const p of all) p[axis] *= k;
    for (const c of cuts) {
      c[`${axis}1`] *= k;
      c[`${axis}2`] *= k;
    }
  };
  for (let step = 0; step < FIT_STEPS; step++) {
    // Seuls les rayons changent, à petits pas : le squelette garde sa forme
    for (const { pebbles, share } of groups) {
      const k = DMath.pow(Math.sqrt((area * share) / unionArea(pebbles)), 1.3);
      for (const p of pebbles) p.r *= k;
    }
    for (const axis of ['x', 'y']) {
      const { min, max, core, rims } = reachOf(all, axis);
      if (max - min > room[axis] && core > 1e-3) squeeze(axis, Math.max(0.55, (room[axis] - rims) / core));
    }
  }
  const move = (axis, shift) => {
    const { min, max } = reachOf(all, axis);
    const spare = room[axis] - (max - min);
    const by = FRAME_PAD - min + (spare > 0 ? spare * shift : spare * 0.5);
    for (const p of all) p[axis] += by;
    for (const c of cuts) {
      c[`${axis}1`] += by;
      c[`${axis}2`] += by;
    }
  };
  move('x', shiftX);
  move('y', shiftY);
  return { masses: groups.map(({ pebbles, share }) => ({ pebbles, area: area * share })), cuts };
}

/**
 * Rôle : Primitives de forme du type Fjords : terres, fjords alignés sur les failles, crêtes côtières et semis d'îlots posés sur le plan de fjord-layouts.js.
 * Exports : buildFjordsPrimitives.
 * Dépendances : fjord-layouts.js, land-masses.js, coast-tools.js, sea-cuts.js, det-math.js. Repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 */

import * as DMath from '../core/det-math.js';
import { findCoast, pushRange, raiseMass } from './coast-tools.js';
import { planFjords } from './fjord-layouts.js';
import { between, pickCount } from './land-masses.js';
import { digCut, digStrait } from './sea-cuts.js';

// Écart gardé entre deux entrées de fjord : en deçà, elles se rejoignent et emportent la côte
const MOUTH_GAP = 0.06;
const FJORD_MIN_RADIUS = 0.05;
// Masse assez vaste pour porter une chaîne (surface du repère)
const RANGE_AREA = 0.035;

// Le point regarde-t-il le large où s'ouvrent les fjords de ce monde ?
function facesSea({ face, center }, { p, ang, x, y }) {
  if (!face) return true;
  if (face === 'outer') return DMath.hypot(x - center.x, y - center.y) > DMath.hypot(p.x - center.x, p.y - center.y) + p.r * 0.4;
  return DMath.cos(ang) * face.x + DMath.sin(ang) * face.y > 0.25;
}

// Écart d'angle ramené entre -π/2 et π/2 : une faille n'a pas de sens
function towardGrain(dir, grain) {
  let d = grain - dir;
  while (d > Math.PI * 0.5) d -= Math.PI;
  while (d < -Math.PI * 0.5) d += Math.PI;
  return d;
}

/** Fjords longs et étroits, ramifiés, qui suivent les failles plutôt que la perpendiculaire à la côte. */
function carveFjords(plan, pebbles, rng, pushKinked) {
  const count = pickCount(rng, 22, 34);
  const pull = between(rng, 0.45, 0.8);
  const mouths = [];
  for (let k = 0; k < count; k++) {
    // Quelques fjords s'ouvrent aussi sur la côte la plus douce
    const isStray = rng() < 0.12;
    const spot = findCoast(pebbles, rng, FJORD_MIN_RADIUS, (s) => (
      (isStray || facesSea(plan, s)) && !mouths.some((m) => DMath.hypot(m.x - s.x, m.y - s.y) < MOUTH_GAP)
    ));
    const stretch = between(rng, 0.95, 1.65);
    const sway = (rng() - 0.5) * 0.4;
    const width = between(rng, 0.026, 0.044);
    const depth = between(rng, 0.88, 1);
    const bends = rng() < 0.5 ? 3 : 2;
    const branches = pickCount(rng, 0, 2);
    if (!spot) continue;
    mouths.push(spot);
    const inward = spot.ang + Math.PI;
    const bias = plan.grain === null ? 0 : towardGrain(inward, plan.grain) * pull;
    pushKinked({
      // Entrée un peu au large : la côte réelle déborde du galet
      x: spot.x + DMath.cos(spot.ang) * spot.p.r * 0.14, y: spot.y + DMath.sin(spot.ang) * spot.p.r * 0.14,
      angle: inward + bias + sway, length: Math.min(0.34, spot.p.r * stretch),
      segments: bends, width, depth, branches,
    });
  }
}

/** Crêtes le long de chaque masse, rejetées vers la côte aux fjords quand il y en a une. */
function raiseCrests(plan, rng, pushMountainArc) {
  for (const { pebbles, area } of plan.masses) {
    const lift = between(rng, 0.15, 0.5);
    const width = between(rng, 0.034, 0.052);
    const height = between(rng, 0.4, 0.52);
    // Une terre sur cinq n'a que les reliefs de la tectonique active
    if (rng() < 0.2 || area < RANGE_AREA) continue;
    const first = pebbles[0];
    const last = pebbles[pebbles.length - 1];
    const along = DMath.atan2(last.y - first.y, last.x - first.x);
    const side = { x: -DMath.sin(along), y: DMath.cos(along) };
    const points = pebbles.map((p) => {
      const push = plan.face && plan.face !== 'outer' ? plan.face : side;
      return { x: p.x + push.x * p.r * lift + (rng() - 0.5) * p.r * 0.4, y: p.y + push.y * p.r * lift + (rng() - 0.5) * p.r * 0.4 };
    });
    pushRange(points, rng, width, height, pushMountainArc);
  }
}

/** Semis d'îlots allongés devant la côte aux fjords (skjærgård), par paquets, et quelques rochers perdus. */
function strewSkerries(plan, pebbles, rng, pushLobe) {
  const clusters = pickCount(rng, 3, 6);
  for (let k = 0; k < clusters; k++) {
    const spot = findCoast(pebbles, rng, FJORD_MIN_RADIUS, (s) => facesSea(plan, s));
    const count = pickCount(rng, 2, 5);
    for (let i = 0; i < count; i++) {
      const r = between(rng, 0.013, 0.027);
      const stretch = between(rng, 1.4, 2.4);
      const off = between(rng, 0.045, 0.1);
      const slide = (i - (count - 1) * 0.5) * between(rng, 0.05, 0.075);
      const turn = (rng() - 0.5) * 0.6;
      if (!spot) continue;
      const x = spot.x + DMath.cos(spot.ang) * off - DMath.sin(spot.ang) * slide;
      const y = spot.y + DMath.sin(spot.ang) * off + DMath.cos(spot.ang) * slide;
      pushLobe(x, y, r * stretch, r * 0.7, spot.ang + Math.PI * 0.5 + turn, 0.84);
    }
  }
}

/** Remplit les listes par les fonctions push et renvoie la part de la carte que le niveau de la mer doit laisser émerger. */
export function buildFjordsPrimitives(aspect, rng, gain, { pushLobe, pushKinked, pushMountainArc }) {
  const plan = planFjords(aspect, rng, gain);
  const pebbles = plan.masses.flatMap((mass) => mass.pebbles);
  for (const mass of plan.masses) raiseMass(mass, rng, pushLobe);
  carveFjords(plan, pebbles, rng, pushKinked);
  for (const cut of plan.cuts) digCut(cut, rng, pushKinked);
  for (const strait of plan.straits) digStrait(strait, rng, pushKinked);
  raiseCrests(plan, rng, pushMountainArc);
  strewSkerries(plan, pebbles, rng, pushLobe);
  return plan.landRatio;
}

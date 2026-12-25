/**
 * Rôle : Primitives de forme du type Archipel : îles, caps, criques, crêtes volcaniques et semis d'îlots posés sur le plan de archipelago-layouts.js.
 * Exports : buildArchipelagoPrimitives.
 * Dépendances : archipelago-layouts.js, land-masses.js, coast-tools.js, sea-cuts.js, det-math.js. Repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 */

import * as DMath from '../core/det-math.js';
import { planArchipelago } from './archipelago-layouts.js';
import { findCoast, pushRange, raiseMass } from './coast-tools.js';
import { between, pickCount } from './land-masses.js';
import { digStrait } from './sea-cuts.js';

// Surfaces du repère : île assez vaste pour des caps et des criques, puis pour une crête
const SHAPED_AREA = 0.008;
const CREST_AREA = 0.014;
const COVE_MIN_RADIUS = 0.045;

/** Caps effilés et criques : une île tropicale n'est jamais ronde. */
function shapeCoasts({ pebbles, area }, rng, ragged, pushLobe, pushKinked) {
  if (area < SHAPED_AREA) return;
  const capes = pickCount(rng, 1, 3);
  for (let k = 0; k < capes; k++) {
    const spot = findCoast(pebbles, rng);
    const reach = between(rng, 0.5, 1);
    const girth = between(rng, 0.24, 0.42);
    const lean = (rng() - 0.5) * 1.1;
    if (!spot) continue;
    const { p, ang } = spot;
    pushLobe(p.x + DMath.cos(ang) * p.r * (0.9 + reach * 0.3), p.y + DMath.sin(ang) * p.r * (0.9 + reach * 0.3), p.r * reach, p.r * girth, ang + lean, 0.88);
  }
  const coves = Math.round(between(rng, 0.4, 1.4) + ragged * Math.min(2.5, area * 40));
  for (let k = 0; k < coves; k++) {
    const spot = findCoast(pebbles, rng, COVE_MIN_RADIUS);
    if (!spot) continue;
    pushKinked({
      x: spot.x, y: spot.y, angle: spot.ang + Math.PI + (rng() - 0.5) * 0.9, length: spot.p.r * between(rng, 0.6, 1.1),
      segments: 2, width: between(rng, 0.018, 0.034), depth: between(rng, 0.6, 0.85), branches: 0,
    });
  }
}

/** Échine volcanique de chaque île ; certaines, coralliennes, restent basses. */
function raiseSpines(masses, rng, pushMountainArc) {
  for (const { pebbles, area } of masses) {
    const width = between(rng, 0.022, 0.036);
    const height = between(rng, 0.3, 0.42);
    if (rng() < 0.3 || area < CREST_AREA) continue;
    const points = pebbles.map((p) => ({ x: p.x + (rng() - 0.5) * p.r * 0.7, y: p.y + (rng() - 0.5) * p.r * 0.7 }));
    pushRange(points, rng, width, height, pushMountainArc);
  }
}

/** Traînées d'îlots et de cayes qui partent des côtes. */
function strewCays(pebbles, rng, pushLobe) {
  const strings = pickCount(rng, 5, 9);
  for (let k = 0; k < strings; k++) {
    const spot = findCoast(pebbles, rng);
    const count = pickCount(rng, 1, 4);
    const lean = (rng() - 0.5) * 2;
    const step = between(rng, 0.04, 0.065);
    for (let i = 0; i < count; i++) {
      const r = between(rng, 0.012, 0.024) * (1 - i * 0.12);
      const stretch = between(rng, 1.1, 2);
      const turn = (rng() - 0.5) * 1.2;
      if (!spot) continue;
      const dir = spot.ang + lean * 0.5;
      const dist = 0.045 + i * step;
      pushLobe(spot.x + DMath.cos(dir) * dist, spot.y + DMath.sin(dir) * dist, r * stretch, r * 0.75, dir + turn, 0.82);
    }
  }
}

/** Remplit les listes par les fonctions push et renvoie la part de la carte que le niveau de la mer doit laisser émerger. */
export function buildArchipelagoPrimitives(aspect, rng, gain, { pushLobe, pushKinked, pushMountainArc }) {
  const plan = planArchipelago(aspect, rng, gain);
  const ragged = rng();
  for (const mass of plan.masses) raiseMass(mass, rng, pushLobe);
  for (const mass of plan.masses) shapeCoasts(mass, rng, ragged, pushLobe, pushKinked);
  for (const strait of plan.straits) digStrait(strait, rng, pushKinked);
  raiseSpines(plan.masses, rng, pushMountainArc);
  strewCays(plan.masses.flatMap((mass) => mass.pebbles), rng, pushLobe);
  return plan.landRatio;
}

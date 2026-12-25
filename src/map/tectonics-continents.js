/**
 * Rôle : Primitives de forme du type Continents : masses, péninsules, golfes, détroits, chaînes et îles posés sur le plan de continent-layouts.js.
 * Exports : buildContinentsPrimitives.
 * Dépendances : continent-layouts.js, land-masses.js, sea-cuts.js, det-math.js. Repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 */

import * as DMath from '../core/det-math.js';
import { planContinents } from './continent-layouts.js';
import { between, TURN } from './land-masses.js';
import { digStrait } from './sea-cuts.js';

// Masse assez vaste pour porter péninsules, golfes et montagnes (surface du repère)
const LARGE_AREA = 0.1;

// Direction qui s'éloigne du centre de la masse, vue du galet p : le large
function outward(mass, p, rng) {
  let cx = 0;
  let cy = 0;
  for (const q of mass.pebbles) {
    cx += q.x;
    cy += q.y;
  }
  const dx = p.x - cx / mass.pebbles.length;
  const dy = p.y - cy / mass.pebbles.length;
  if (DMath.hypot(dx, dy) < p.r * 0.25) return rng() * TURN;
  return DMath.atan2(dy, dx) + (rng() - 0.5) * 2.2;
}

function shapeMass(mass, rng, ragged, { pushLobe, pushKinked, pushMountainArc }) {
  const { pebbles, area } = mass;
  for (const p of pebbles) {
    pushLobe(p.x, p.y, p.r * between(rng, 1.02, 1.24), p.r * between(rng, 0.84, 1), rng() * Math.PI, between(rng, 0.92, 1));
  }
  if (area < LARGE_AREA) return;
  const scale = Math.sqrt(area / Math.PI);

  // Péninsules : longues et effilées, ou larges et courtes
  const capes = Math.round(between(rng, 0.4, 3.4));
  for (let k = 0; k < capes; k++) {
    const p = pebbles[Math.floor(rng() * pebbles.length)];
    const ang = outward(mass, p, rng);
    const reach = scale * between(rng, 0.32, 0.62);
    pushLobe(
      p.x + DMath.cos(ang) * (p.r + reach * 0.35), p.y + DMath.sin(ang) * (p.r + reach * 0.35),
      reach, scale * between(rng, 0.12, 0.26), ang + (rng() - 0.5) * 0.8, between(rng, 0.84, 0.92)
    );
  }

  // Golfes, plus nombreux et plus profonds sur les cartes aux côtes déchiquetées
  const gulfs = Math.round(between(rng, 0.6, 1.6) + ragged * 2.4);
  for (let k = 0; k < gulfs; k++) {
    const p = pebbles[Math.floor(rng() * pebbles.length)];
    const ang = outward(mass, p, rng);
    pushKinked({
      x: p.x + DMath.cos(ang) * p.r * 1.2, y: p.y + DMath.sin(ang) * p.r * 1.2,
      angle: ang + Math.PI + (rng() - 0.5) * 0.9,
      length: scale * between(rng, 0.4, 0.7 + ragged * 0.5),
      segments: 2 + (rng() < ragged ? 1 : 0),
      width: scale * between(rng, 0.07, 0.15),
      depth: between(rng, 0.5, 0.78),
      branches: rng() < 0.3 + ragged * 0.5 ? 1 : 0,
    });
  }

  // Vieille chaîne le long de la masse, au cœur ou rejetée vers une côte ; certaines terres n'en ont pas
  if (rng() < 0.2) return;
  const offset = (rng() - 0.5) * 0.9;
  const width = scale * between(rng, 0.11, 0.17);
  const height = between(rng, 0.38, 0.5);
  const first = pebbles[0];
  const last = pebbles[pebbles.length - 1];
  const ang = pebbles.length > 1 ? DMath.atan2(last.y - first.y, last.x - first.x) : rng() * TURN;
  const line = pebbles.length > 1 ? pebbles : [
    { x: first.x - DMath.cos(ang) * first.r * 0.6, y: first.y - DMath.sin(ang) * first.r * 0.6, r: first.r },
    { x: first.x + DMath.cos(ang) * first.r * 0.6, y: first.y + DMath.sin(ang) * first.r * 0.6, r: first.r },
  ];
  const crest = line.map((p) => ({
    x: p.x - DMath.sin(ang) * p.r * offset + (rng() - 0.5) * p.r * 0.3,
    y: p.y + DMath.cos(ang) * p.r * offset + (rng() - 0.5) * p.r * 0.3,
  }));
  for (let k = 1; k < crest.length; k++) {
    pushMountainArc(crest[k - 1].x, crest[k - 1].y, crest[k].x, crest[k].y, width, height * between(rng, 0.85, 1));
  }
}

// Langue de terre courbe entre les deux galets les plus proches des masses reliées
function layBridge({ from, to, bow }, rng, pushLobe) {
  let ends = null;
  for (const p of from.pebbles) {
    for (const q of to.pebbles) {
      const dist = DMath.hypot(q.x - p.x, q.y - p.y);
      if (!ends || dist - p.r - q.r < ends.gap) ends = { p, q, dist, gap: dist - p.r - q.r };
    }
  }
  const { p, q, dist } = ends;
  const mx = (p.x + q.x) * 0.5 - ((q.y - p.y) / dist) * bow;
  const my = (p.y + q.y) * 0.5 + ((q.x - p.x) / dist) * bow;
  const width = between(rng, 0.042, 0.058);
  for (const end of [p, q]) {
    const len = DMath.hypot(end.x - mx, end.y - my);
    pushLobe((end.x + mx) * 0.5, (end.y + my) * 0.5, len * 0.62, width, DMath.atan2(end.y - my, end.x - mx), 0.95);
  }
}

// Îles côtières (Sicile, Madagascar) et îles perdues en haute mer
function scatterIslands(plan, aspect, rng, pushLobe) {
  const count = Math.round(between(rng, 1, 8));
  for (let k = 0; k < count; k++) {
    let x = between(rng, 0.08, aspect - 0.08);
    let y = between(rng, 0.08, 0.92);
    let ang = rng() * Math.PI;
    if (rng() < 0.65) {
      const mass = plan.masses[Math.floor(rng() * plan.masses.length)];
      const p = mass.pebbles[Math.floor(rng() * mass.pebbles.length)];
      const dir = outward(mass, p, rng);
      const dist = p.r * 1.12 + between(rng, 0.05, 0.12);
      x = p.x + DMath.cos(dir) * dist;
      y = p.y + DMath.sin(dir) * dist;
      ang = dir + Math.PI * 0.5 + (rng() - 0.5) * 0.7;
    }
    const r = between(rng, 0.022, 0.046);
    pushLobe(x, y, r * between(rng, 1.1, 1.9), r * between(rng, 0.6, 0.95), ang, between(rng, 0.78, 0.88));
  }
}

/** Remplit les listes par les fonctions push et renvoie la part de la carte que le niveau de la mer doit laisser émerger. */
export function buildContinentsPrimitives(aspect, rng, gain, push) {
  const plan = planContinents(aspect, rng, gain);
  // Caractère des côtes de tout ce monde : lisses et massives, ou déchiquetées
  const ragged = rng();
  for (const mass of plan.masses) shapeMass(mass, rng, ragged, push);
  if (plan.bridge) layBridge(plan.bridge, rng, push.pushLobe);
  for (const strait of plan.straits) digStrait(strait, rng, push.pushKinked);
  if (plan.basin) {
    const { x, y, length, width, angle } = plan.basin;
    // Un îlot au milieu du bassin : la mer se creuse alors de part et d'autre
    const start = plan.islet ? plan.islet.r + width * 1.2 : 0;
    for (const side of [0, Math.PI]) {
      push.pushKinked({
        x: x + DMath.cos(angle + side) * start, y: y + DMath.sin(angle + side) * start,
        angle: angle + side, length: length * 0.5 - start * 0.6, segments: 2, width, depth: 0.95, branches: 0,
      });
    }
  }
  scatterIslands(plan, aspect, rng, push.pushLobe);
  if (plan.islet) push.pushLobe(plan.islet.x, plan.islet.y, plan.islet.r * 1.4, plan.islet.r, rng() * Math.PI, 0.9);
  return plan.landRatio;
}

/**
 * Rôle : Primitives de forme du type Pangée : supercontinent, caps, golfes, chaînes de suture et guirlandes d'îles posés sur le plan de pangea-layouts.js.
 * Exports : buildPangeaPrimitives.
 * Dépendances : pangea-layouts.js, land-masses.js, coast-tools.js, sea-cuts.js, det-math.js. Repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 */

import * as DMath from '../core/det-math.js';
import { findCoast, pushRange, raiseMass } from './coast-tools.js';
import { between, pickCount, TURN } from './land-masses.js';
import { planPangea } from './pangea-layouts.js';
import { digCut, digStrait } from './sea-cuts.js';

// Un golfe secondaire ne s'ouvre que dans une province assez large pour ne pas être coupée en deux
const GULF_MIN_RADIUS = 0.12;

// Caps et presqu'îles : quelques longues pointes, ou des avancées trapues
function pushCapes(pebbles, rng, pushLobe) {
  const count = pickCount(rng, 2, 6);
  for (let k = 0; k < count; k++) {
    const spot = findCoast(pebbles, rng);
    const reach = between(rng, 0.09, 0.2);
    const girth = between(rng, 0.035, 0.075);
    const lean = (rng() - 0.5) * 0.9;
    const strength = between(rng, 0.84, 0.92);
    if (!spot) continue;
    const { p, ang } = spot;
    pushLobe(p.x + DMath.cos(ang) * (p.r + reach * 0.35), p.y + DMath.sin(ang) * (p.r + reach * 0.35), reach, girth, ang + lean, strength);
  }
}

function pushGulfs(pebbles, rng, ragged, pushKinked) {
  const count = Math.round(between(rng, 1, 2.6) + ragged * 3);
  for (let k = 0; k < count; k++) {
    const spot = findCoast(pebbles, rng, GULF_MIN_RADIUS);
    if (!spot) continue;
    const { p, ang, x, y } = spot;
    pushKinked({
      x, y, angle: ang + Math.PI + (rng() - 0.5) * 0.8,
      length: p.r * between(rng, 0.6, 1 + ragged * 0.4),
      segments: 2, width: between(rng, 0.024, 0.05), depth: between(rng, 0.55, 0.8),
      branches: rng() < 0.3 + ragged * 0.5 ? 1 : 0,
    });
  }
}

/**
 * Chaînes nées des collisions qui ont soudé le supercontinent : une dorsale suit le squelette sur une partie de sa longueur,
 * des sutures le barrent d'une côte à l'autre et séparent ses provinces.
 */
function raiseSutures(pebbles, rng, pushMountainArc) {
  if (rng() < 0.75) {
    const size = Math.min(pebbles.length, pickCount(rng, 3, 6));
    const start = Math.floor(rng() * (pebbles.length - size + 1));
    const offset = (rng() - 0.5) * 1.1;
    const run = pebbles.slice(start, start + size);
    const first = run[0];
    const last = run[run.length - 1];
    const ang = DMath.atan2(last.y - first.y, last.x - first.x);
    const crest = run.map((p) => ({
      x: p.x - DMath.sin(ang) * p.r * offset + (rng() - 0.5) * p.r * 0.35,
      y: p.y + DMath.cos(ang) * p.r * offset + (rng() - 0.5) * p.r * 0.35,
    }));
    pushRange(crest, rng, between(rng, 0.04, 0.062), between(rng, 0.38, 0.48), pushMountainArc);
  }
  const sutures = pickCount(rng, 1, 3);
  for (let k = 0; k < sutures; k++) {
    const p = pebbles[Math.floor(rng() * pebbles.length)];
    const ang = rng() * TURN;
    const bow = (rng() - 0.5) * p.r * 0.9;
    const half = p.r * between(rng, 0.7, 1);
    const points = [-1, 0, 1].map((s) => ({
      x: p.x + DMath.cos(ang) * half * s - DMath.sin(ang) * bow * (s === 0 ? 1 : 0),
      y: p.y + DMath.sin(ang) * half * s + DMath.cos(ang) * bow * (s === 0 ? 1 : 0),
    }));
    pushRange(points, rng, between(rng, 0.034, 0.055), between(rng, 0.34, 0.46), pushMountainArc);
  }
}

// Guirlandes d'îles le long d'une côte (Japon, Antilles), et quelques îles isolées
function strewIslands(pebbles, rng, pushLobe) {
  const strings = pickCount(rng, 0, 2);
  for (let k = 0; k < strings; k++) {
    const spot = findCoast(pebbles, rng);
    const count = pickCount(rng, 3, 5);
    const gap = between(rng, 0.07, 0.12);
    const step = between(rng, 0.075, 0.1) * (rng() < 0.5 ? 1 : -1);
    for (let i = 0; i < count; i++) {
      const r = between(rng, 0.018, 0.034);
      const stretch = between(rng, 1.2, 1.9);
      const strength = between(rng, 0.78, 0.88);
      if (!spot) continue;
      // L'arc épouse le galet : chaque île est à la même distance de la côte
      const orbit = spot.p.r * 1.12 + gap;
      const a = spot.ang + ((i - (count - 1) * 0.5) * step) / orbit;
      pushLobe(spot.p.x + DMath.cos(a) * orbit, spot.p.y + DMath.sin(a) * orbit, r * stretch, r * 0.8, a + Math.PI * 0.5, strength);
    }
  }
  const loose = pickCount(rng, 0, 4);
  for (let k = 0; k < loose; k++) {
    const spot = findCoast(pebbles, rng);
    const dist = between(rng, 0.06, 0.16);
    const r = between(rng, 0.02, 0.042);
    const stretch = between(rng, 1.1, 1.8);
    const ang = rng() * Math.PI;
    if (spot) pushLobe(spot.x + DMath.cos(spot.ang) * dist, spot.y + DMath.sin(spot.ang) * dist, r * stretch, r * 0.8, ang, 0.84);
  }
}

/** Remplit les listes par les fonctions push et renvoie la part de la carte que le niveau de la mer doit laisser émerger. */
export function buildPangeaPrimitives(aspect, rng, gain, { pushLobe, pushKinked, pushMountainArc }) {
  const plan = planPangea(aspect, rng, gain);
  const { pebbles } = plan.masses[0];
  // Caractère des côtes de tout ce monde : lisses et massives, ou déchiquetées
  const ragged = rng();
  for (const mass of plan.masses) raiseMass(mass, rng, pushLobe);
  pushCapes(pebbles, rng, pushLobe);
  pushGulfs(pebbles, rng, ragged, pushKinked);
  for (const cut of plan.cuts) digCut(cut, rng, pushKinked);
  for (const strait of plan.straits) digStrait(strait, rng, pushKinked);
  raiseSutures(pebbles, rng, pushMountainArc);
  strewIslands(pebbles, rng, pushLobe);
  return plan.landRatio;
}

/**
 * Rôle : Géométrie des masses de terre, suites de galets (cercles) : tracé, mise à l'échelle sur une surface, écartement et maintien dans le cadre.
 * Exports : TURN, FRAME_AREA, FRAME_PAD, between, pickCount, chainMass, arcMass, unionArea, closestPebbles, listStraits, settle, addSmaller.
 * Dépendances : det-math.js. Repère vrai, sans étirement : x de 0 à aspect, y de 0 à 1.
 */

import * as DMath from '../core/det-math.js';

export const TURN = Math.PI * 2;
// La carte déborde du repère (marge océanique de coastline.js) : sa surface dans l'unité des galets
export const FRAME_AREA = 1 / (0.84 * 0.82);
// Écart gardé avec le bord : au-delà, la marge océanique rognerait les côtes en ligne droite
export const FRAME_PAD = 0.055;
const SETTLE_STEPS = 60;

// Tirages de base
export const between = (rng, min, max) => min + rng() * (max - min);
export const pickCount = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

/** Masse de count galets enchaînés depuis (x, y), centrée sur ce point ; bend la courbe, stride l'étire. */
export function chainMass(rng, { x, y, area, count, bend = 1.1, stride = 1.05 }) {
  const pebbles = [];
  let dir = rng() * TURN;
  const curl = rng() < 0.5 ? -1 : 1;
  let px = 0;
  let py = 0;
  let last = 0;
  for (let k = 0; k < count; k++) {
    const r = between(rng, 0.72, 1.2);
    if (k > 0) {
      const step = (last + r) * 0.5 * stride * between(rng, 0.85, 1.15);
      px += DMath.cos(dir) * step;
      py += DMath.sin(dir) * step;
      dir += curl * bend * between(rng, 0.1, 1) + (rng() - 0.5) * 0.5;
    }
    last = r;
    pebbles.push({ x: px, y: py, r });
  }
  return placeMass(pebbles, x, y, area);
}

/** Masse suivant l'arc d'ellipse de from à to (radians) autour de (x, y) ; swell, au plus 1, y fait alterner renflements et étranglements. */
export function arcMass(rng, { x, y, rx, ry, from, to, count, area, swell }) {
  const pebbles = [];
  for (let k = 0; k < count; k++) {
    const t = from + ((k + 0.5) / count) * (to - from) + (rng() - 0.5) * 0.12;
    const pull = between(rng, 0.9, 1.1);
    pebbles.push({ x: x + DMath.cos(t) * rx * pull, y: y + DMath.sin(t) * ry * pull, r: between(rng, 1 - swell, 1 + swell) });
  }
  // L'arc garde sa taille : seuls les rayons s'ajustent à la surface voulue
  const sum = pebbles.reduce((acc, p) => acc + p.r * p.r, 0);
  const k = Math.sqrt((area * 1.12) / (Math.PI * sum));
  for (const p of pebbles) p.r *= k;
  return { pebbles, area };
}

/** Surface de l'union des galets, comptée sur une grille de 36 points de côté. */
export function unionArea(pebbles) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pebbles) {
    minX = Math.min(minX, p.x - p.r);
    maxX = Math.max(maxX, p.x + p.r);
    minY = Math.min(minY, p.y - p.r);
    maxY = Math.max(maxY, p.y + p.r);
  }
  const N = 36;
  const sx = (maxX - minX) / N;
  const sy = (maxY - minY) / N;
  let inside = 0;
  for (let j = 0; j < N; j++) {
    const y = minY + (j + 0.5) * sy;
    for (let i = 0; i < N; i++) {
      const x = minX + (i + 0.5) * sx;
      if (pebbles.some((p) => DMath.sq(x - p.x) + DMath.sq(y - p.y) < p.r * p.r)) inside++;
    }
  }
  return inside * sx * sy;
}

// Mise à l'échelle sur la surface voulue et centrage en (x, y)
function placeMass(pebbles, x, y, area) {
  const k = Math.sqrt(area / unionArea(pebbles));
  let cx = 0;
  let cy = 0;
  let weight = 0;
  for (const p of pebbles) {
    cx += p.x * p.r * p.r;
    cy += p.y * p.r * p.r;
    weight += p.r * p.r;
  }
  cx /= weight;
  cy /= weight;
  return { pebbles: pebbles.map((p) => ({ x: x + (p.x - cx) * k, y: y + (p.y - cy) * k, r: p.r * k })), area };
}

/** Deux galets les plus proches de deux masses, et l'eau qui les sépare (négative s'ils se recouvrent). */
export function closestPebbles(a, b) {
  let best = null;
  for (const p of a.pebbles) {
    for (const q of b.pebbles) {
      const dist = DMath.hypot(q.x - p.x, q.y - p.y) || 1e-6;
      const gap = dist - p.r - q.r;
      if (!best || gap < best.gap) best = { p, q, dist, gap };
    }
  }
  return best;
}

// Tous les couples de galets presque voisins de deux masses : un long bras de mer se creuse sur toute sa longueur
function facingPebbles(a, b, limit) {
  const pairs = [];
  for (const p of a.pebbles) {
    const near = closestPebbles({ pebbles: [p] }, b);
    if (near.gap < limit) pairs.push(near);
  }
  return pairs;
}

/** Détroits à creuser entre masses voisines ; les tight premières, serrées les unes contre les autres, le sont sur toute leur longueur. */
export function listStraits(masses, tight = 0) {
  const straits = [];
  for (let i = 0; i < masses.length; i++) {
    for (let j = i + 1; j < masses.length; j++) {
      if (j < tight) straits.push(...facingPebbles(masses[i], masses[j], 0.09));
      else {
        const near = closestPebbles(masses[i], masses[j]);
        if (near.gap < 0.14) straits.push(near);
      }
    }
  }
  return straits;
}

function shiftMass(mass, dx, dy) {
  for (const p of mass.pebbles) {
    p.x += dx;
    p.y += dy;
  }
}

/** Repousse les masses qui se touchent (les plus petites cèdent le plus), puis les ramène dans le cadre. */
export function settle(masses, aspect, strait) {
  for (let step = 0; step < SETTLE_STEPS; step++) {
    for (let i = 0; i < masses.length; i++) {
      for (let j = i + 1; j < masses.length; j++) {
        const a = masses[i];
        const b = masses[j];
        const { p, q, dist, gap } = closestPebbles(a, b);
        const lack = strait - gap;
        if (lack <= 0) continue;
        const ux = (q.x - p.x) / dist;
        const uy = (q.y - p.y) / dist;
        const shareB = a.area / (a.area + b.area);
        shiftMass(a, -ux * lack * (1 - shareB) * 0.7, -uy * lack * (1 - shareB) * 0.7);
        shiftMass(b, ux * lack * shareB * 0.7, uy * lack * shareB * 0.7);
      }
    }
    for (const mass of masses) {
      let left = 0;
      let right = 0;
      let top = 0;
      let bottom = 0;
      for (const p of mass.pebbles) {
        left = Math.max(left, FRAME_PAD + p.r - p.x);
        right = Math.max(right, p.x + p.r - (aspect - FRAME_PAD));
        top = Math.max(top, FRAME_PAD + p.r - p.y);
        bottom = Math.max(bottom, p.y + p.r - (1 - FRAME_PAD));
      }
      // Masse plus grande que le cadre : centrée, elle déborde autant de chaque côté
      shiftMass(mass, left && right ? (left - right) * 0.5 : left - right, top && bottom ? (top - bottom) * 0.5 : top - bottom);
    }
  }
}

// Position libre la plus éloignée des masses déjà posées et du bassin à garder ouvert, parmi quelques tirages
function openSpot(rng, masses, aspect, basin, tries = 12) {
  let best = null;
  for (let k = 0; k < tries; k++) {
    const x = between(rng, 0.12, aspect - 0.12);
    const y = between(rng, 0.12, 0.88);
    let room = Infinity;
    if (basin && DMath.sq((x - basin.x) / basin.rx) + DMath.sq((y - basin.y) / basin.ry) < 1) room = -1;
    for (const m of masses) for (const p of m.pebbles) room = Math.min(room, DMath.hypot(x - p.x, y - p.y) - p.r);
    if (!best || room > best.room) best = { x, y, room };
  }
  return best;
}

/** Ajoute une masse par surface de areas, chacune à l'endroit le plus dégagé ; basin : ellipse à garder ouverte. */
export function addSmaller(rng, masses, aspect, areas, basin = null) {
  for (const area of areas) {
    const spot = openSpot(rng, masses, aspect, basin);
    masses.push(chainMass(rng, { x: spot.x, y: spot.y, area, count: pickCount(rng, 1, 3) }));
  }
}

/**
 * Rôle : Partage d'un front continu en parts de longueur raisonnable, en conservant les parts déjà connues (hystérésis).
 * Exports : partitionFront.
 * Dépendances : src/core/det-math.js (fonctions pures appelées par front-sectors.js).
 */

import * as DMath from '../core/det-math.js';

// Étendue maximale (en tuiles) d'un front nouveau avant d'être scindé en deux fronts logiques
const FRONT_MAX_SPAN = 40;
// Un front déjà suivi n'est scindé que bien au-delà, et deux fronts voisins ne fusionnent que bien en deçà :
// sans cet écart, un front proche de la limite se scindait et fusionnait sans cesse.
const TRACKED_MAX_SPAN = 56;
const MERGE_SPAN = 32;
// Taille minimale (points de frontière) de chaque moitié pour accepter la coupe
const MIN_PART_POINTS = 8;
// Un front suivi réduit à moins de points que cela est absorbé par son voisin
const MIN_TRACKED_POINTS = 3;
const MAX_DEPTH = 8;

// Coupe au milieu de l'étendue projetée sur l'axe principal : un tracé plié
// (côte sud puis côte est) donne deux fronts, une ligne courte reste unique.
function splitLongFront(pts, maxSpan, out = [], depth = 0) {
  const n = pts.length;
  if (depth >= MAX_DEPTH || n < MIN_PART_POINTS * 2) {
    out.push(pts);
    return out;
  }

  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) { mx += pts[i].x; my += pts[i].y; }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = pts[i].x - mx;
    const dy = pts[i].y - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  // Axe principal (vecteur propre dominant de la covariance 2x2)
  const theta = 0.5 * DMath.atan2(2 * sxy, sxx - syy);
  const ax = DMath.cos(theta);
  const ay = DMath.sin(theta);

  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = (pts[i].x - mx) * ax + (pts[i].y - my) * ay;
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  if (hi - lo <= maxSpan) {
    out.push(pts);
    return out;
  }

  const cut = (lo + hi) * 0.5;
  const ptsA = [];
  const ptsB = [];
  for (let i = 0; i < n; i++) {
    const t = (pts[i].x - mx) * ax + (pts[i].y - my) * ay;
    (t < cut ? ptsA : ptsB).push(pts[i]);
  }
  if (ptsA.length < MIN_PART_POINTS || ptsB.length < MIN_PART_POINTS) {
    out.push(pts);
    return out;
  }
  splitLongFront(ptsA, FRONT_MAX_SPAN, out, depth + 1);
  splitLongFront(ptsB, FRONT_MAX_SPAN, out, depth + 1);
  return out;
}

function nearestDistSq(pts, x, y) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d2 = DMath.sq(pts[i].x - x) + DMath.sq(pts[i].y - y);
    if (d2 < best) best = d2;
  }
  return best;
}

function jointSpan(a, b) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const pts of [a, b]) {
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].x < x0) x0 = pts[i].x;
      if (pts[i].x > x1) x1 = pts[i].x;
      if (pts[i].y < y0) y0 = pts[i].y;
      if (pts[i].y > y1) y1 = pts[i].y;
    }
  }
  return DMath.hypot(x1 - x0, y1 - y0);
}

// Chaque point rejoint le repère le plus proche ; un repère presque vide est abandonné à ses voisins
function shareByAnchors(pts, anchors) {
  let kept = anchors;
  for (;;) {
    const parts = kept.map((a) => ({ id: a.id, x: a.x, y: a.y, pts: [] }));
    for (let i = 0; i < pts.length; i++) {
      let best = parts[0];
      let bestD2 = Infinity;
      for (let k = 0; k < parts.length; k++) {
        const d2 = DMath.sq(pts[i].x - parts[k].x) + DMath.sq(pts[i].y - parts[k].y);
        if (d2 < bestD2) { bestD2 = d2; best = parts[k]; }
      }
      best.pts.push(pts[i]);
    }
    if (parts.length === 1) return parts;
    const weakest = parts.reduce((w, p) => (p.pts.length < w.pts.length ? p : w));
    if (weakest.pts.length >= MIN_TRACKED_POINTS) return parts;
    kept = kept.filter((a) => a.id !== weakest.id);
  }
}

/**
 * Partage les points d'un front en parts { id, pts }. anchors : repères { id, x, y } des parts connues.
 * Une part connue garde son id ; une part nouvelle reçoit 0.
 */
export function partitionFront(pts, anchors) {
  if (anchors.length === 0) return splitLongFront(pts, FRONT_MAX_SPAN).map((part) => ({ id: 0, pts: part }));

  const shared = shareByAnchors(pts, anchors);
  for (let i = 0; i < shared.length; i++) {
    for (let j = shared.length - 1; j > i; j--) {
      if (jointSpan(shared[i].pts, shared[j].pts) >= MERGE_SPAN) continue;
      const [host, guest] = shared[i].pts.length >= shared[j].pts.length ? [shared[i], shared[j]] : [shared[j], shared[i]];
      shared[i] = { ...host, pts: host.pts.concat(guest.pts) };
      shared.splice(j, 1);
    }
  }

  const out = [];
  for (let i = 0; i < shared.length; i++) {
    const { id, x, y } = shared[i];
    const pieces = splitLongFront(shared[i].pts, TRACKED_MAX_SPAN);
    // Après une scission, le morceau le plus proche de l'ancien repère reste le front d'origine
    let heir = 0;
    let bestD2 = Infinity;
    for (let k = 0; k < pieces.length && pieces.length > 1; k++) {
      const d2 = nearestDistSq(pieces[k], x, y);
      if (d2 < bestD2) { bestD2 = d2; heir = k; }
    }
    for (let k = 0; k < pieces.length; k++) out.push({ id: k === heir ? id : 0, pts: pieces[k] });
  }
  return out;
}

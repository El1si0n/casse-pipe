/**
 * Rôle : Découpe un front continu trop long en fronts distincts (bissection récursive sur son axe principal).
 * Exports : splitLongFront, FRONT_MAX_SPAN.
 * Dépendances : aucune (fonction pure appelée par frontiers.js).
 */

// Étendue maximale (en tuiles) d'un front avant d'être scindé en deux fronts logiques
export const FRONT_MAX_SPAN = 40;
// Taille minimale (points de frontière) de chaque moitié pour accepter la coupe
const MIN_PART_POINTS = 8;
const MAX_DEPTH = 3;

/**
 * Scinde { pts, ePts } en une liste de parts { pts, ePts }.
 * Coupe au milieu de l'étendue projetée sur l'axe principal : un tracé plié
 * (côte sud puis côte est) donne deux fronts, une ligne courte reste unique.
 */
export function splitLongFront(pts, ePts, out = [], depth = 0) {
  const n = pts.length;
  if (depth >= MAX_DEPTH || n < MIN_PART_POINTS * 2) {
    out.push({ pts, ePts });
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
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ax = Math.cos(theta);
  const ay = Math.sin(theta);

  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = (pts[i].x - mx) * ax + (pts[i].y - my) * ay;
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  if (hi - lo <= FRONT_MAX_SPAN) {
    out.push({ pts, ePts });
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
    out.push({ pts, ePts });
    return out;
  }

  const ePtsA = [];
  const ePtsB = [];
  for (let i = 0; i < ePts.length; i++) {
    const t = (ePts[i].x - mx) * ax + (ePts[i].y - my) * ay;
    (t < cut ? ePtsA : ePtsB).push(ePts[i]);
  }

  splitLongFront(ptsA, ePtsA, out, depth + 1);
  splitLongFront(ptsB, ePtsB, out, depth + 1);
  return out;
}

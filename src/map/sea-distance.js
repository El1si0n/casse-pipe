/**
 * Rôle : Distance euclidienne de chaque case de mer à la terre la plus proche (transformée en deux passes) et terre retenue.
 * Exports : computeSeaDistance.
 * Dépendances : src/config/constants.js.
 */

import { SEA_LEVEL } from '../config/constants.js';

const FAR = 1e9;

// Propage à chaque case la terre la plus proche connue de ses voisines déjà visitées, puis garde la distance réelle :
// isobathes arrondies, sans les losanges d'une distance comptée case par case
function relax(dist, site, width, idx, x, y, nIdx) {
  const s = site[nIdx];
  if (s < 0) return;
  const dx = (s % width) - x;
  const dy = ((s / width) | 0) - y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < dist[idx]) {
    dist[idx] = d;
    site[idx] = s;
  }
}

export function computeSeaDistance(width, height, elevation) {
  const size = width * height;
  const dist = new Float32Array(size);
  const site = new Int32Array(size);
  for (let i = 0; i < size; i++) {
    const land = elevation[i] > SEA_LEVEL;
    dist[i] = land ? 0 : FAR;
    site[i] = land ? i : -1;
  }

  // Passe avant : voisins déjà parcourus au-dessus et à gauche
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (dist[idx] === 0) continue;
      if (y > 0) {
        if (x > 0) relax(dist, site, width, idx, x, y, idx - width - 1);
        relax(dist, site, width, idx, x, y, idx - width);
        if (x < width - 1) relax(dist, site, width, idx, x, y, idx - width + 1);
      }
      if (x > 0) relax(dist, site, width, idx, x, y, idx - 1);
    }
  }

  // Passe arrière : voisins au-dessous et à droite
  for (let y = height - 1; y >= 0; y--) {
    const row = y * width;
    for (let x = width - 1; x >= 0; x--) {
      const idx = row + x;
      if (dist[idx] === 0) continue;
      if (y < height - 1) {
        if (x < width - 1) relax(dist, site, width, idx, x, y, idx + width + 1);
        relax(dist, site, width, idx, x, y, idx + width);
        if (x > 0) relax(dist, site, width, idx, x, y, idx + width - 1);
      }
      if (x < width - 1) relax(dist, site, width, idx, x, y, idx + 1);
    }
  }

  // Carte sans terre : distance plafonnée, profondeur abyssale partout
  for (let i = 0; i < size; i++) if (dist[i] >= FAR) dist[i] = 4096;
  return { dist, site };
}

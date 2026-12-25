/**
 * Rôle : Fonctions pures de formatage (effectifs, chrono), écart entre deux infos d'une ligne et d'empaquetage couleur RGBA.
 * Exports : GAP, formatTroops, formatEstimate, formatClock, formatDelay, clampByte, packRGBA.
 * Dépendances : aucune.
 */

// Entre deux infos d'une même ligne : un espace large, jamais un signe (point médian, barre). Contrairement à plusieurs espaces,
// le navigateur ne le réduit pas ; même écart que dans l'inspecteur. Une info courte
// qui le suit s'écrit avec des espaces insécables (\u00a0), pour ne pas se couper en bout de ligne
export const GAP = '\u2003';

export function formatTroops(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  if (n >= 1000) return `${(n / 1000).toFixed(2)}K`;
  return String(Math.floor(n));
}

// Effectif mal connu : arrondi d'autant plus gros que l'erreur possible est grande (12K, 8.5K, 640)
export function formatEstimate(n, error) {
  if (n < 10) return String(Math.max(1, Math.round(n)));
  const step = 10 ** Math.floor(Math.log10(n)) * (error > 0.25 ? 0.5 : 0.1);
  const v = Math.round(n / step) * step;
  if (v >= 1000000) return `${Number((v / 1000000).toFixed(1))}M`;
  if (v >= 1000) return `${Number((v / 1000).toFixed(1))}K`;
  return String(Math.round(v));
}

export function formatClock(totalSeconds) {
  const s = Math.floor(totalSeconds);
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/** Temps restant, au plus court : « 45s », puis « 04:12 » à partir de 100 secondes. */
export function formatDelay(seconds) {
  const s = Math.ceil(seconds);
  return s < 100 ? `${s}s` : formatClock(s);
}

export function clampByte(n) {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

// Little-endian ABGR packing pour ImageData Uint32Array
export function packRGBA(r, g, b, a = 255) {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

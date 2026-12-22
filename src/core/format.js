/**
 * Rôle : Fonctions pures de formatage (effectifs, chrono) et d'empaquetage couleur RGBA.
 * Exports : formatTroops, formatEstimate, formatClock, clampByte, packRGBA.
 * Dépendances : aucune.
 */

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

export function clampByte(n) {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

// Little-endian ABGR packing pour ImageData Uint32Array
export function packRGBA(r, g, b, a = 255) {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

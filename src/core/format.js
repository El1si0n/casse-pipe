/**
 * Rôle : Fonctions pures de formatage (effectifs, chrono) et d'empaquetage couleur RGBA.
 * Exports : formatTroops, formatClock, clampByte, packRGBA.
 * Dépendances : aucune.
 */

export function formatTroops(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  if (n >= 1000) return `${(n / 1000).toFixed(2)}K`;
  return String(Math.floor(n));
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

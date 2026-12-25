/**
 * Rôle : Hasards de position des textures de la carte (grain par case, taches douces, semis d'arbres), sans motif répété ni tirage du rng() de la carte.
 * Exports : hash01, valueNoise, patches, readCanopy.
 * Dépendances : aucune.
 */

// Hachage d'une position : un simple x * A ^ y * B se répète toutes les 11 cases, d'où les deux brassages
function hashCell(ix, iy) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Valeur entre 0 et 1 propre à une case (coordonnées entières). */
export function hash01(ix, iy) {
  return hashCell(ix, iy) / 4294967295;
}

/** Bruit de valeur lissé, entre 0 et 1, une bosse par unité. */
export function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const left = hash01(ix, iy);
  const lowLeft = hash01(ix, iy + 1);
  const a = left + (hash01(ix + 1, iy) - left) * sx;
  const b = lowLeft + (hash01(ix + 1, iy + 1) - lowLeft) * sx;
  return a + (b - a) * sy;
}

/**
 * Taches irrégulières d'environ size cases, centrées sur 0.5. salt distingue deux dessins de même taille.
 * Deux échelles tournées chacune d'un angle différent (triangles 3-4-5 et 7-24-25) : la grille du bruit ne se devine pas.
 */
export function patches(x, y, size, salt) {
  const fine = size * 0.55;
  const wide = valueNoise((x * 0.8 - y * 0.6) / size + salt * 17.3, (x * 0.6 + y * 0.8) / size - salt * 9.1);
  const small = valueNoise((x * 0.28 + y * 0.96) / fine - salt * 5.7, (y * 0.28 - x * 0.96) / fine + salt * 13.9);
  return 0.5 + (wide * 0.62 + small * 0.38 - 0.5) * 1.25;
}

/**
 * Bosquet le plus proche d'une case, dans un semis irrégulier d'un bosquet par carré de size cases.
 * out.edge : distance à son centre (0 au centre, vers 0.8 entre deux) ; out.tone : nuance propre au bosquet (0 à 1) ;
 * out.light : -1 à l'ombre (sud-est), 1 à la lumière (nord-ouest).
 */
export function readCanopy(out, x, y, size) {
  const px = (x + 0.5) / size;
  const py = (y + 0.5) / size;
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  let best = Infinity;
  for (let iy = cy - 1; iy <= cy + 1; iy++) {
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      const h = hashCell(ix, iy);
      const dx = px - ix - 0.1 - ((h & 1023) / 1023) * 0.8;
      const dy = py - iy - 0.1 - (((h >>> 10) & 1023) / 1023) * 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 >= best) continue;
      best = d2;
      out.tone = ((h >>> 20) & 1023) / 1023;
      out.light = -(dx + dy);
    }
  }
  out.edge = Math.sqrt(best);
  out.light = Math.max(-1, Math.min(1, out.light));
}

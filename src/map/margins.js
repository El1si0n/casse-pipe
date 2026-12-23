/**
 * Rôle : Marges continentales actives : cordillères sur le front d'avancée des plaques (le plateau continental relève de bathymetry.js).
 * Exports : raiseActiveMargins.
 * Dépendances : src/config/constants.js, det-math.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import * as DMath from '../core/det-math.js';

const MAX_REACH = 30;

/** Relief à ajouter à l'orogenèse (demi-résolution) : cordillère parallèle aux côtes qui font face au mouvement de leur plaque. */
export function raiseActiveMargins({ hw, hh, height, landHalf, plateId, plates }) {
  const hSize = hw * hh;
  // Double précision : l'ajout ne s'arrondit qu'une fois, dans le champ d'orogenèse
  const uplift = new Float64Array(hSize);
  const dist = new Uint8Array(hSize).fill(255);
  const source = new Int32Array(hSize).fill(-1);
  const queue = new Int32Array(hSize);
  let head = 0;
  let tail = 0;

  // Sources : cases de mer au contact des terres ; chaque terre retient la case de mer la plus proche (direction du large)
  for (let hy = 0; hy < hh; hy++) {
    for (let hx = 0; hx < hw; hx++) {
      const idx = hy * hw + hx;
      if (landHalf[idx]) continue;
      for (let d = 0; d < 4; d++) {
        const nx = hx + DX4[d];
        const ny = hy + DY4[d];
        if (nx < 0 || nx >= hw || ny < 0 || ny >= hh || !landHalf[ny * hw + nx]) continue;
        dist[idx] = 0;
        source[idx] = idx;
        queue[tail++] = idx;
        break;
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const d0 = dist[cur];
    if (d0 >= MAX_REACH) continue;
    const cx = cur % hw;
    const cy = (cur / hw) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d];
      const ny = cy + DY4[d];
      if (nx < 0 || nx >= hw || ny < 0 || ny >= hh) continue;
      const n = ny * hw + nx;
      if (dist[n] !== 255 || !landHalf[n]) continue;
      dist[n] = d0 + 1;
      source[n] = source[cur];
      queue[tail++] = n;
    }
  }

  const unit = 2 / height;
  for (let idx = 0; idx < hSize; idx++) {
    if (!landHalf[idx] || dist[idx] === 255 || source[idx] < 0) continue;
    const plate = plates[plateId[idx]];
    if (!plate.continental) continue;
    const sx = source[idx] % hw;
    const sy = (source[idx] / hw) | 0;
    const ox = sx - (idx % hw);
    const oy = sy - ((idx / hw) | 0);
    const len = DMath.hypot(ox, oy);
    if (len < 0.5) continue;
    // Avancée de la plaque vers le large : marge active (Andes, Rocheuses) ; recul : marge passive sans relief
    const lead = (ox * plate.vx + oy * plate.vy) / len;
    if (lead <= 0.12) continue;
    const s = dist[idx] * unit;
    const off = (s - 0.03) / 0.024;
    uplift[idx] = (lead - 0.12) * 0.8 * DMath.exp(-off * off);
  }
  return uplift;
}

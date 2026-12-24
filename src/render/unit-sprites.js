/**
 * Rôle : Sprites pixel art 8 directions pour navires (sillage en ligne) et colonnes terrestres (regroupement sur terre) et émissaires isolés (espions plus ternes).
 * Exports : computeUnitPixels, paintBoatSprite, paintLandContingent, paintEmissary.
 * Dépendances : src/config/terrain.js, src/core/format.js.
 */

import { TERRAIN } from '../config/terrain.js';
import { packRGBA } from '../core/format.js';

const WAKE_COLS = [
  packRGBA(170, 208, 240, 68),
  packRGBA(155, 196, 232, 38),
  packRGBA(142, 184, 224, 18),
];
const FIRE_RED = packRGBA(255, 69, 58, 255);
const FIRE_AMBER = packRGBA(255, 159, 10, 255);

// Paliers de taille réduits (1 à 7 px) selon les effectifs transportés
const UNIT_PIXEL_STEPS = [1500, 4000, 10000, 25000, 60000, 140000];

export function computeUnitPixels(troops) {
  if (!troops || troops < UNIT_PIXEL_STEPS[0]) return 1;
  for (let i = 1; i < UNIT_PIXEL_STEPS.length; i++) {
    if (troops < UNIT_PIXEL_STEPS[i]) return i + 1;
  }
  return UNIT_PIXEL_STEPS.length + 1;
}

// Navires cardinaux orientés Est (+x) : [dx, dy, kind] (0=coque foncée, 1=corps pays, 2=proue nette)
const SEA_CARDINAL = {
  1: [[0, 0, 1]],
  2: [[1, 0, 2], [0, 0, 1]],
  3: [[1, 0, 2], [0, 0, 1], [-1, 0, 0]],
  4: [[1, 0, 2], [0, 0, 1], [0, -1, 0], [0, 1, 0]],
  5: [[1, 0, 2], [0, 0, 1], [-1, 0, 1], [0, -1, 0], [0, 1, 0]],
  6: [[2, 0, 2], [1, 0, 1], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 1, 0]],
  7: [[2, 0, 2], [1, 0, 1], [0, 0, 1], [-1, 0, 1], [-2, 0, 0], [0, -1, 0], [0, 1, 0]],
};

const STERN_CARDINAL = [0, 0, 0, -1, 0, -1, -1, -2];

// Navires diagonaux dessinés à la main pour Sud-Est (+x, +y) : symétrie exacte sur l'axe x=y
const SEA_DIAGONAL = {
  1: [[0, 0, 1]],
  2: [[1, 1, 2], [0, 0, 1]],
  3: [[1, 1, 2], [0, 0, 1], [-1, -1, 0]],
  4: [[1, 1, 2], [0, 0, 1], [1, 0, 0], [0, 1, 0]],
  5: [[1, 1, 2], [0, 0, 1], [-1, -1, 1], [1, 0, 0], [0, 1, 0]],
  6: [[1, 1, 2], [0, 0, 1], [-1, -1, 1], [1, 0, 0], [0, 1, 0], [-2, -2, 0]],
  7: [[1, 1, 2], [0, 0, 1], [-1, -1, 1], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]],
};

const STERN_DIAGONAL = [0, 0, 0, -1, 0, -1, -2, -1];

// Colonne sinueuse terrestre [avant, côté, ampF, ampS, freq, phase, isCore]
const COLUMN_SEEDS = [
  [0.0, 0.0, 0.0, 0.28, 1.5, 0.0, 1],
  [-1.3, 0.3, 0.15, 0.42, 1.5, -0.7, 0],
  [-2.5, -0.35, 0.15, 0.48, 1.5, -1.4, 1],
  [-1.5, -0.95, 0.22, 0.38, 1.7, -0.5, 0],
  [-3.8, 0.3, 0.2, 0.52, 1.5, -2.1, 1],
  [-2.9, 0.95, 0.22, 0.42, 1.6, -1.6, 0],
  [-5.0, -0.25, 0.2, 0.56, 1.5, -2.8, 0],
];

// Regroupement compact sur la côte lors de l'embarquement / débarquement
const CLUSTER_OFFSETS = [
  [0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1],
];

// Spirale locale pour ancrer chaque pixel terrestre hors de l'eau
const LAND_SEARCH = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [2, 0], [-2, 0], [0, 2], [0, -2],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2],
  [3, 0], [-3, 0], [0, 3], [0, -3],
];

function isLandAt(map, x, y) {
  if (x < 0 || x >= map.width || y < 0 || y >= map.height) return false;
  return map.terrain[y * map.width + x] > TERRAIN.FLEUVE;
}

function isWaterAt(map, x, y) {
  if (x < 0 || x >= map.width || y < 0 || y >= map.height) return false;
  return map.terrain[y * map.width + x] <= TERRAIN.FLEUVE;
}

// Transforme un offset entier cardinal (Est) vers les 4 directions exactes (E, S, O, N)
function mapCardinal(dx, dy, oct) {
  if (oct === 0) return [dx, dy];
  if (oct === 2) return [-dy, dx];
  if (oct === 4) return [-dx, -dy];
  return [dy, -dx];
}

// Transforme un offset entier diagonal (Sud-Est) vers les 4 diagonales exactes (SE, SO, NO, NE)
function mapDiagonal(dx, dy, oct) {
  if (oct === 1) return [dx, dy];
  if (oct === 3) return [-dx, dy];
  if (oct === 5) return [-dx, -dy];
  return [dx, -dy];
}

export function paintBoatSprite(paintDot, map, x, y, ux, uy, troops, palette, isMoving = true) {
  const count = computeUnitPixels(troops);
  const f = palette.fill;
  const cols = [
    packRGBA(Math.round(f[0] * 0.76), Math.round(f[1] * 0.76), Math.round(f[2] * 0.76), 255),
    packRGBA(f[0], f[1], f[2], 255),
    packRGBA(
      Math.round(f[0] + (255 - f[0]) * 0.16),
      Math.round(f[1] + (255 - f[1]) * 0.16),
      Math.round(f[2] + (255 - f[2]) * 0.16),
      255
    ),
  ];

  const oct = ((Math.round(Math.atan2(uy, ux) / (Math.PI / 4)) % 8) + 8) % 8;
  const isDiag = (oct & 1) === 1;
  const shape = isDiag ? SEA_DIAGONAL[count] : SEA_CARDINAL[count];
  const mapFn = isDiag ? mapDiagonal : mapCardinal;
  const cx = Math.floor(x);
  const cy = Math.floor(y);

  // Sillage droit en ligne derrière la poupe, seulement quand le navire avance
  const wakeLen = !isMoving ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3;
  const stern = isDiag ? STERN_DIAGONAL[count] : STERN_CARDINAL[count];
  for (let s = 1; s <= wakeLen; s++) {
    const [wx, wy] = isDiag ? mapFn(stern - s, stern - s, oct) : mapFn(stern - s, 0, oct);
    const px = cx + wx;
    const py = cy + wy;
    if (!map || isWaterAt(map, px, py)) {
      paintDot(px, py, WAKE_COLS[s - 1]);
    }
  }

  for (let i = 0; i < shape.length; i++) {
    const [ox, oy] = mapFn(shape[i][0], shape[i][1], oct);
    paintDot(cx + ox, cy + oy, cols[shape[i][2]]);
  }
}

export function paintLandContingent(paintDot, map, c) {
  const { width } = map;
  const count = computeUnitPixels(c.troops);
  const f = c.palette.fill;
  const b = c.palette.border;
  const coreCol = packRGBA(f[0], f[1], f[2], 255);
  const borderCol = packRGBA(b[0], b[1], b[2], 255);
  const ux = c.dirX || 1;
  const uy = c.dirY || 0;
  const px = -uy;
  const py = ux;
  const phase = (c.phase || 0) * 0.42;
  const salt = (c.id || 1) * 1.7;
  const gather = Math.max(0, Math.min(1, c.gather || 0));
  const used = new Set();

  let anchorX = Math.round(c.x);
  let anchorY = Math.round(c.y);
  if (!isLandAt(map, anchorX, anchorY)) {
    let found = false;
    for (let k = 1; k < LAND_SEARCH.length; k++) {
      const tx = anchorX + LAND_SEARCH[k][0];
      const ty = anchorY + LAND_SEARCH[k][1];
      if (isLandAt(map, tx, ty)) {
        anchorX = tx;
        anchorY = ty;
        found = true;
        break;
      }
    }
    if (!found) return;
  }

  const baseX = isLandAt(map, Math.round(c.x), Math.round(c.y)) ? c.x : anchorX;
  const baseY = isLandAt(map, Math.round(c.x), Math.round(c.y)) ? c.y : anchorY;
  const searchX = Math.round(anchorX + (c.mode === 'disembarking' ? ux * 0.6 : 0));
  const searchY = Math.round(anchorY + (c.mode === 'disembarking' ? uy * 0.6 : 0));
  const canUse = (x, y) => isLandAt(map, x, y) && !used.has(y * width + x);

  const underFire = (c.underFire || 0) > 0;
  const fireStep = underFire ? Math.floor((c.firePhase || 0) * 6.5) : 0;

  for (let i = 0; i < count; i++) {
    const [bf, bs, af, as, freq, ph, isCore] = COLUMN_SEEDS[i];
    const [clx, cly] = CLUSTER_OFFSETS[i];
    const spread = 1 - gather;
    const df = Math.sin(phase * freq + ph + salt) * af * spread;
    const ds = Math.cos(phase * (freq * 0.85) + ph * 1.3 + salt) * as * spread;

    const marchX = baseX + (bf + df) * ux + (bs + ds) * px;
    const marchY = baseY + (bf + df) * uy + (bs + ds) * py;
    let wx = Math.round(marchX * spread + (baseX + clx) * gather);
    let wy = Math.round(marchY * spread + (baseY + cly) * gather);

    if (!canUse(wx, wy)) {
      const sign = i % 2 === 0 ? 1 : -1;
      const tries = [
        [Math.round(wx - ux), Math.round(wy - uy)],
        [Math.round(wx + ux), Math.round(wy + uy)],
        [Math.round(wx + px * sign), Math.round(wy + py * sign)],
        [Math.round(wx - px * sign), Math.round(wy - py * sign)],
      ];
      let placed = false;
      for (let t = 0; t < tries.length; t++) {
        if (canUse(tries[t][0], tries[t][1])) {
          wx = tries[t][0];
          wy = tries[t][1];
          placed = true;
          break;
        }
      }
      if (!placed) {
        for (let k = 0; k < LAND_SEARCH.length; k++) {
          const tx = searchX + LAND_SEARCH[k][0];
          const ty = searchY + LAND_SEARCH[k][1];
          if (canUse(tx, ty)) {
            wx = tx;
            wy = ty;
            placed = true;
            break;
          }
        }
      }
      if (!placed) continue;
    }

    used.add(wy * width + wx);
    let col = isCore ? coreCol : borderCol;
    if (underFire) {
      if (count === 1) {
        if ((fireStep & 1) === 0) col = FIRE_RED;
      } else if (i === fireStep % count) {
        col = FIRE_RED;
      } else if (count >= 4 && i === (fireStep + 2) % count) {
        col = FIRE_AMBER;
      }
    }
    paintDot(wx, wy, col);
  }
}

// Palette d'un espion : celle de son pays, un peu plus sombre et plus grise, préparée une fois
const spyPalettes = new WeakMap();
const SPY_LIGHT = 0.74;
const SPY_GRAY = 0.3;

function spyPalette(palette) {
  let dull = spyPalettes.get(palette);
  if (!dull) {
    dull = { ...palette };
    for (const key of ['fill', 'border', 'wave']) {
      const c = palette[key];
      if (!Array.isArray(c)) continue;
      const gray = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      dull[key] = c.map((v, i) => (i < 3 ? Math.round((v + (gray - v) * SPY_GRAY) * SPY_LIGHT) : v));
    }
    spyPalettes.set(palette, dull);
  }
  return dull;
}

// Émissaire : 1 px sur terre, 1 px en mer (+ 1 px d'écume derrière), aux couleurs de l'envoyeur (ternies pour un espion).
export function paintEmissary(paintDot, map, e, isMoving = true) {
  const palette = e.kind === 'spy' ? spyPalette(e.palette) : e.palette;
  if (e.sea) {
    paintBoatSprite(paintDot, map, e.x, e.y, e.dirX || 1, e.dirY || 0, 1, palette, isMoving);
    return;
  }
  const f = palette.fill;
  paintDot(Math.floor(e.x), Math.floor(e.y), packRGBA(f[0], f[1], f[2], 255));
}

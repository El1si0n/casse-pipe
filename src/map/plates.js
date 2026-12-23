/**
 * Rôle : Plaques tectoniques : graines de Voronoï, vitesses, nature continentale/océanique, relief né de chaque type de frontière (fosses et dorsales comprises), sur un choix de lignes.
 * Exports : PLATE_PROFILES, buildPlates, assignPlates, markContinentalPlates, computePlateBoundaryRelief.
 * Dépendances : src/core/noise.js, det-math.js. PRNG propre aux plaques : le rng() de la carte n'est pas consommé.
 */

import * as DMath from '../core/det-math.js';
import { createRng, smoothstep } from '../core/noise.js';

// count : nombre de plaques ; oldBelt : poids des vieux massifs érodés hérités des arcs de l'archétype
export const PLATE_PROFILES = {
  continents: { count: 9, oldBelt: 0.7 },
  pangea: { count: 8, oldBelt: 0.98 },
  archipelago: { count: 12, oldBelt: 0.84 },
  fjords: { count: 8, oldBelt: 1.2 },
};
// Part de terres au-delà de laquelle une plaque est continentale
const CONTINENTAL_LAND_SHARE = 0.3;

// Gaussienne à support borné : pas de traîne qui soulève ou abaisse de larges zones côtières
function gauss(x, w) {
  const g = DMath.exp(-(x * x) / (w * w));
  return g > 0.08 ? (g - 0.08) / 0.92 : 0;
}

// Graines sur une grille perturbée (espace normalisé : x * aspect, y), vitesses de direction et d'intensité libres
export function buildPlates(seedNum, archetype, aspect) {
  const profile = PLATE_PROFILES[archetype] || PLATE_PROFILES.continents;
  const rng = createRng((seedNum ^ 0x6c8e9cf5) >>> 0);
  const cols = Math.max(2, Math.round(Math.sqrt(profile.count * aspect)));
  const rows = Math.max(2, Math.ceil(profile.count / cols));
  const plates = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols && plates.length < profile.count; c++) {
      const x = ((c + 0.5 + (rng() - 0.5) * 0.85) / cols) * aspect;
      const y = (r + 0.5 + (rng() - 0.5) * 0.85) / rows;
      const ang = rng() * Math.PI * 2;
      const speed = 0.35 + rng() * 0.65;
      plates.push({ x, y, vx: DMath.cos(ang) * speed, vy: DMath.sin(ang) * speed, continental: false });
    }
  }
  return plates;
}

/**
 * Plaque la plus proche de chaque case demi-résolution des lignes halfRows, voisine la plus proche et distance à leur médiatrice
 * (frontières ondulées par la déformation).
 */
export function assignPlates({ hw, hh, width, height, aspect, plates, halfWarpX, halfWarpY, detailNoise, halfRows }) {
  const hSize = hw * hh;
  const plateId = new Uint8Array(hSize);
  const otherId = new Uint8Array(hSize);
  const boundaryDist = new Float32Array(hSize);
  const n = plates.length;

  for (let r = 0; r < halfRows.length; r++) {
    const hy = halfRows[r];
    const ny = Math.min(1, (hy * 2) / height);
    for (let hx = 0; hx < hw; hx++) {
      const idx = hy * hw + hx;
      const nx = Math.min(1, (hx * 2) / width);
      const px = (nx + halfWarpX[idx] * 2.8) * aspect + detailNoise(nx * 7.1, ny * 7.1) * 0.018;
      const py = ny + halfWarpY[idx] * 2.8 + detailNoise(nx * 7.1 + 5.2, ny * 7.1 - 3.4) * 0.018;
      let best = 0;
      let second = 0;
      let d1 = Infinity;
      let d2 = Infinity;
      for (let i = 0; i < n; i++) {
        const dx = px - plates[i].x;
        const dy = py - plates[i].y;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1; second = best; d1 = d; best = i;
        } else if (d < d2) {
          d2 = d; second = i;
        }
      }
      const a = plates[best];
      const b = plates[second];
      const sep = DMath.hypot(b.x - a.x, b.y - a.y) || 1e-6;
      plateId[idx] = best;
      otherId[idx] = second;
      boundaryDist[idx] = (d2 - d1) / (2 * sep);
    }
  }
  return { plateId, otherId, boundaryDist };
}

/** Nature des plaques selon leur part de terres émergées, mesurée sur la carte entière. */
export function markContinentalPlates(plates, plateId, landHalf) {
  const area = new Int32Array(plates.length);
  const land = new Int32Array(plates.length);
  for (let idx = 0; idx < plateId.length; idx++) {
    area[plateId[idx]]++;
    if (landHalf[idx]) land[plateId[idx]]++;
  }
  for (let i = 0; i < plates.length; i++) {
    plates[i].continental = area[i] > 0 && land[i] / area[i] > CONTINENTAL_LAND_SHARE;
  }
}

/**
 * Champs demi-résolution selon la nature des deux plaques et leur mouvement relatif à la frontière :
 * orogenèse (chaînes), plateaux, et retouche du champ terrestre (arcs insulaires, rifts, fosses).
 */
export function computePlateBoundaryRelief({
  hw, hh, width, height, aspect, plates, plateId, otherId, boundaryDist, detailNoise, halfRows,
}) {
  const hSize = hw * hh;
  const orogeny = new Float32Array(hSize);
  const plateau = new Float32Array(hSize);
  const landDelta = new Float32Array(hSize);
  // Fonds marins : intensité des fosses de subduction et des dorsales (0 à 1), lues par la bathymétrie
  const trench = new Float32Array(hSize);
  const ridge = new Float32Array(hSize);

  for (let r = 0; r < halfRows.length; r++) {
    const hy = halfRows[r];
    const ny = Math.min(1, (hy * 2) / height);
    for (let hx = 0; hx < hw; hx++) {
      const idx = hy * hw + hx;
      const nx = Math.min(1, (hx * 2) / width);
      const p = plateId[idx];
      const q = otherId[idx];
      if (p === q) continue;
      const P = plates[p];
      const Q = plates[q];
      const d = boundaryDist[idx];
      if (d > 0.3) continue;
      const sep = DMath.hypot(Q.x - P.x, Q.y - P.y) || 1e-6;
      const nX = (Q.x - P.x) / sep;
      const nY = (Q.y - P.y) / sep;
      const rvx = P.vx - Q.vx;
      const rvy = P.vy - Q.vy;
      const c = Math.max(-1, Math.min(1, (rvx * nX + rvy * nY) / 1.1));
      const shear = Math.min(1, Math.abs(rvx * nY - rvy * nX) / 1.5);
      const edgeFade = smoothstep(0.04, 0.14, Math.min(nx, 1 - nx, ny, 1 - ny));
      // Variation le long de la frontière : massifs, cols et trouées au lieu d'un bourrelet uniforme
      const along = 0.55 + 0.45 * detailNoise(nx * aspect * 5.5 + 11.2, ny * 5.5 - 7.4);

      if (c > 0) {
        if (P.continental && Q.continental) {
          // Collision continentale : grande chaîne sur la suture et haut plateau en arrière (Himalaya, Tibet)
          orogeny[idx] += c * 0.95 * along * gauss(d, 0.04);
          plateau[idx] += c * 0.5 * gauss(d, 0.11);
        } else if (P.continental) {
          // Subduction océanique sous un continent : cordillère en retrait de la frontière (Andes)
          orogeny[idx] += c * 0.85 * along * gauss(d - 0.03, 0.03);
        } else if (Q.continental) {
          landDelta[idx] -= c * 0.06 * gauss(d, 0.014);
          // Plaque océanique plongeant sous un continent : fosse au pied de la marge active (Pérou-Chili)
          trench[idx] = Math.max(trench[idx], c * along * gauss(d, 0.03));
        } else if (p < q) {
          // Océan contre océan : arc d'îles volcaniques sur la plaque chevauchante (Japon, Antilles)
          // Chapelet d'îles distinctes, seulement là où la convergence est franche
          const breakup = smoothstep(0.3, 0.55, detailNoise(nx * aspect * 16 + 7.3, ny * 16 - 2.9));
          const arc = smoothstep(0.3, 0.7, c) * gauss(d - 0.024, 0.016) * breakup;
          landDelta[idx] += arc * 1.0 * edgeFade;
          orogeny[idx] += arc * 1.1;
        } else {
          landDelta[idx] -= c * 0.05 * gauss(d, 0.012);
          // Plaque plongeante d'un arc insulaire : fosse devant l'arc (Mariannes)
          trench[idx] = Math.max(trench[idx], c * along * gauss(d, 0.025));
        }
      } else if (c < 0) {
        const k = -c;
        if (P.continental && Q.continental) {
          // Rift continental : fossé effondré bordé d'épaulements (Grand Rift, mer Rouge)
          landDelta[idx] -= k * 0.26 * gauss(d, 0.011);
          orogeny[idx] += k * 0.3 * gauss(d - 0.03, 0.016);
        }
        // Dorsale océanique : deux plaques océaniques s'écartent, le plancher remonte en une longue échine
        if (!P.continental && !Q.continental) ridge[idx] = Math.max(ridge[idx], k * (0.7 + 0.3 * along) * gauss(d, 0.05));
      }
      // Faille transformante : reliefs modestes le long du coulissement
      orogeny[idx] += (1 - Math.abs(c)) * shear * 0.22 * gauss(d, 0.012);
    }
  }

  return { orogeny, plateau, landDelta, trench, ridge };
}

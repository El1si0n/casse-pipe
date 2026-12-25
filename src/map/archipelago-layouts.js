/**
 * Rôle : Disposition du type Archipel : mondes d'îles dont la graine tire la silhouette (arc, couronne, terre brisée, grande île, traînée, archipels rivaux, îles à bras).
 * Exports : ARCHIPELAGO_FAMILIES, planArchipelago.
 * Dépendances : det-math.js, land-masses.js, land-skeletons.js. Les îles se dessinent autour de (0, 0), puis sont calées dans le cadre.
 */

import * as DMath from '../core/det-math.js';
import { addSmaller, between, FRAME_AREA, listStraits, pickCount, settle, TURN } from './land-masses.js';
import { fitToFrame, strip, swelling } from './land-skeletons.js';

// Demi-étendue des archipels, à la mesure du cadre
const HALF_X = 0.6;
const HALF_Y = 0.36;

const coin = (rng) => (rng() < 0.5 ? 1 : -1);
// Rayon d'une île ronde qui porterait la part share des terres
const roundRadius = (share) => 0.38 * Math.sqrt(share);

// Parts dont la somme vaut 1
function split(weights) {
  const sum = weights.reduce((acc, v) => acc + v, 0);
  return weights.map((v) => v / sum);
}

// Île autour de (x, y), étirée de long rayons vers lean ; bow la cintre
function island(rng, { x, y, share, lean, long, bow = 0 }) {
  const r = roundRadius(share);
  const swell = swelling(rng, 0.22);
  const count = Math.min(7, 2 + Math.round(long * 2));
  return { pebbles: strip(rng, count, { x, y, half: r * long, lean, bow: bow * r }, (t) => r * swell(t), r * 0.35), share };
}

// Direction de l'ellipse de demi-axes HALF_X, HALF_Y à l'angle a
const tangentAt = (a) => DMath.atan2(DMath.cos(a) * HALF_Y, -DMath.sin(a) * HALF_X);

// count points écartés les uns des autres dans une ellipse de centre (x, y) et de demi-axes rx, ry, tournée de lean
function scatter(rng, count, { x, y, rx, ry, lean }) {
  const ux = DMath.cos(lean);
  const uy = DMath.sin(lean);
  const sites = [];
  for (let k = 0; k < count; k++) {
    let best = null;
    for (let tryNo = 0; tryNo < 8; tryNo++) {
      const a = rng() * TURN;
      const d = Math.sqrt(rng());
      const u = DMath.cos(a) * d * rx;
      const v = DMath.sin(a) * d * ry;
      const site = { x: x + ux * u - uy * v, y: y + uy * u + ux * v };
      const room = sites.reduce((acc, s) => Math.min(acc, DMath.hypot(s.x - site.x, s.y - site.y)), 9);
      if (!best || room > best.room) best = { ...site, room };
    }
    sites.push(best);
  }
  return sites;
}

/** Chaque famille rend ses îles principales (groups : pebbles et share), et au besoin le bassin que les petites laissent libre (basin). */
const FAMILIES = {
  /** Antilles, Kouriles : un long arc d'îles, grandes vers le milieu, qui s'égrène à ses bouts. */
  arc(rng) {
    const count = pickCount(rng, 6, 8);
    const start = rng() * TURN;
    const sweep = between(rng, 2.7, 3.9) * coin(rng);
    const peak = between(rng, 0.2, 0.8);
    const shares = split(Array.from({ length: count }, (_, k) => {
      const d = (k + 0.5) / count - peak;
      return between(rng, 0.7, 1.3) * (0.3 + 1.2 / (1 + d * d * 14));
    }));
    let run = 0;
    return {
      groups: shares.map((share) => {
        // Chaque île occupe sur l'arc une place à la mesure de sa taille
        const t = run + share * 0.5;
        run += share;
        const a = start + sweep * t;
        const pull = between(rng, 0.94, 1.06);
        return island(rng, {
          x: DMath.cos(a) * HALF_X * pull, y: DMath.sin(a) * HALF_Y * pull, share,
          lean: tangentAt(a) + (rng() - 0.5) * 0.7, long: between(rng, 0.8, 1.5), bow: (rng() - 0.5) * 0.6,
        });
      }),
    };
  },

  /** Couronne d'îles autour d'une mer intérieure ouverte par des passes, avec parfois une île en son centre. */
  ring(rng) {
    const count = pickCount(rng, 6, 9);
    const start = rng() * TURN;
    const heart = rng() < 0.6 ? between(rng, 0.07, 0.14) : 0;
    const shares = split(Array.from({ length: count }, () => between(rng, 0.45, 1.5))).map((v) => v * (1 - heart));
    let run = 0;
    const groups = shares.map((share) => {
      const a = start + ((run + share * 0.5) / (1 - heart)) * TURN;
      run += share;
      return island(rng, {
        x: DMath.cos(a) * HALF_X, y: DMath.sin(a) * HALF_Y, share,
        lean: tangentAt(a) + (rng() - 0.5) * 0.5, long: between(rng, 0.9, 1.6), bow: (rng() - 0.5) * 0.5,
      });
    });
    if (heart) groups.push(island(rng, { x: (rng() - 0.5) * 0.16, y: (rng() - 0.5) * 0.08, share: heart, lean: rng() * Math.PI, long: between(rng, 0.2, 0.9) }));
    return { groups, basin: { rx: 0.4, ry: 0.22 } };
  },

  /** Philippines : une seule terre brisée en blocs serrés, que séparent d'étroits bras de mer. */
  shards(rng) {
    const count = pickCount(rng, 8, 12);
    const grain = rng() * Math.PI;
    const sites = scatter(rng, count, { x: 0, y: 0, rx: 0.44, ry: between(rng, 0.18, 0.3), lean: rng() * Math.PI });
    const shares = split(sites.map(() => between(rng, 0.4, 1.7)));
    return {
      groups: sites.map(({ x, y }, k) => island(rng, {
        x, y, share: shares[k], lean: grain + (rng() - 0.5) * 1.2, long: between(rng, 0.4, 1.1), bow: (rng() - 0.5) * 0.4,
      })),
    };
  },

  /** Nouvelle-Guinée, Madagascar : une grande île domine, les autres se partagent le reste de la mer. */
  queen(rng) {
    const lean = rng() * Math.PI;
    const slope = Math.abs(DMath.sin(lean));
    return {
      groups: [island(rng, { x: 0, y: 0, share: 1, lean, long: between(rng, 0.9, 1.5) - slope * 0.35, bow: (rng() - 0.5) * 0.9 })],
    };
  },

  /** Hawaï : la traînée d'un point chaud, d'une île géante à des îlots, coudée là où la plaque a changé de cap. */
  trail(rng) {
    const count = pickCount(rng, 7, 9);
    const shares = split(Array.from({ length: count }, (_, k) => DMath.sq(1.05 - (k / count) * 0.85) * between(rng, 0.8, 1.2)));
    let dir = (rng() - 0.5) * 1.5 + (rng() < 0.5 ? Math.PI : 0);
    const elbow = pickCount(rng, 2, count - 3);
    const turn = coin(rng) * between(rng, 0.6, 1.5);
    let x = 0;
    let y = 0;
    return {
      groups: shares.map((share, k) => {
        const long = between(rng, 0.2, 0.6);
        const step = roundRadius(share) * (1 + long * 0.6) + 0.02;
        if (k === elbow) dir += turn;
        if (k > 0) {
          x += DMath.cos(dir) * step;
          y += DMath.sin(dir) * step;
        }
        const spot = island(rng, { x, y, share, lean: dir + (rng() - 0.5) * 0.9, long });
        x += DMath.cos(dir) * step;
        y += DMath.sin(dir) * step;
        dir += (rng() - 0.5) * 0.3;
        return spot;
      }),
    };
  },

  /** Deux archipels rivaux, serrés chacun de leur côté d'un large bras de haute mer. */
  rivals(rng) {
    const divide = (rng() - 0.5) * 0.9;
    const major = between(rng, 0.38, 0.62);
    const spots = [major, 1 - major].flatMap((part, k) => {
      const side = k === 0 ? -1 : 1;
      const count = pickCount(rng, 4, 6);
      const sites = scatter(rng, count, {
        x: side * 0.47, y: side * divide * 0.3, rx: 0.13, ry: 0.27, lean: divide + (rng() - 0.5) * 0.4,
      });
      const shares = split(sites.map(() => between(rng, 0.35, 1.7)));
      return sites.map((site, i) => ({ ...site, share: shares[i] * part }));
    });
    return {
      groups: spots.map(({ x, y, share }) => island(rng, { x, y, share, lean: rng() * Math.PI, long: between(rng, 0.3, 0.9), bow: (rng() - 0.5) * 0.5 })),
    };
  },

  /** Célèbes, Halmahera : trois ou quatre grandes îles à longs bras recourbés, qui s'emboîtent autour de golfes profonds. */
  arms(rng) {
    const count = pickCount(rng, 3, 4);
    const start = rng() * TURN;
    const shares = split(Array.from({ length: count }, () => between(rng, 0.65, 1.35)));
    return {
      groups: shares.map((share, k) => {
        const a = start + (k / count) * TURN + (rng() - 0.5) * 0.5;
        const x = DMath.cos(a) * HALF_X * 0.7;
        const y = DMath.sin(a) * HALF_Y * 0.62;
        const r = roundRadius(share);
        const pebbles = [{ x, y, r: r * 0.62 }];
        const limbs = pickCount(rng, 3, 4);
        const turn = rng() * TURN;
        for (let l = 0; l < limbs; l++) {
          let dir = turn + (l / limbs) * TURN + (rng() - 0.5) * 0.5;
          const curl = (rng() - 0.5) * 1.6;
          const joints = pickCount(rng, 2, 4);
          let px = x;
          let py = y;
          for (let j = 0; j < joints; j++) {
            px += DMath.cos(dir) * r * 0.62;
            py += DMath.sin(dir) * r * 0.62;
            dir += curl * between(rng, 0.4, 1);
            pebbles.push({ x: px, y: py, r: r * (0.46 - j * 0.06) * between(rng, 0.85, 1.15) });
          }
        }
        return { pebbles, share };
      }),
    };
  },
};

// land : part de terres visée ; isles : part laissée aux petites îles, et leur nombre (count) ; strait : largeur gardée entre deux îles ;
// isTight : détroits creusés sur toute la longueur des côtes qui se font face ; aside : décalage possible vers un bord
export const ARCHIPELAGO_FAMILIES = {
  arc: { land: 0.2, isles: [0.03, 0.09], count: [1, 3], strait: [0.04, 0.07], isTight: false, aside: 1 },
  ring: { land: 0.21, isles: [0.02, 0.05], count: [2, 3], strait: [0.045, 0.075], isTight: false, aside: 0.9 },
  shards: { land: 0.22, isles: [0.02, 0.05], count: [1, 2], strait: [0.028, 0.038], isTight: true, aside: 1 },
  queen: { land: 0.23, isles: [0.36, 0.46], count: [6, 9], strait: [0.05, 0.08], isTight: false, aside: 1 },
  trail: { land: 0.2, isles: [0.05, 0.12], count: [2, 4], strait: [0.04, 0.06], isTight: false, aside: 1 },
  rivals: { land: 0.21, isles: [0.01, 0.03], count: [1, 2], strait: [0.03, 0.04], isTight: true, aside: 0.9 },
  arms: { land: 0.22, isles: [0.08, 0.16], count: [4, 6], strait: [0.055, 0.075], isTight: true, aside: 0.9 },
};

/**
 * Plan d'un monde Archipel : îles (masses), détroits entre voisines (straits) et part de la carte à émerger (landRatio).
 * gain : agrandissement du paramètre « Part des terres », sans effet sur les tirages rng().
 */
export function planArchipelago(aspect, rng, gain = 1) {
  const names = Object.keys(ARCHIPELAGO_FAMILIES);
  const family = names[Math.floor(rng() * names.length)];
  const { land, isles, count, strait, isTight, aside } = ARCHIPELAGO_FAMILIES[family];
  const landRatio = land * between(rng, 0.94, 1.06) * gain;
  const area = landRatio * aspect * FRAME_AREA;
  const islesArea = area * between(rng, isles[0], isles[1]);
  const side = () => 0.5 + (rng() - 0.5) * aside;
  const { groups, basin = null } = FAMILIES[family](rng);
  // Le bassin suit les îles pendant le calage, comme un bras de mer
  const marks = basin ? [{ x1: 0, y1: 0, x2: basin.rx, y2: basin.ry }] : [];
  const { masses, cuts } = fitToFrame({ groups, cuts: marks }, area - islesArea, aspect, side(), side());
  const drawnCount = masses.length;
  const open = cuts.map((c) => ({ x: c.x1, y: c.y1, rx: c.x2 - c.x1, ry: c.y2 - c.y1 }))[0] ?? null;

  const shares = split(Array.from({ length: pickCount(rng, count[0], count[1]) }, () => between(rng, 0.4, 1.6)));
  addSmaller(rng, masses, aspect, shares.sort((a, b) => b - a).map((s) => islesArea * s), open);
  settle(masses, aspect, between(rng, strait[0], strait[1]));
  return { family, landRatio, masses, straits: listStraits(masses, isTight ? drawnCount : 0) };
}

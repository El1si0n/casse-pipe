/**
 * Rôle : Disposition du type Pangée : un seul supercontinent, dont la graine tire la silhouette (golfe géant, mer fermée, sablier, étoile, serpent, fourche, bouclier), et ses grandes îles.
 * Exports : PANGEA_FAMILIES, planPangea.
 * Dépendances : det-math.js, land-masses.js, land-skeletons.js. Les squelettes se dessinent autour de (0, 0), puis sont calés dans le cadre.
 */

import * as DMath from '../core/det-math.js';
import { addSmaller, between, chainMass, closestPebbles, FRAME_AREA, pickCount, settle, TURN } from './land-masses.js';
import { fitToFrame, swelling, trace } from './land-skeletons.js';

// Chaque famille rend un squelette (pebbles) et les bras de mer qui l'entaillent (cuts : de x1, y1 au large vers x2, y2)
const FAMILIES = {
  /** Croissant ouvert sur un golfe géant : la Pangée de la géologie, tournée dans n'importe quel sens. */
  tethys(rng) {
    const mouth = rng() * TURN;
    const open = between(rng, 1.7, 2.6);
    const rx = between(rng, 0.44, 0.56);
    const ry = between(rng, 0.28, 0.34);
    const from = mouth + open * 0.5;
    const pebbles = trace(rng, 10, (t) => {
      const a = from + t * (TURN - open);
      return [DMath.cos(a) * rx, DMath.sin(a) * ry];
    }, swelling(rng, 0.3));
    const ux = DMath.cos(mouth);
    const uy = DMath.sin(mouth);
    const back = between(rng, 0.08, 0.36);
    return { pebbles, cuts: [{ x1: ux * rx * 1.25, y1: uy * ry * 1.25, x2: -ux * rx * back, y2: -uy * ry * back, width: between(rng, 0.06, 0.1) }] };
  },

  /** Anneau presque refermé sur une mer intérieure, dont un détroit est la seule porte vers l'océan. */
  innerSea(rng) {
    const rx = between(rng, 0.46, 0.58);
    const ry = between(rng, 0.31, 0.36);
    const door = rng() * TURN;
    const open = between(rng, 0.3, 0.7);
    const pebbles = trace(rng, 13, (t) => {
      const a = door + open * 0.5 + t * (TURN - open);
      return [DMath.cos(a) * rx, DMath.sin(a) * ry];
    }, swelling(rng, 0.28), 0.04);
    const axis = rng() * 0.4 - 0.2;
    const width = between(rng, 0.045, 0.065);
    // Porte creusée depuis le milieu de l'anneau vers le large puis vers le bassin : c'est là que le chenal est le plus large
    const cuts = [1.5, 0.4].map((s) => ({
      x1: DMath.cos(door) * rx, y1: DMath.sin(door) * ry, x2: DMath.cos(door) * rx * s, y2: DMath.sin(door) * ry * s, width,
    }));
    // Le cœur du bassin est creusé d'un bout à l'autre, pour que la mer y reste d'un seul tenant
    for (const side of [1, -1]) {
      cuts.push({ x1: 0, y1: 0, x2: DMath.cos(axis) * rx * 0.5 * side, y2: DMath.sin(axis) * rx * 0.5 * side, width: between(rng, 0.07, 0.11) });
    }
    return { pebbles, cuts };
  },

  /** Deux moitiés, égales ou non, qui se tiennent par une taille étroite. */
  hourglass(rng) {
    const ang = (rng() - 0.5) * 1.3 + (rng() < 0.5 ? Math.PI : 0);
    const major = between(rng, 0.5, 0.64);
    const ux = DMath.cos(ang) * 0.42;
    const uy = DMath.sin(ang) * 0.3;
    const pebbles = [];
    [major, 1 - major].forEach((share, k) => {
      const side = k === 0 ? 1 : -1;
      const lean = ang + Math.PI * 0.5 + (rng() - 0.5) * 1.1;
      const half = between(rng, 0.14, 0.24);
      pebbles.push(...trace(rng, 3, (t) => [
        ux * side + DMath.cos(lean) * half * (t * 2 - 1), uy * side + DMath.sin(lean) * half * (t * 2 - 1),
      ], () => Math.sqrt(share) * 1.35, 0.12));
    });
    const bow = (rng() - 0.5) * 0.3;
    const waist = between(rng, 0.42, 0.56);
    pebbles.push(...trace(rng, 4, (t) => {
      const s = t * 1.2 - 0.6;
      const b = bow * (1 - DMath.sq(s / 0.6));
      return [ux * s - uy * b, uy * s + ux * b];
    }, () => waist, 0.03));
    return { pebbles };
  },

  /** Un cœur et quatre ou cinq presqu'îles géantes, séparées par autant de golfes. */
  star(rng) {
    const arms = pickCount(rng, 4, 5);
    const start = rng() * TURN;
    const hx = (rng() - 0.5) * 0.3;
    const hy = (rng() - 0.5) * 0.12;
    const pebbles = [{ x: hx, y: hy, r: between(rng, 0.95, 1.2) }];
    const cuts = [];
    for (let k = 0; k < arms; k++) {
      const a = start + ((k + (rng() - 0.5) * 0.45) / arms) * TURN;
      const reach = between(rng, 0.72, 1.12);
      const hook = (rng() - 0.5) * 0.5;
      const girth = between(rng, 0.8, 1.15);
      pebbles.push(...trace(rng, 3, (t) => {
        const s = 0.42 + t * 0.58;
        const b = a + hook * s;
        return [hx + DMath.cos(b) * 0.62 * reach * s, hy + DMath.sin(b) * 0.4 * reach * s];
      }, (t) => girth * (0.72 - t * 0.3)));
      // Golfe entre cette presqu'île et la suivante
      const g = start + ((k + 0.5) / arms) * TURN;
      const depth = between(rng, 0.38, 0.64);
      cuts.push({
        x1: hx + DMath.cos(g) * 0.68, y1: hy + DMath.sin(g) * 0.46, x2: hx + DMath.cos(g) * 0.6 * depth, y2: hy + DMath.sin(g) * 0.38 * depth,
        width: between(rng, 0.05, 0.085),
      });
    }
    return { pebbles, cuts };
  },

  /** Long continent qui serpente d'un bord à l'autre, couché ou dressé. */
  serpent(rng) {
    const isTall = rng() < 0.3;
    const turns = isTall ? between(rng, 0.7, 1.1) : between(rng, 0.8, 1.5);
    const phase = rng() * TURN;
    const swing = isTall ? between(rng, 0.4, 0.52) : between(rng, 0.28, 0.35);
    const lean = (rng() - 0.5) * 0.24;
    const pebbles = trace(rng, 14, (t) => {
      const along = t * 2 - 1;
      const side = DMath.sin(phase + t * turns * TURN) * swing;
      return isTall ? [side + along * lean, along * 0.36] : [along * 0.62, side + along * lean];
    }, swelling(rng, 0.26), 0.03);
    // Un golfe dans chaque creux de la courbe : à chaque extrême, la mer entre par le côté opposé
    const cuts = [];
    for (let peak = 0; peak < 6; peak++) {
      const t = (Math.PI * (peak + 0.5) - phase) / (turns * TURN);
      const width = between(rng, 0.05, 0.085);
      if (t < 0.12 || t > 0.88) continue;
      const along = t * 2 - 1;
      const sign = peak % 2 === 0 ? 1 : -1;
      const [from, to] = [-1.5 * sign * swing, 0.15 * sign * swing];
      cuts.push(isTall
        ? { x1: from + along * lean, y1: along * 0.36, x2: to + along * lean, y2: along * 0.36, width }
        : { x1: along * 0.62, y1: from + along * lean, x2: along * 0.62, y2: to + along * lean, width });
    }
    return { pebbles, cuts };
  },

  /** Trois longues branches parties d'un carrefour, chacune finissant en province massive. */
  fork(rng) {
    const start = rng() * TURN;
    const hx = (rng() - 0.5) * 0.34;
    const hy = (rng() - 0.5) * 0.16;
    const pebbles = [{ x: hx, y: hy, r: between(rng, 0.8, 1) }];
    for (let k = 0; k < 3; k++) {
      const a = start + ((k + (rng() - 0.5) * 0.5) / 3) * TURN;
      const reach = between(rng, 0.9, 1.15);
      const hook = (rng() - 0.5) * 0.7;
      const head = between(rng, 0.9, 1.5);
      pebbles.push(...trace(rng, 4, (t) => {
        const s = 0.25 + t * 0.75;
        const b = a + hook * s;
        return [hx + DMath.cos(b) * 0.62 * reach * s, hy + DMath.sin(b) * 0.38 * reach * s];
      }, (t) => 0.62 + t * t * (head - 0.62)));
    }
    return { pebbles };
  },

  /** Bloc compact rejeté sur un côté, fendu par un long golfe, avec de grandes îles sur l'océan resté libre. */
  shield(rng) {
    const { pebbles } = chainMass(rng, { x: 0, y: 0, area: 0.6, count: pickCount(rng, 4, 6), bend: 1.5, stride: 0.95 });
    const a = rng() * TURN;
    const ux = DMath.cos(a);
    const uy = DMath.sin(a);
    const drift = (rng() - 0.5) * 0.24;
    return {
      pebbles,
      cuts: [{ x1: ux * 0.75 - uy * drift, y1: uy * 0.6 + ux * drift, x2: ux * 0.08, y2: uy * 0.08, width: between(rng, 0.05, 0.085) }],
    };
  },
};

// land : part de terres visée (une silhouette ajourée demande plus d'eau) ; isles : part laissée aux grandes îles ; aside : décalage possible vers un bord
export const PANGEA_FAMILIES = {
  tethys: { land: 0.32, isles: [0.03, 0.08], aside: 0.9 },
  innerSea: { land: 0.31, isles: [0.02, 0.05], aside: 0.9 },
  hourglass: { land: 0.34, isles: [0.03, 0.07], aside: 0.9 },
  star: { land: 0.32, isles: [0.02, 0.05], aside: 0.9 },
  serpent: { land: 0.31, isles: [0.03, 0.08], aside: 0.9 },
  fork: { land: 0.32, isles: [0.02, 0.06], aside: 0.9 },
  shield: { land: 0.34, isles: [0.1, 0.18], aside: 1 },
};

/**
 * Plan d'un monde Pangée : masses (le supercontinent en tête, puis ses grandes îles), bras de mer à creuser (cuts), détroits entre
 * voisines (straits) et part de la carte à émerger (landRatio). gain : agrandissement du paramètre « Part des terres », sans effet
 * sur les tirages rng().
 */
export function planPangea(aspect, rng, gain = 1) {
  const names = Object.keys(PANGEA_FAMILIES);
  const family = names[Math.floor(rng() * names.length)];
  const { land, isles, aside } = PANGEA_FAMILIES[family];
  const landRatio = land * between(rng, 0.94, 1.06) * gain;
  const area = landRatio * aspect * FRAME_AREA;
  const islesArea = area * between(rng, isles[0], isles[1]);
  const side = () => 0.5 + (rng() - 0.5) * aside;
  const { pebbles, cuts: drawn = [] } = FAMILIES[family](rng);
  const placed = fitToFrame({ groups: [{ pebbles, share: 1 }], cuts: drawn }, area - islesArea, aspect, side(), side());

  const { masses } = placed;
  const [main] = masses;
  const shares = rng() < 0.4 ? [1] : rng() < 0.6 ? [0.62, 0.38] : [0.45, 0.33, 0.22];
  addSmaller(rng, masses, aspect, shares.map((s) => islesArea * s));
  const before = { x: main.pebbles[0].x, y: main.pebbles[0].y };
  settle(masses, aspect, between(rng, 0.06, 0.13));
  const dx = main.pebbles[0].x - before.x;
  const dy = main.pebbles[0].y - before.y;
  const cuts = placed.cuts.map((c) => ({ x1: c.x1 + dx, y1: c.y1 + dy, x2: c.x2 + dx, y2: c.y2 + dy, width: c.width }));

  const straits = [];
  for (let k = 1; k < masses.length; k++) {
    const near = closestPebbles(main, masses[k]);
    if (near.gap < 0.16) straits.push(near);
  }
  return { family, landRatio, masses, cuts, straits };
}

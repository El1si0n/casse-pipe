/**
 * Rôle : Disposition du type Fjords : mondes froids dont la graine tire la silhouette (cordillère, îles jumelles, île de glace, détroits, golfe froid, presqu'île, vallées parallèles).
 * Exports : FJORD_FAMILIES, planFjords.
 * Dépendances : det-math.js, land-masses.js, land-skeletons.js. Les squelettes se dessinent autour de (0, 0), puis sont calés dans le cadre.
 */

import * as DMath from '../core/det-math.js';
import { addSmaller, between, chainMass, FRAME_AREA, listStraits, pickCount, settle, TURN } from './land-masses.js';
import { fitToFrame, strip, swelling, trace } from './land-skeletons.js';

// Demi-étendue des squelettes, à la mesure du cadre
const HALF_X = 0.62;
const HALF_Y = 0.38;

const coin = (rng) => (rng() < 0.5 ? 1 : -1);

/**
 * Chaque famille rend ses squelettes (groups : pebbles et share, part des terres dessinées), les bras de mer qui les entaillent (cuts)
 * et le tempérament de ses côtes : face, direction du large que regardent les fjords (null : tout autour) ; grain, axe commun des
 * failles qui les alignent (null : chacun rentre droit dans les terres).
 */
const FAMILIES = {
  /** Norvège, Patagonie : longue cordillère dont une seule côte est déchiquetée, l'autre descend en plaines. */
  cordillera(rng) {
    const lean = rng() < 0.3 ? Math.PI * 0.5 + (rng() - 0.5) * 0.7 : (rng() - 0.5) * 1.1;
    const side = coin(rng);
    const bow = (rng() - 0.5) * 0.4;
    const half = HALF_X * Math.abs(DMath.cos(lean)) + 0.4 * Math.abs(DMath.sin(lean));
    const face = { x: -DMath.sin(lean) * side, y: DMath.cos(lean) * side };
    return {
      groups: [{ pebbles: strip(rng, 11, { x: 0, y: 0, half, lean, bow }, swelling(rng, 0.28)), share: 1 }],
      face, grain: lean + Math.PI * 0.5 + coin(rng) * between(rng, 0.1, 0.5),
    };
  },

  /** Nouvelle-Zélande : deux longues îles décalées, de part et d'autre d'un détroit. */
  twins(rng) {
    const lean = (rng() - 0.5) * 1.2;
    const major = between(rng, 0.5, 0.62);
    const ux = DMath.cos(lean);
    const uy = DMath.sin(lean);
    const drift = coin(rng) * between(rng, 0.08, 0.22);
    const groups = [major, 1 - major].map((share, k) => {
      const side = k === 0 ? 1 : -1;
      const place = {
        x: (ux * 0.34 - uy * drift) * side, y: (uy * 0.3 + ux * drift) * side,
        half: between(rng, 0.2, 0.3), lean: lean + (rng() - 0.5) * 0.9, bow: (rng() - 0.5) * 0.24,
      };
      return { pebbles: strip(rng, 5, place, swelling(rng, 0.25)), share };
    });
    return { groups, face: null, grain: lean + Math.PI * 0.5 + (rng() - 0.5) * 0.6 };
  },

  /** Islande, Groenland : une grande île au cœur de glace, entaillée de toutes parts. */
  icecap(rng) {
    const { pebbles } = chainMass(rng, { x: 0, y: 0, area: 0.5, count: pickCount(rng, 4, 6), bend: 1.3, stride: 0.95 });
    return { groups: [{ pebbles, share: 1 }], face: null, grain: null };
  },

  /** Svalbard, Arctique canadien : cinq à sept blocs serrés, que ne séparent que d'étroits bras de mer. */
  sounds(rng) {
    const count = pickCount(rng, 5, 7);
    const start = rng() * TURN;
    const weights = Array.from({ length: count }, () => between(rng, 0.45, 1.6));
    const sum = weights.reduce((acc, v) => acc + v, 0);
    const groups = weights.map((v, k) => {
      const a = start + (k / count) * TURN + (rng() - 0.5) * 0.5;
      // Un bloc sur trois ou quatre se loge au milieu des autres
      const out = k % 4 === 3 ? 0.15 : between(rng, 0.75, 1);
      const place = {
        x: DMath.cos(a) * 0.42 * out, y: DMath.sin(a) * 0.27 * out,
        half: between(rng, 0.05, 0.12), lean: rng() * Math.PI, bow: 0,
      };
      return { pebbles: strip(rng, 3, place, swelling(rng, 0.2)), share: v / sum };
    });
    return { groups, face: null, grain: rng() * Math.PI, isTight: true };
  },

  /** Scandinavie : une terre en fer à cheval autour d'un long golfe froid, fjords sur la côte du large. */
  gulf(rng) {
    const lean = (rng() - 0.5) * 0.7 + (rng() < 0.5 ? Math.PI : 0);
    const flip = coin(rng);
    const ux = DMath.cos(lean);
    const uy = DMath.sin(lean);
    const gap = between(rng, 0.19, 0.25);
    const reach = [between(rng, 0.7, 1.05), between(rng, 0.25, 0.95)];
    const girth = [between(rng, 0.9, 1.2), between(rng, 0.8, 1.15)];
    const place = (u, v) => [ux * u - uy * v * flip, uy * u + ux * v * flip];
    // De la pointe d'un bras à celle de l'autre, en passant par le fond du golfe
    const nodes = [[HALF_X * reach[0], -gap], [0.05, -gap * 1.1], [-0.36, -gap * 0.9], [-0.52, 0], [-0.36, gap * 0.9], [-0.1, gap * 1.1], [HALF_X * reach[1] * 0.9, gap]];
    const pebbles = trace(rng, 13, (t) => {
      const s = t * (nodes.length - 1);
      const k = Math.min(nodes.length - 2, Math.floor(s));
      const f = s - k;
      return place(nodes[k][0] + (nodes[k + 1][0] - nodes[k][0]) * f, nodes[k][1] + (nodes[k + 1][1] - nodes[k][1]) * f);
    }, (t) => (t < 0.5 ? girth[0] : girth[1]), 0.04);
    const [x1, y1] = place(0.75, 0);
    const [xm, ym] = place(0.15, (rng() - 0.5) * 0.05);
    const [x2, y2] = place(-0.34, (rng() - 0.5) * 0.08);
    const width = between(rng, 0.06, 0.09);
    return {
      groups: [{ pebbles, share: 1 }],
      cuts: [{ x1: xm, y1: ym, x2: x1, y2: y1, width }, { x1: xm, y1: ym, x2, y2, width }],
      face: 'outer', grain: null,
    };
  },

  /** Kamtchatka, Alaska : un bloc continental, une presqu'île qui s'effile et les îles qui la prolongent. */
  peninsula(rng) {
    const lean = (rng() - 0.5) * 0.6 + (rng() < 0.5 ? Math.PI : 0);
    const ux = DMath.cos(lean);
    const uy = DMath.sin(lean);
    const bow = (rng() - 0.5) * 0.5;
    const at = (s) => {
      const b = bow * (1 - DMath.sq((s - 0.2) / 0.8));
      return [ux * s * 0.7 - uy * b * 0.6, uy * s * 0.46 + ux * b * 0.6];
    };
    const [mx, my] = at(-0.62);
    const main = strip(rng, 4, { x: mx, y: my, half: between(rng, 0.14, 0.24), lean: lean + Math.PI * 0.5 + (rng() - 0.5) * 0.6, bow: 0 }, () => 1.3, 0.1);
    main.push(...trace(rng, 6, (t) => at(-0.45 + t * 0.95), (t) => 0.95 - t * 0.5));
    const isles = pickCount(rng, 3, 5);
    const groups = [{ pebbles: main, share: 1 }];
    for (let k = 0; k < isles; k++) {
      const [x, y] = at(0.68 + (k / isles) * 0.42);
      groups.push({ pebbles: [{ x, y, r: 0.06 }], share: between(rng, 0.008, 0.02) });
    }
    return { groups, face: null, grain: lean + Math.PI * 0.5 + (rng() - 0.5) * 0.7 };
  },

  /** Écosse : trois ou quatre chaînes parallèles, séparées par de longs bras de mer rectilignes. */
  ranges(rng) {
    const lean = coin(rng) * between(rng, 0.15, 0.95);
    const count = pickCount(rng, 3, 4);
    const ux = DMath.cos(lean);
    const uy = DMath.sin(lean);
    const weights = Array.from({ length: count }, () => between(rng, 0.55, 1.45));
    const sum = weights.reduce((acc, v) => acc + v, 0);
    const bow = (rng() - 0.5) * 0.16;
    const groups = weights.map((v, k) => {
      const off = (k - (count - 1) * 0.5) * (0.78 / count);
      const slip = (rng() - 0.5) * 0.3;
      const place = {
        x: ux * slip - uy * off * 1.3, y: uy * slip + ux * off, half: between(rng, 0.22, 0.44), lean: lean + (rng() - 0.5) * 0.14, bow,
      };
      return { pebbles: strip(rng, 6, place, swelling(rng, 0.2)), share: v / sum };
    });
    return { groups, face: null, grain: lean, isTight: true };
  },
};

// land : part de terres visée ; isles : part laissée aux îles du large ; aside : décalage possible vers un bord
export const FJORD_FAMILIES = {
  cordillera: { land: 0.29, isles: [0.1, 0.22], aside: 1 },
  twins: { land: 0.28, isles: [0.05, 0.12], aside: 0.9 },
  icecap: { land: 0.29, isles: [0.18, 0.3], aside: 1 },
  sounds: { land: 0.28, isles: [0.02, 0.05], aside: 0.9 },
  gulf: { land: 0.28, isles: [0.03, 0.08], aside: 0.9 },
  peninsula: { land: 0.28, isles: [0.05, 0.14], aside: 0.9 },
  ranges: { land: 0.28, isles: [0.05, 0.12], aside: 0.9 },
};

/**
 * Plan d'un monde Fjords : masses, bras de mer (cuts), détroits entre voisines (straits), orientation des fjords (face, grain, center) et
 * part de la carte à émerger (landRatio). gain : agrandissement du paramètre « Part des terres », sans effet sur les tirages rng().
 */
export function planFjords(aspect, rng, gain = 1) {
  const names = Object.keys(FJORD_FAMILIES);
  const family = names[Math.floor(rng() * names.length)];
  const { land, isles, aside } = FJORD_FAMILIES[family];
  const landRatio = land * between(rng, 0.94, 1.06) * gain;
  const area = landRatio * aspect * FRAME_AREA;
  const islesArea = area * between(rng, isles[0], isles[1]);
  const side = () => 0.5 + (rng() - 0.5) * aside;
  const { groups, cuts: drawn = [], face, grain, isTight = false } = FAMILIES[family](rng);
  const { masses, cuts } = fitToFrame({ groups, cuts: drawn }, area - islesArea, aspect, side(), side());
  const drawnCount = masses.length;

  const shares = rng() < 0.5 ? [0.6, 0.4] : [0.42, 0.33, 0.25];
  addSmaller(rng, masses, aspect, shares.map((s) => islesArea * s));
  const [anchor] = masses[0].pebbles;
  const before = { x: anchor.x, y: anchor.y };
  settle(masses, aspect, isTight ? between(rng, 0.03, 0.05) : between(rng, 0.05, 0.1));
  const dx = anchor.x - before.x;
  const dy = anchor.y - before.y;

  const straits = listStraits(masses, isTight ? drawnCount : 0);
  const all = masses[0].pebbles;
  return {
    family, landRatio, masses, straits, face, grain,
    center: { x: all.reduce((acc, p) => acc + p.x, 0) / all.length, y: all.reduce((acc, p) => acc + p.y, 0) / all.length },
    cuts: cuts.map((c) => ({ x1: c.x1 + dx, y1: c.y1 + dy, x2: c.x2 + dx, y2: c.y2 + dy, width: c.width })),
  };
}

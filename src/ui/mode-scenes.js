/**
 * Rôle : Les quatre scènes animées des cartes de modes : espion et chiffres flous, front entre deux nations, expédition dans les nuages, deux camps face à face.
 * Exports : MODE_SCENES (par identifiant de mode : init(tile), draw(tile, dt)).
 * Dépendances : src/core/noise.js, src/ui/mode-map.js, src/ui/mode-pixels.js. tile : voir src/ui/mode-art.js (inner = image, outer = calque qui dépasse).
 */

import { clamp01 } from '../core/noise.js';
import { bakeMap, bakeTints, curvePoint, drawBanner, drawBoat, drawColumn, drawMap, drawPill } from './mode-map.js';
import { FIRE, IVORY, PALETTES, drawClouds, drawFlag, hash, mix, packColor, textWidth, valueFbm, valueNoise, writeText } from './mode-pixels.js';

const { blue, red, violet, cyan, indigo, amber, coral, rose, tribe } = PALETTES;

// Carte dont les pays ne bougent pas : dessinée une fois, puis recopiée à chaque image
function bakeBackdrop({ inner, map, owners }, palettes, tint) {
  drawMap(inner, bakeTints(map, palettes, tint), owners);
  return inner.pixels.slice();
}

const chance = (rate, dt) => Math.random() < rate * dt;
const spread = (width) => (Math.random() - 0.5) * width;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/* Effectifs estimés : un espion va de voisin en voisin, son passage remplace un chiffre flou par le vrai */

const SPY_PALETTES = [null, blue, violet, amber];
const SPY_TRUTHS = [null, '36.4K', '71.8K'];
const KNOWN_FOR = 6.5;

// Étape du voyage : [départ, arrivée, avancée], pause comprise
function spyLeg(time) {
  const p = (time + 2) % 13;
  if (p < 3.4) return [0, 1, clamp01(p / 3)];
  if (p < 7.4) return [1, 2, clamp01((p - 4) / 3)];
  return [2, 0, clamp01((p - 8.4) / 4.2)];
}

function vagueCount(roll) {
  if (hash(roll, 1) > 0.5) return `${20 + Math.floor(hash(roll, 2) * 70)}.?K`;
  return `?${Math.floor(hash(roll, 3) * 10)}.${Math.floor(hash(roll, 4) * 10)}K`;
}

const intel = {
  init(tile) {
    const { width: W, height: H, viewHeight: V } = tile;
    tile.map = bakeMap(W, H, 21, (x, y) => 0.47 - Math.max(0, (x - W * 0.93) / W) * 9
      - Math.exp(-(((x - W * 0.62) / 7) ** 2) - (y / 9) ** 2) * 1.1);
    tile.owners = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const wobble = (valueNoise(y / 7, 2, 4) - 0.5) * 15 + (valueNoise(y / 2.5, 5, 9) - 0.5) * 5;
      for (let x = 0; x < W; x++) {
        if (tile.map.land[y * W + x]) tile.owners[y * W + x] = x < W * 0.24 + wobble ? 1 : x < W * 0.62 - wobble * 0.8 ? 2 : 3;
      }
    }
    tile.backdrop = bakeBackdrop(tile, SPY_PALETTES);
    tile.stops = [[0.1, 0.5], [0.43, 0.5], [0.79, 0.52]].map(([x, y]) => [Math.round(W * x), Math.round(V * y)]);
    tile.known = [0, 0, 0];
    tile.rings = [99, 99, 99];
    tile.spyAt = 0;
  },

  draw(tile, dt) {
    const { viewHeight: V, inner, time, stops, sparks } = tile;
    inner.pixels.set(tile.backdrop);

    const [from, to, progress] = spyLeg(time);
    const a = stops[from];
    const b = stops[to];
    const bend = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (to ? -7 : 9)];
    for (let k = 0.03; k < progress; k += 0.055) inner.set(...curvePoint(a, bend, b, k), IVORY, 0.65);

    const at = progress >= 1 ? to : 0;
    if (at && tile.spyAt !== at) {
      const { fill, border } = SPY_PALETTES[at + 1];
      tile.known[at] = KNOWN_FOR;
      tile.rings[at] = 0;
      for (let k = 0; k < 16; k++) {
        sparks.add({ x: stops[at][0], y: V * 0.22, vx: spread(44), vy: -14 - Math.random() * 26, gravity: 40, life: 1.1, colors: [IVORY, border, fill] });
      }
    }
    tile.spyAt = at;

    drawFlag(inner, stops[0][0] - 3, stops[0][1] + 1, blue, time);
    for (const k of [1, 2]) this.drawNeighbour(tile, k, dt);

    const [x, y] = curvePoint(a, bend, b, progress);
    inner.set(x, y, IVORY);
    inner.set(x - 1, y, blue.fill);
    inner.set(x, y + 1, blue.fill);
    inner.set(x - 1, y + 1, mix(blue.fill, [0, 0, 0], 0.5));
  },

  drawNeighbour(tile, k, dt) {
    const { viewHeight: V, inner, time, sparks } = tile;
    const [cx, cy] = tile.stops[k];
    const { border } = SPY_PALETTES[k + 1];
    const radius = (tile.rings[k] += dt * 16);
    tile.known[k] -= dt;
    drawFlag(inner, cx + 5, cy + 1, SPY_PALETTES[k + 1], time + k * 0.2);
    if (radius < 24) {
      for (let q = 0; q < 110; q++) inner.set(cx + Math.cos(q / 17.5) * radius, cy + Math.sin(q / 17.5) * radius * 0.75, IVORY, 0.8 * (1 - radius / 24));
    }
    const isKnown = tile.known[k] > 0;
    const text = isKnown ? SPY_TRUTHS[k] : vagueCount(Math.floor(time * 5) + k * 31);
    writeText(inner, cx - textWidth(SPY_TRUTHS[k]) / 2 + 1, V * 0.17, text, isKnown ? IVORY : border);
    if (!isKnown && chance(0.9 * tile.energy, dt)) {
      sparks.add({ x: cx + spread(20), y: V * 0.05, vy: -7, life: 2.2, glyph: '?', colors: [Math.random() > 0.4 ? border : IVORY] });
    }
  },
};

/* Rivaux : deux nations se disputent la carte, parmi des tribus. Le front brûle, avance et recule */

const RIVAL_PALETTES = [null, blue, red, tribe];
const RIVAL_TRIBES = [[0.13, 0.24, 6], [0.33, 0.86, 6], [0.3, 0.1, 4.5], [0.7, 0.12, 5.5], [0.67, 0.92, 5], [0.9, 0.62, 6.5]];
const FLAMES = [[0, 1], [1, 1], [2, 0.65], [-1, 0.55], [3, 0.4]];
const GAIN = [96, 214, 128];
const LOSS = [255, 128, 118];

const rivals = {
  init(tile) {
    const { width: W, height: H, viewHeight: V } = tile;
    tile.map = bakeMap(W, H, 58, (x) => 0.4 - Math.max(0, (W * 0.05 - x) / W) * 8 - Math.max(0, (x - W * 0.95) / W) * 8);
    tile.owners = new Uint8Array(W * H);
    tile.tints = bakeTints(tile.map, RIVAL_PALETTES, 0.42);
    tile.isTribe = new Uint8Array(W * H);
    tile.front = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const rough = (valueNoise(x / 3, y / 3, 6) - 0.5) * 3;
        if (RIVAL_TRIBES.some(([tx, ty, r]) => Math.hypot(x - tx * W, y - ty * V) < r + rough)) tile.isTribe[y * W + x] = 1;
      }
    }
  },

  draw(tile, dt) {
    const { width: W, height: H, viewHeight: V, inner, time, map, owners, front } = tile;
    const push = Math.sin(time * 0.45);
    for (let y = 0; y < H; y++) {
      front[y] = W * 0.5 + push * 6 + (valueNoise(y / 8, time * 0.35, 8) - 0.5) * 30 + (valueNoise(y / 3, time * 0.8, 3) - 0.5) * 8;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        owners[i] = !map.land[i] ? 0 : tile.isTribe[i] ? 3 : x < front[y] ? 1 : 2;
      }
    }
    drawMap(inner, tile.tints, owners);

    const middle = Math.round(V * 0.42);
    const left = [Math.round(W * 0.2), Math.round(V * 0.48)];
    const right = [Math.round(W * 0.81), middle];
    for (const [capital, palette, side] of [[left, blue, 1], [right, red, -1]]) {
      for (const k of [0, 1]) {
        const y = middle + (k ? 9 : -9);
        const target = [front[y] - side * 3, y];
        const phase = k * 0.5 + (side > 0 ? 0 : 0.25);
        if ((target[0] - capital[0]) * side > 8) drawColumn(inner, [capital[0] + side * 5, capital[1]], target, (time * 0.2 + phase) % 1, palette);
      }
    }
    this.drawFire(tile, dt);
    drawFlag(inner, ...left, blue, time);
    drawFlag(inner, ...right, red, time + 0.2);

    const gain = push * 17;
    const text = `${gain >= 0 ? '+' : '-'}${Math.round(12 + Math.abs(gain))}K`;
    drawPill(inner, clamp(front[middle] + 1, 14, W - 14), middle - 4, text, gain >= 0 ? GAIN : LOSS);
  },

  drawFire(tile, dt) {
    const { width: W, height: H, inner, time, owners, sparks, energy } = tile;
    const flicker = Math.floor(time * 6);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (owners[i] !== 1 || (owners[i + 1] !== 2 && owners[i + W] !== 2 && owners[i - W] !== 2)) continue;
        const heat = valueNoise(x / 3, y / 3 + time * 3, flicker) * (0.7 + 0.5 * energy);
        for (const [dx, k] of FLAMES) {
          const v = heat * k;
          if (v > 0.24) inner.set(x + dx, y, v > 0.72 ? FIRE[1] : v > 0.5 ? FIRE[2] : FIRE[3]);
        }
        if (chance(0.5 * energy, dt)) {
          sparks.add({ x, y, vx: spread(34), vy: -24 - Math.random() * 40, gravity: 44, life: 0.7 + Math.random() * 0.8, colors: FIRE, isBig: Math.random() > 0.8 });
        }
      }
    }
  },
};

/* Brouillard de guerre : une colonne avance sous les nuages, qui se referment derrière elle */

const pathOf = (tile, turn) => [
  tile.width * (0.5 + 0.36 * Math.sin(turn)),
  tile.viewHeight * (0.42 + 0.22 * Math.sin(turn * 2.3 + 0.6)),
];

const fog = {
  init(tile) {
    const { width: W, height: H } = tile;
    tile.map = bakeMap(W, H, 91, (x, y) => 0.24 - Math.exp(-(((x - W * 0.6 - Math.sin(y / 7) * 4) / 6) ** 2)) * 0.55);
    tile.seen = new Float32Array(W * H);
    tile.rough = Float32Array.from({ length: W * H }, (_, i) => (valueNoise((i % W) / 3, Math.floor(i / W) / 3, 2) - 0.5) * 4);
    const [near] = bakeTints(tile.map, [null]).fills;
    tile.near = near;
    tile.far = Uint32Array.from(tile.map.colors, (color) => packColor(mix(color, [10, 18, 32], 0.4)));
    // Chemin déjà parcouru : la carte ne s'ouvre pas sur un trou unique
    tile.trail = [];
    for (let k = 60; k >= 0; k--) {
      const place = pathOf(tile, tile.time * 0.24 - k * 0.02);
      tile.trail.unshift(place);
      this.look(tile, place, 0.1, 12);
    }
  },

  look({ width: W, height: H, seen }, [cx, cy], dt, radius) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const isNear = Math.hypot(x - cx, (y - cy) * 1.1) < radius;
        seen[i] = isNear ? Math.min(1, seen[i] + dt * 5) : Math.max(0, seen[i] - dt * 0.085);
      }
    }
  },

  draw(tile, dt) {
    const { width: W, height: H, inner, outer, time, seen, trail } = tile;
    const radius = 12 + 4 * tile.energy;
    const head = pathOf(tile, time * 0.24);
    const [cx, cy] = head;
    if (Math.hypot(cx - trail[0][0], cy - trail[0][1]) > 0.9) {
      trail.unshift(head);
      trail.length = Math.min(trail.length, 46);
    }
    this.look(tile, head, dt, radius);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const isFar = Math.hypot(x - cx, (y - cy) * 1.1) > radius + tile.rough[i];
        inner.pixels[i] = isFar ? tile.far[i] : tile.near[i];
      }
    }
    trail.forEach(([x, y], k) => {
      if (k > 7 && k % 3 === 0) inner.set(x, y, IVORY, 0.6);
    });
    for (let k = Math.min(6, trail.length - 1); k >= 0; k--) {
      const [x, y] = k ? trail[k] : head;
      inner.set(x, y, k === 0 ? IVORY : k % 2 ? blue.border : blue.fill);
      if (k && k < 5) inner.set(x, y + 1, mix(blue.fill, [0, 0, 0], 0.35));
    }

    const seenAt = (x, y) => seen[clamp(Math.floor(y), 0, H - 1) * W + clamp(Math.floor(x), 0, W - 1)];
    const awayAt = (x, y) => clamp01((Math.hypot(x - cx, (y - cy) * 1.1) - radius + 2) / 8);
    drawClouds(inner, { left: -8, top: -8, right: W + 8, bottom: H }, {
      time, speed: 2.4, scale: 1.2, seed: 5,
      sizeAt: (x, y) => 1.04 * Math.min(awayAt(x, y), 1 - seenAt(x, y) * 1.15),
    });
    // Quelques boules seulement passent le bord du haut, de trois ou quatre pixels
    drawClouds(outer, { left: 8, top: -1, right: W - 8, bottom: 1 }, {
      time, speed: 2.4, scale: 0.8, seed: 44, maxY: 1,
      sizeAt: (x, y) => {
        const isOnRim = y > -1.2 && y < 3 && x > 9 && x < W - 9 && valueNoise((x + time * 2.4) / 13, 3, 8) > 0.52;
        return isOnRim ? 0.56 * awayAt(x, y) * (1 - seenAt(x, y)) : 0;
      },
    });
  },
};

/* Coalition : deux camps de trois pays, de part et d'autre d'un détroit gardé */

const CAMP_PALETTES = [null, blue, cyan, indigo, coral, amber, rose];
const CAMP_CAPITALS = [[0.11, 0.42], [0.27, 0.82], [0.35, 0.32], [0.89, 0.42], [0.73, 0.82], [0.65, 0.32]];
const CAMP_ROADS = [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3]];
const CAMP_BANNERS = [[0.18, blue, 1], [0.24, cyan, 1], [0.82, coral, -1], [0.76, amber, -1]];
// Écart au milieu du détroit, vitesse et couleur de chaque patrouille
const CAMP_PATROLS = [[-2.5, 3.1, blue], [2.5, -3.6, coral]];

const coalition = {
  init(tile) {
    const { width: W, height: H, viewHeight: V } = tile;
    tile.strait = (y) => W * 0.5 + Math.sin(y / 7) * 4;
    tile.map = bakeMap(W, H, 133, (x, y) => 0.36 - Math.exp(-(((x - tile.strait(y)) / 8) ** 2)) * 1.1
      - Math.max(0, (W * 0.04 - x) / W) * 9 - Math.max(0, (x - W * 0.96) / W) * 9);
    tile.capitals = CAMP_CAPITALS.map(([x, y]) => [Math.round(x * W), Math.round(y * V)]);
    tile.owners = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!tile.map.land[y * W + x]) continue;
        const wx = x + (valueFbm(x / 7, y / 7, 3) - 0.5) * 13;
        const wy = y + (valueFbm(x / 7, y / 7, 8) - 0.5) * 13;
        const first = x < tile.strait(y) ? 0 : 3;
        let best = Infinity;
        for (let k = first; k < first + 3; k++) {
          const distance = Math.hypot(wx - tile.capitals[k][0], wy - tile.capitals[k][1]);
          if (distance >= best) continue;
          best = distance;
          tile.owners[y * W + x] = k + 1;
        }
      }
    }
    tile.backdrop = bakeBackdrop(tile, CAMP_PALETTES, 0.44);
  },

  draw(tile) {
    const { width: W, viewHeight: V, inner, outer, time, capitals, sparks, energy } = tile;
    inner.pixels.set(tile.backdrop);

    CAMP_ROADS.forEach(([from, to], k) => {
      const a = capitals[from];
      const b = capitals[to];
      const palette = CAMP_PALETTES[from + 1];
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      for (let i = 0; i < length; i += 3) inner.set(a[0] + ((b[0] - a[0]) * i) / length, a[1] + ((b[1] - a[1]) * i) / length, IVORY, 0.5);
      const progress = (time * 0.17 + k * 0.37) % 1;
      drawColumn(inner, a, b, progress, palette);
      if (progress > 0.985 && energy > 0.5) {
        for (let j = 0; j < 3; j++) {
          sparks.add({ x: b[0], y: b[1] - 3, vx: spread(24), vy: -22 - Math.random() * 20, gravity: 36, life: 1.2, colors: [IVORY, palette.border, palette.fill] });
        }
      }
    });

    const span = V + 14;
    for (const [offset, speed, palette] of CAMP_PATROLS) {
      const y = Math.round((((time * speed) % span) + span) % span - 6);
      drawBoat(inner, Math.round(tile.strait(y) + offset), y, Math.sign(speed), palette);
    }
    capitals.forEach(([x, y], k) => drawFlag(inner, x, y, CAMP_PALETTES[k + 1], time + k * 0.13));

    const rise = Math.round(5 * energy);
    CAMP_BANNERS.forEach(([x, palette, side], k) => {
      drawBanner(outer, Math.round(x * W), 3, 6 + rise + (k % 2 ? 0 : 2), palette, time + k * 0.4, side);
    });
  },
};

export const MODE_SCENES = { intel, rivals, fog, coalition };

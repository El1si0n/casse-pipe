/**
 * Rôle : Choix, une fois par carte, des zones de mer qui gèleront (détroits, fjords et baies des eaux froides), de leur lisière au large et du moment de leur gel.
 * Exports : iceZoneSteps.
 * Dépendances : config/constants.js, config/seasons.js, config/terrain.js, core/min-heap.js, core/noise.js, det-math.js, ice-fronts.js.
 */

import { DX4, DY4, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { createNoise2D, hashSeed } from '../core/noise.js';
import { zoneSteps } from './ice-fronts.js';

// Lignes de carte et cases d'une zone traitées à chaque étape de la préparation
const STEP_ROWS = 96;
const STEP_TILES = 4000;

function isSea(tid) {
  return tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER;
}

// Image intégrale des terres sur les lignes y0 à y1 (exclue) ; rend le nombre de cases de mer rencontrées
function sumLandRows(map, sum, y0, y1) {
  const { width, terrain } = map;
  const w1 = width + 1;
  let sea = 0;
  for (let y = y0; y < y1; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      if (!isSea(terrain[y * width + x])) row++;
      sum[(y + 1) * w1 + x + 1] = sum[y * w1 + x + 1] + row;
    }
    sea += width - row;
  }
  return sea;
}

// Part de terre autour d'une case (sum : image intégrale) : proche de 0 au large, élevée au fond d'un fjord ou d'un détroit
function createShelter(map, sum) {
  const { width, height } = map;
  const w1 = width + 1;
  const r = SEA_ICE.shelterRadius;
  return (x, y) => {
    const x0 = Math.max(0, x - r);
    const y0 = Math.max(0, y - r);
    const x1 = Math.min(width, x + r + 1);
    const y1 = Math.min(height, y + r + 1);
    const land = sum[y1 * w1 + x1] - sum[y0 * w1 + x1] - sum[y1 * w1 + x0] + sum[y0 * w1 + x0];
    return land / ((x1 - x0) * (y1 - y0));
  };
}

// Douceur de l'eau : 0 dans les mers les plus froides, 1 et plus là où la glace ne prend jamais. Le bruit, large puis fin,
// déchire cette limite, qui suivrait sinon une ligne est-ouest
function mildness(map, idx, x, y, noise) {
  const ragged = noise(x * 0.018, y * 0.018) + noise(x * 0.055 + 90, y * 0.055) * 0.55 + noise(x * 0.17, y * 0.17 + 90) * 0.2;
  const t = map.temperature[idx] + ragged * SEA_ICE.roughness;
  return Math.max(0, (t - SEA_ICE.coldest) / (SEA_ICE.mildest - SEA_ICE.coldest));
}

// Eau libre, en cases, entre une case et la lisière que la glace ne dépasse pas près du cadre de la carte (négative au-delà).
// La lisière ondule largement au large et se resserre le long des côtes : la glace ne s'arrête jamais au cordeau
function createRim(map, shelter, noise) {
  const { width, height } = map;
  const { rimMargin, rimSway, rimFade } = SEA_ICE;
  return (x, y) => {
    const edge = Math.min(x, y, width - 1 - x, height - 1 - y) - rimMargin;
    if (edge <= 0 || edge >= rimSway + rimFade) return edge;
    const wave = 0.5 + noise(x * 0.021 + 170, y * 0.021) * 0.42 + noise(x * 0.06, y * 0.06 + 170) * 0.13 + noise(x * 0.22 + 60, y * 0.22) * 0.05;
    const offing = 1 - Math.min(1, shelter(x, y) * 2.6);
    return edge - Math.max(0.08, wave) * rimSway * (0.35 + 0.65 * offing);
  };
}

// Nombre de masses terrestres distinctes en vue : au-delà d'une, la glace y ouvrira un passage à pied
function landsInSight(map, x, y) {
  const { width, height, landComponent } = map;
  let first = 0;
  for (let d = 0; d < 8; d++) {
    for (let k = 1; k <= SEA_ICE.straitSight; k++) {
      const nx = x + NAVAL_DX8[d] * k;
      const ny = y + NAVAL_DY8[d] * k;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) break;
      const comp = landComponent[ny * width + nx];
      if (comp === 0) continue;
      if (first === 0) first = comp;
      else if (comp !== first) return 2;
      break;
    }
  }
  return first ? 1 : 0;
}

// Points de départ possibles, au contact d'une terre, sur les lignes y0 à y1 (exclue)
function collectSeeds(map, shelter, rim, noise, seeds, y0, y1) {
  const { width, terrain, landComponent } = map;
  const margin = SEA_ICE.rimMargin;
  for (let y = y0; y < y1; y++) {
    // Échantillon d'une case sur sept, décalé à chaque ligne
    for (let x = margin + ((y * 3) % 7); x < width - margin; x += 7) {
      const idx = y * width + x;
      if (!isSea(terrain[idx])) continue;
      if (!landComponent[idx - 1] && !landComponent[idx + 1] && !landComponent[idx - width] && !landComponent[idx + width]) continue;
      const mild = mildness(map, idx, x, y, noise);
      if (mild >= 1 || rim(x, y) <= 0) continue;
      const strait = landsInSight(map, x, y) > 1 ? SEA_ICE.straitBonus : 0;
      seeds.push({ x, y, score: shelter(x, y) + strait - mild * 0.6 });
    }
  }
}

/**
 * Étend une zone depuis son point de départ, case la plus abritée d'abord ; elle est d'un seul tenant et borde une terre.
 * Deux zones ne se touchent jamais (gelées séparément). Générateur : les cases sont rendues à la fin.
 */
function* growZone(map, seed, id, size, zoneAt, queued, stamp, shelter, rim, noise) {
  const { width, terrain } = map;
  const radius = Math.sqrt(size);
  const heap = new TypedMinHeap(size * 4 + 8);
  const tiles = [];
  const start = seed.y * width + seed.x;
  queued[start] = stamp;
  heap.push(start, 0);
  while (heap.size > 0 && tiles.length < size) {
    const idx = heap.pop();
    const x = idx % width;
    const y = (idx / width) | 0;
    let touchesOther = false;
    for (let d = 0; d < 4; d++) {
      const other = zoneAt[idx + DY4[d] * width + DX4[d]];
      if (other !== 0 && other !== id) touchesOther = true;
    }
    if (touchesOther) continue;
    zoneAt[idx] = id;
    tiles.push(idx);
    if (tiles.length % STEP_TILES === 0) yield;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      const n = ny * width + nx;
      if (queued[n] === stamp || zoneAt[n] !== 0 || !isSea(terrain[n])) continue;
      const room = rim(nx, ny);
      if (room <= 0) continue;
      const mild = mildness(map, n, nx, ny, noise);
      if (mild >= 1) continue;
      queued[n] = stamp;
      const reluctance = Math.max(0, 1 - room / SEA_ICE.rimFade);
      const cost =
        DMath.hypot(nx - seed.x, ny - seed.y) / radius + (1 - shelter(nx, ny)) * 2.4 + mild * 0.3 + reluctance * reluctance * 1.5 +
        noise(nx * 0.045 + 300, ny * 0.045) * 0.24 + noise(nx * 0.13, ny * 0.13 + 300) * 0.06;
      heap.push(n, cost);
    }
  }
  return tiles;
}

// Rend à la mer les fils de glace d'une case de large, eau libre des deux côtés, laissés par une zone arrêtée en plein contournement
function trimThreads(map, tiles, id, zoneAt) {
  const { width, terrain } = map;
  const isOpen = (idx) => zoneAt[idx] !== id && isSea(terrain[idx]);
  const threads = new Set(tiles.filter((i) => (isOpen(i - 1) && isOpen(i + 1)) || (isOpen(i - width) && isOpen(i + width))));
  for (const i of threads) zoneAt[i] = 0;
  return tiles.filter((i) => !threads.has(i));
}

/**
 * Zones de gel de la carte, des plus froides aux plus douces, numéro de zone de chaque case (0 : hors de ces zones) et image intégrale des terres.
 * Générateur : chaque étape dure quelques millisecondes, le résultat est rendu à la fin.
 */
export function* iceZoneSteps(map) {
  const { width, height } = map;
  const zoneAt = new Uint8Array(width * height);
  const zones = [];
  if (!map.temperature) return { zones, zoneAt };
  const landSum = new Int32Array((width + 1) * (height + 1));
  let sea = 0;
  for (let y = 0; y < height; y += STEP_ROWS) {
    sea += sumLandRows(map, landSum, y, Math.min(height, y + STEP_ROWS));
    yield;
  }
  let budget = Math.floor(sea * SEA_ICE.seaShare);
  const size = Math.floor(width * height * SEA_ICE.zoneArea);
  const spacing = Math.sqrt(size) * SEA_ICE.zoneSpacing;

  const noise = createNoise2D(hashSeed(map.seed) ^ 0x1ce);
  const shelter = createShelter(map, landSum);
  const rim = createRim(map, shelter, noise);
  const queued = new Uint16Array(width * height);
  const picked = [];
  const seeds = [];
  const lastRow = height - SEA_ICE.rimMargin;
  for (let y = SEA_ICE.rimMargin; y < lastRow; y += STEP_ROWS) {
    collectSeeds(map, shelter, rim, noise, seeds, y, Math.min(lastRow, y + STEP_ROWS));
    yield;
  }
  // Des plus intéressants aux moins intéressants
  seeds.sort((a, b) => b.score - a.score);
  for (const seed of seeds) {
    if (zones.length >= SEA_ICE.maxZones || budget < size * 0.3) break;
    if (zoneAt[seed.y * width + seed.x] !== 0) continue;
    if (picked.some((p) => DMath.hypot(p.x - seed.x, p.y - seed.y) < p.keepOff)) continue;
    picked.push(seed);
    const id = zones.length + 1;
    const varied = size * (1 + noise(seed.x * 0.37, seed.y * 0.37) * 0.4);
    const grown = yield* growZone(map, seed, id, Math.floor(Math.min(budget, varied)), zoneAt, queued, picked.length, shelter, rim, noise);
    const tiles = trimThreads(map, grown, id, zoneAt);
    seed.keepOff = spacing * Math.min(1, 0.35 + tiles.length / size);
    yield;
    if (tiles.length < size * SEA_ICE.zoneMinSize) {
      // Simple anse : trop petite pour compter, rendue à la mer libre
      for (const i of tiles) zoneAt[i] = 0;
      continue;
    }
    budget -= tiles.length;
    const zone = yield* zoneSteps(map, tiles, SEA_ICE.zoneSteps, noise);
    // Un morceau que plus rien ne relie à une rive ne gèle pas
    for (const i of tiles) zoneAt[i] = 0;
    if (!zone) continue;
    for (const i of zone.tiles) zoneAt[i] = id;
    zones.push({ ...zone, kind: 'sea', ice: TERRAIN.SEA_ICE, mild: map.temperature[seed.y * width + seed.x] });
  }
  // Les eaux les plus froides prennent les premières et fondent les dernières
  zones.sort((a, b) => a.mild - b.mild);
  const wholeFreeze = SEA_ICE.fullWinter - SEA_ICE.startWinter;
  zones.forEach((z, i) => {
    const start = zones.length > 1 ? (i / (zones.length - 1)) * (1 - SEA_ICE.zoneSpan) : 0;
    z.winterStart = SEA_ICE.startWinter + start * wholeFreeze;
    z.winterSpan = SEA_ICE.zoneSpan * wholeFreeze;
  });
  return { zones, zoneAt, landSum };
}

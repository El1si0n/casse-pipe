/**
 * Rôle : Choix, une fois par carte, des petites zones de mer qui gèleront (détroits, fjords et baies des eaux froides) et de l'ordre de gel de leurs cases.
 * Exports : iceZoneSteps.
 * Dépendances : config/constants.js, config/seasons.js, config/terrain.js, core/min-heap.js, core/noise.js, det-math.js.
 */

import { DX4, DY4, NAVAL_DX8, NAVAL_DY8 } from '../config/constants.js';
import { SEA_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { TypedMinHeap } from '../core/min-heap.js';
import { createNoise2D, hashSeed } from '../core/noise.js';

// Lignes de carte traitées à chaque étape de la préparation
const STEP_ROWS = 96;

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

// Douceur de l'eau : 0 dans les mers les plus froides, 1 et plus là où la glace ne prend jamais
function mildness(map, idx, x, y, noise) {
  const t = map.temperature[idx] + noise(x * 0.018, y * 0.018) * SEA_ICE.roughness;
  return Math.max(0, (t - SEA_ICE.coldest) / (SEA_ICE.mildest - SEA_ICE.coldest));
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
function collectSeeds(map, shelter, noise, seeds, y0, y1) {
  const { width, terrain, landComponent } = map;
  const rim = SEA_ICE.rimMargin;
  for (let y = y0; y < y1; y++) {
    // Échantillon d'une case sur sept, décalé à chaque ligne
    for (let x = rim + ((y * 3) % 7); x < width - rim; x += 7) {
      const idx = y * width + x;
      if (!isSea(terrain[idx])) continue;
      if (!landComponent[idx - 1] && !landComponent[idx + 1] && !landComponent[idx - width] && !landComponent[idx + width]) continue;
      const mild = mildness(map, idx, x, y, noise);
      if (mild >= 1) continue;
      const strait = landsInSight(map, x, y) > 1 ? SEA_ICE.straitBonus : 0;
      seeds.push({ x, y, score: shelter(x, y) + strait - mild * 0.6 });
    }
  }
}

/**
 * Étend une zone depuis son point de départ, case la plus abritée d'abord : l'ordre obtenu est celui du gel, et
 * toute portion déjà prise reste d'un seul tenant. Deux zones ne se touchent jamais (gelées séparément).
 */
function growZone(map, seed, id, size, zoneAt, queued, stamp, shelter, noise) {
  const { width, height, terrain } = map;
  const radius = Math.sqrt(size);
  const rim = SEA_ICE.rimMargin;
  const heap = new TypedMinHeap(size * 4 + 8);
  const tiles = [];
  const start = seed.y * width + seed.x;
  queued[start] = stamp;
  heap.push(start, 0);
  let floor = 0;
  while (heap.size > 0 && tiles.length < size) {
    floor = Math.max(floor, heap.val[0]);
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
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < rim || nx >= width - rim || ny < rim || ny >= height - rim) continue;
      const n = ny * width + nx;
      if (queued[n] === stamp || zoneAt[n] !== 0 || !isSea(terrain[n])) continue;
      const mild = mildness(map, n, nx, ny, noise);
      if (mild >= 1) continue;
      queued[n] = stamp;
      const cost =
        DMath.hypot(nx - seed.x, ny - seed.y) / radius + (1 - shelter(nx, ny)) * 2.4 + mild * 0.3 +
        noise(nx * 0.045 + 300, ny * 0.045) * 0.4 + noise(nx * 0.13, ny * 0.13 + 300) * 0.09;
      heap.push(n, Math.max(floor, cost));
    }
  }
  return tiles;
}

function describeZone(map, id, seed, tiles) {
  const { width, terrain, landComponent } = map;
  const steps = SEA_ICE.zoneSteps;
  const n = tiles.length;
  let minX = map.width;
  let maxX = 0;
  let minY = map.height;
  let maxY = 0;
  // Terres touchées à chaque palier : la glace les relie entre elles
  const lands = [[]];
  const touched = new Set();
  let done = 0;
  for (let s = 1; s <= steps; s++) {
    const end = Math.ceil((n * s) / steps);
    for (; done < end; done++) {
      const idx = tiles[done];
      const x = idx % width;
      const y = (idx / width) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let d = 0; d < 4; d++) {
        const comp = landComponent[idx + DY4[d] * width + DX4[d]];
        if (comp !== 0) touched.add(comp);
      }
    }
    lands.push([...touched]);
  }
  const mild = map.temperature[seed.y * width + seed.x];
  return {
    id, minX, minY, maxX, maxY, lands, mild,
    tiles: Int32Array.from(tiles),
    original: Uint8Array.from(tiles, (i) => terrain[i]),
    level: 0, label: 0, start: 0, front: 0,
  };
}

/**
 * Zones de gel de la carte, des plus froides aux plus douces, et numéro de zone de chaque case (0 : jamais gelée).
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
  const queued = new Uint16Array(width * height);
  const picked = [];
  const seeds = [];
  const lastRow = height - SEA_ICE.rimMargin;
  for (let y = SEA_ICE.rimMargin; y < lastRow; y += STEP_ROWS) {
    collectSeeds(map, shelter, noise, seeds, y, Math.min(lastRow, y + STEP_ROWS));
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
    const tiles = growZone(map, seed, id, Math.floor(Math.min(budget, varied)), zoneAt, queued, picked.length, shelter, noise);
    seed.keepOff = spacing * Math.min(1, 0.35 + tiles.length / size);
    yield;
    if (tiles.length < size * SEA_ICE.zoneMinSize) {
      // Simple anse : trop petite pour compter, rendue à la mer libre
      for (const i of tiles) zoneAt[i] = 0;
      continue;
    }
    budget -= tiles.length;
    zones.push(describeZone(map, id, seed, tiles));
  }
  // Les eaux les plus froides prennent les premières et fondent les dernières
  zones.sort((a, b) => a.mild - b.mild);
  zones.forEach((z, i) => {
    z.start = zones.length > 1 ? (i / (zones.length - 1)) * (1 - SEA_ICE.zoneSpan) : 0;
  });
  return { zones, zoneAt };
}

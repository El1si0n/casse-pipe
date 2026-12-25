/**
 * Rôle : Avancée de la glace dans une zone de gel : cases rangées depuis les rives vers le large, et morceaux d'un seul tenant à chaque palier.
 * Exports : zoneSteps, frozenCount.
 * Dépendances : config/constants.js, core/min-heap.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { TypedMinHeap } from '../core/min-heap.js';

// Bras de glace inégaux : avance ou retard d'une case (en cases), par grandes langues au large et petites dents partout
const TONGUES = 7;
const TEETH = 1.8;
// Cases rangées à chaque étape de la préparation
const STEP_TILES = 3000;

// Distance de chaque case de la zone à la plus proche case côtière, comptée dans la zone ; shore : cases au contact d'une terre où l'on marche
function measureFromShore(width, tiles, rank, shore) {
  const dist = new Int32Array(tiles.length).fill(-1);
  const queue = shore.slice();
  for (const i of queue) dist[i] = 0;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (let d = 0; d < 4; d++) {
      const n = rank.get(tiles[i] + DY4[d] * width + DX4[d]);
      if (n === undefined || dist[n] !== -1) continue;
      dist[n] = dist[i] + 1;
      queue.push(n);
    }
  }
  return dist;
}

/**
 * Cases dans leur ordre de gel : la glace part des rives et se referme au milieu. Chaque case prise touche la rive ou une
 * case déjà prise, si bien que tout morceau de glace tient toujours à une terre.
 */
function* orderFromShore(map, tiles, noise) {
  const { width, landComponent } = map;
  const rank = new Map(tiles.map((idx, i) => [idx, i]));
  const shore = [];
  for (let i = 0; i < tiles.length; i++) {
    if (DX4.some((dx, d) => landComponent[tiles[i] + DY4[d] * width + dx] !== 0)) shore.push(i);
  }
  yield;
  const dist = measureFromShore(width, tiles, rank, shore);
  yield;
  const lead = (i) => {
    const x = tiles[i] % width;
    const y = (tiles[i] / width) | 0;
    // Les langues ne se forment qu'en gagnant le large : une anse étroite garde un gel régulier
    const reach = Math.min(1, dist[i] / 12);
    return dist[i] + noise(x * 0.05 + 80, y * 0.05) * TONGUES * reach + noise(x * 0.16, y * 0.16) * TEETH;
  };
  const heap = new TypedMinHeap(tiles.length + 1);
  const queued = new Uint8Array(tiles.length);
  for (const i of shore) {
    queued[i] = 1;
    heap.push(i, lead(i));
  }
  const ordered = [];
  while (heap.size > 0) {
    const i = heap.pop();
    ordered.push(tiles[i]);
    if (ordered.length % STEP_TILES === 0) yield;
    for (let d = 0; d < 4; d++) {
      const n = rank.get(tiles[i] + DY4[d] * width + DX4[d]);
      if (n === undefined || queued[n]) continue;
      queued[n] = 1;
      heap.push(n, lead(n));
    }
  }
  return ordered;
}

/** Cases gelées d'une zone au palier level. */
export function frozenCount(zone, level) {
  return Math.ceil((zone.tiles.length * level) / zone.steps);
}

// Morceaux d'un seul tenant formés par les count premières cases : terres que touche chacun, et morceau de chaque case
function describeStage(map, tiles, rank, count) {
  const { width, landComponent } = map;
  const pieceOf = new Uint16Array(count);
  const lands = [];
  const queue = [];
  for (let start = 0; start < count; start++) {
    if (pieceOf[start] !== 0) continue;
    const touched = new Set();
    pieceOf[start] = lands.length + 1;
    queue.length = 0;
    queue.push(start);
    for (let head = 0; head < queue.length; head++) {
      for (let d = 0; d < 4; d++) {
        const idx = tiles[queue[head]] + DY4[d] * width + DX4[d];
        if (landComponent[idx] !== 0) touched.add(landComponent[idx]);
        const n = rank.get(idx);
        if (n === undefined || n >= count || pieceOf[n] !== 0) continue;
        pieceOf[n] = lands.length + 1;
        queue.push(n);
      }
    }
    lands.push([...touched]);
  }
  return { lands, pieceOf };
}

/**
 * Zone de gel faite des cases tiles, prise en steps paliers ; null si aucune terre ne la borde. Le moment du gel (winterStart,
 * winterSpan) reste à fixer. Générateur : chaque étape dure quelques millisecondes, la zone est rendue à la fin.
 */
export function* zoneSteps(map, tiles, steps, noise) {
  const ordered = yield* orderFromShore(map, tiles, noise);
  yield;
  if (ordered.length === 0) return null;
  let minX = map.width;
  let maxX = 0;
  let minY = map.height;
  let maxY = 0;
  for (const idx of ordered) {
    const x = idx % map.width;
    const y = (idx / map.width) | 0;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // level : paliers pris ; front : part prise à l'image, qui avance en continu
  const zone = { minX, minY, maxX, maxY, steps, tiles: Int32Array.from(ordered), level: 0, front: 0 };
  const rank = new Map(ordered.map((idx, i) => [idx, i]));
  zone.stages = [];
  for (let s = 0; s <= steps; s++) {
    zone.stages.push(describeStage(map, ordered, rank, frozenCount(zone, s)));
    yield;
  }
  return zone;
}

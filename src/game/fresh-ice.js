/**
 * Rôle : Choix, une fois par carte, des eaux qui gèleront selon leur seule température : lacs pris d'un bloc, fleuves et bras de mer étroits par tronçons, rivières case par case.
 * Exports : freshIceSteps, followRiverIce.
 * Dépendances : config/constants.js, config/seasons.js, config/terrain.js, core/noise.js, ice-fronts.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { FRESH_ICE } from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import { createNoise2D, hashSeed } from '../core/noise.js';
import { zoneSteps } from './ice-fronts.js';

// Lignes de carte traitées à chaque étape de la préparation
const STEP_ROWS = 160;

// Eaux prises par zones : famille d'annonces, glace posée, température limite et cases d'un tronçon
const { mildest, fleuvePiece, inletPiece } = FRESH_ICE;
const WATERS = {
  [TERRAIN.LAKE]: { kind: 'fresh', ice: TERRAIN.FROZEN_LAKE, mildest: mildest.lake, piece: Infinity },
  [TERRAIN.FLEUVE]: { kind: 'fresh', ice: TERRAIN.FROZEN_FLEUVE, mildest: mildest.fleuve, piece: fleuvePiece },
};
const INLET = { kind: 'sea', ice: TERRAIN.SEA_ICE, mildest: mildest.inlet, piece: inletPiece };

// Intensité de l'hiver à laquelle gèle une eau de température t ; Infinity si elle ne gèle jamais
function winterNeeded(t, mildest) {
  if (t >= mildest) return Infinity;
  const { coldest, startWinter, fullWinter } = FRESH_ICE;
  return startWinter + Math.max(0, (t - coldest) / (mildest - coldest)) * (fullWinter - startWinter);
}

// Cases de la même eau reliées à start (isSame : la case en fait partie), au plus limit ; taken reçoit la marque id
function collectWater(map, start, limit, isSame, taken, id) {
  const { width } = map;
  const tiles = [start];
  taken[start] = id;
  for (let head = 0; head < tiles.length && tiles.length < limit; head++) {
    for (let d = 0; d < 4 && tiles.length < limit; d++) {
      const n = tiles[head] + DY4[d] * width + DX4[d];
      if (taken[n] !== 0 || !isSame(n)) continue;
      taken[n] = id;
      tiles.push(n);
    }
  }
  return tiles;
}

// Tronçon de la même eau, voisin d'un reste trop court pour geler seul, ou null
function neighborPiece(map, pieces, tiles, taken, id, water) {
  for (const idx of tiles) {
    for (let d = 0; d < 4; d++) {
      const other = taken[idx + DY4[d] * map.width + DX4[d]];
      const piece = other !== id && pieces.get(other);
      if (piece && piece.water === water) return piece;
    }
  }
  return null;
}

function meanTemperature(map, tiles) {
  let sum = 0;
  for (const idx of tiles) sum += map.temperature[idx];
  return sum / tiles.length;
}

/**
 * Eaux douces et bras de mer étroits (narrow : leurs cases) de la carte : zones (lacs et tronçons, au format des zones de banquise) et rivières
 * (cases des plus froides aux plus douces, avec l'hiver qu'il faut à chacune). Générateur : chaque étape dure quelques millisecondes.
 */
export function* freshIceSteps(map, narrow) {
  const { width, height, terrain } = map;
  const rivers = { tiles: new Int32Array(0), needs: new Float64Array(0), frozen: 0 };
  if (!map.temperature) return { zones: [], rivers };
  const noise = createNoise2D(hashSeed(map.seed) ^ 0xf4e5);
  const taken = new Uint16Array(width * height);
  const pieces = new Map();
  const cold = [];
  let nextId = 1;
  // Le tour de la carte est toujours en mer : aucune eau douce ne touche le bord
  for (let y = 1; y < height - 1; y++) {
    if (y % STEP_ROWS === 0) yield;
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const tid = terrain[idx];
      if (tid === TERRAIN.RIVER) {
        const need = winterNeeded(map.temperature[idx] + noise(x * 0.05, y * 0.05) * FRESH_ICE.roughness, FRESH_ICE.mildest.river);
        if (need < Infinity) cold.push({ idx, need });
        continue;
      }
      const water = narrow[idx] ? INLET : WATERS[tid];
      if (!water || taken[idx] !== 0) continue;
      const id = nextId++;
      const isSame = water === INLET ? (n) => narrow[n] === 1 : (n) => terrain[n] === tid;
      const tiles = collectWater(map, idx, water.piece, isSame, taken, id);
      const isScrap = water !== WATERS[TERRAIN.LAKE] && tiles.length < FRESH_ICE.minPiece;
      const host = isScrap ? neighborPiece(map, pieces, tiles, taken, id, water) : null;
      if (host) {
        for (const i of tiles) taken[i] = host.id;
        host.tiles.push(...tiles);
      } else if (!isScrap || water !== INLET) {
        // Une simple échancrure de la côte reste en mer libre
        pieces.set(id, { id, water, tiles });
      }
    }
  }
  yield;

  const zones = [];
  for (const { water, tiles } of pieces.values()) {
    const need = winterNeeded(meanTemperature(map, tiles), water.mildest);
    if (need === Infinity) continue;
    const zone = yield* zoneSteps(map, tiles, 1, noise);
    // Eau cernée de sommets : la glace n'y mènerait nulle part
    if (!zone) continue;
    zones.push({
      ...zone, kind: water.kind, ice: water.ice, winterStart: need - FRESH_ICE.span / 2, winterSpan: FRESH_ICE.span,
    });
  }
  cold.sort((a, b) => a.need - b.need || a.idx - b.idx);
  rivers.tiles = Int32Array.from(cold, (c) => c.idx);
  rivers.needs = Float64Array.from(cold, (c) => c.need);
  return { zones, rivers };
}

/** Gèle ou dégèle les rivières jusqu'à l'intensité de l'hiver donnée. Déjà franchissables, elles ne changent ni de maître ni de masse terrestre. */
export function followRiverIce(map, rivers, winter) {
  const { tiles, needs } = rivers;
  while (rivers.frozen < tiles.length && needs[rivers.frozen] <= winter) map.terrain[tiles[rivers.frozen++]] = TERRAIN.FROZEN_RIVER;
  while (rivers.frozen > 0 && needs[rivers.frozen - 1] > winter) map.terrain[tiles[--rivers.frozen]] = TERRAIN.RIVER;
}

/**
 * Rôle : Décroissance thermique, consolidation sectorielle, chaleur jaune→rouge, chocs frontaux et chocs de flanc entre offensives voisines.
 * Exports : decayFrontHeat, resolveFrontlineClashes, computeCombatHeatLevel, packCombatHeat.
 * Dépendances : src/config/constants.js, src/config/terrain.js, front-sectors.js, frontiers.js, det-math.js.
 */

import { FLANK_CLASH_REACH } from '../config/constants.js';
import { getTerrainMeta } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { assignWaveToSector, pruneFrontTracks, trackFrontSectors } from './front-sectors.js';
import { feedWaveFrontier } from './frontiers.js';

const LOG_DENSITY_MAX = DMath.log10(1 + 650 / 28);
const LOG_SCALE_MAX = DMath.log10(1 + 20000 / 500);

export function computeCombatHeatLevel(troops, frontWidth) {
  const perTile = troops / Math.max(6, frontWidth || 12);
  const densityNorm = DMath.log10(1 + perTile / 28) / LOG_DENSITY_MAX;
  const scaleNorm = DMath.log10(1 + troops / 500) / LOG_SCALE_MAX;
  const norm = Math.max(0, Math.min(1, densityNorm * 0.65 + scaleNorm * 0.35));
  return Math.max(0, Math.min(15, Math.round(norm * 15)));
}

export function packCombatHeat(level, ttl = 5) {
  const clampedTtl = ttl < 1 ? 1 : ttl > 15 ? 15 : ttl | 0;
  const clampedLvl = level < 0 ? 0 : level > 15 ? 15 : level | 0;
  return (clampedTtl << 4) | clampedLvl;
}

function writeCombatHeatPixel(heat, idx, level, ttl) {
  const packed = packCombatHeat(level, ttl);
  const cur = heat.clash[idx];
  if (cur === 0 || (cur & 0x0f) <= (packed & 0x0f)) {
    heat.setClash(idx, packed);
  }
}

/** Estompe les traces de combat : seules les cases encore chaudes sont parcourues, les refroidies quittent la liste. */
export function decayFrontHeat(state) {
  const { heat } = state;
  const { front, clash, cells, listed } = heat;
  let heatChanged = false;
  let kept = 0;
  for (let i = 0; i < heat.count; i++) {
    const idx = cells[i];
    const fv = front[idx];
    const cv = clash[idx];
    if (fv > 0 || cv > 0) {
      if (fv > 0) front[idx] = fv > 38 ? fv - 38 : 0;
      if (cv > 0) {
        const nextTtl = (cv >> 4) - 1;
        clash[idx] = nextTtl > 0 ? (nextTtl << 4) | (cv & 0x0f) : 0;
      }
      heatChanged = true;
      state.markDirtyIndex(idx);
    }
    if (front[idx] > 0 || clash[idx] > 0) cells[kept++] = idx;
    else listed[idx] = 0;
  }
  heat.count = kept;
  return heatChanged;
}

function getCachedSectors(state, cache, a, b) {
  const lowId = a.id <= b.id ? a.id : b.id;
  const highId = a.id <= b.id ? b.id : a.id;
  const key = `${lowId}:${highId}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = { sectors: trackFrontSectors(state, a, b), lowId };
    cache.set(key, entry);
  }
  return { sectors: entry.sectors, aIsSideA: a.id === entry.lowId };
}

function consolidateCombatWaves(state, sectorCache) {
  const width = state.map.width;

  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive || ent.waves.length === 0) continue;

    const byTargetSector = new Map();
    for (let w = ent.waves.length - 1; w >= 0; w--) {
      const wave = ent.waves[w];
      wave.inClash = false;
      wave.clashOpponent = null;
      wave.isFlankClash = false;
      wave._sectorIdx = -1;

      if (wave.targetOwnerId === 0) continue;
      if (wave.remainingTroops < 1.5) {
        ent.waves.splice(w, 1);
        continue;
      }

      const defender = state.getEntity(wave.targetOwnerId);
      if (!defender || !defender.alive) {
        state.pockets.giveBack(ent, wave.pocket, wave.remainingTroops);
        ent.waves.splice(w, 1);
        continue;
      }

      const { sectors, aIsSideA } = getCachedSectors(state, sectorCache, ent, defender);
      if (sectors.length === 0) {
        state.pockets.giveBack(ent, wave.pocket, wave.remainingTroops);
        ent.waves.splice(w, 1);
        continue;
      }

      const sIdx = assignWaveToSector(wave, sectors, aIsSideA, width);
      if (sIdx < 0) {
        state.pockets.giveBack(ent, wave.pocket, wave.remainingTroops);
        ent.waves.splice(w, 1);
        continue;
      }

      const key = `${defender.id}:${sIdx}`;
      const existing = byTargetSector.get(key);
      if (existing) {
        existing.remainingTroops += wave.remainingTroops;
        existing.frontWidth = Math.max(existing.frontWidth, wave.frontWidth);
        // Le front garde le numéro de sa plus ancienne offensive : un appui long en cours sur sa pastille reste valable
        existing.id = Math.min(existing.id, wave.id);
        ent.waves.splice(w, 1);
      } else {
        wave._sectorIdx = sIdx;
        wave.sectorId = sectors[sIdx].id;
        feedWaveFrontier(state, wave, ent.id, aIsSideA ? sectors[sIdx].enemyPoints : sectors[sIdx].points);
        byTargetSector.set(key, wave);
      }
    }
  }
}

function paintThermalBorder(state, pts, baseLevel, ttl) {
  const width = state.map.width;
  const tick = state._simTick;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const jitter = (((p.x * 13 + p.y * 7 + tick) & 7) === 0 ? 1 : 0);
    const idx = p.y * width + p.x;
    writeCombatHeatPixel(state.heat, idx, Math.min(15, baseLevel + jitter), ttl);
    state.markDirtyIndex(idx);
  }
}

function averageDefense(state, pts) {
  const { width, terrain } = state.map;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) sum += getTerrainMeta(terrain[pts[i].y * width + pts[i].x]).defense || 1.0;
  return pts.length > 0 ? sum / pts.length : 1.0;
}

function paintClashSector(state, sector, aIsSideA, waveA, waveB) {
  const ptsA = aIsSideA ? sector.points : sector.enemyPoints;
  const ptsB = aIsSideA ? sector.enemyPoints : sector.points;
  const baseLevel = computeCombatHeatLevel(waveA.remainingTroops + waveB.remainingTroops, sector.count);

  paintThermalBorder(state, ptsA, baseLevel, 5);
  paintThermalBorder(state, ptsB, Math.max(0, baseLevel - 2), 5);

  const fx = waveA.frontX * 0.7 + sector.x * 0.3;
  const fy = waveA.frontY * 0.7 + sector.y * 0.3;
  waveA.frontX = fx;
  waveA.frontY = fy;
  waveB.frontX = fx;
  waveB.frontY = fy;
  waveA.frontWidth = Math.max(1, sector.count);
  waveB.frontWidth = Math.max(1, sector.count);
  waveA.clashDef = averageDefense(state, ptsA);
  waveB.clashDef = averageDefense(state, ptsB);
}

// Un pas de combat entre deux offensives : pertes des deux camps, puis chacune retient l'autre si elle tient encore debout
function exchangeLosses(waveA, waveB) {
  const smaller = Math.min(waveA.remainingTroops, waveB.remainingTroops);
  const clashBurn = Math.max(3, Math.min(smaller, 5 + smaller * 0.02));
  const ratioA = waveA.remainingTroops / Math.max(1, waveA.remainingTroops + waveB.remainingTroops);
  const defA = Math.max(0.85, waveA.clashDef || 1.0);
  const defB = Math.max(0.85, waveB.clashDef || 1.0);
  const terrainModA = Math.sqrt(defB / defA);

  const lossA = clashBurn * (1.24 - ratioA * 0.48) * terrainModA;
  const lossB = (clashBurn * (0.76 + ratioA * 0.48)) / terrainModA;

  waveA.remainingTroops = Math.max(0, waveA.remainingTroops - lossA);
  waveB.remainingTroops = Math.max(0, waveB.remainingTroops - lossB);
  if (waveA.remainingTroops < 1.5) waveA.remainingTroops = 0;
  if (waveB.remainingTroops < 1.5) waveB.remainingTroops = 0;

  const holds = waveA.remainingTroops > 0 && waveB.remainingTroops > 0;
  waveA.inClash = holds;
  waveB.inClash = holds;
  waveA.clashOpponent = holds ? waveB : null;
  waveB.clashOpponent = holds ? waveA : null;
}

/**
 * Offensives adverses menées côte à côte, chacune sur sa part du front : sans choc, elles se contournaient sans fin et
 * leurs avancées s'enroulaient l'une autour de l'autre. La plus forte passe, l'autre est retenue.
 */
function resolveFlankClashes(state, sectorCache) {
  for (let i = 0; i < state.entities.length; i++) {
    const a = state.entities[i];
    if (!a.alive) continue;
    for (const waveA of a.waves) {
      if (waveA.targetOwnerId <= a.id || waveA.inClash || waveA.remainingTroops < 1.5 || waveA._sectorIdx < 0) continue;
      const b = state.getEntity(waveA.targetOwnerId);
      if (!b || !b.alive) continue;
      let waveB = null;
      let bestD2 = FLANK_CLASH_REACH * FLANK_CLASH_REACH;
      for (const cand of b.waves) {
        if (cand.targetOwnerId !== a.id || cand.inClash || cand.remainingTroops < 1.5 || cand._sectorIdx < 0) continue;
        const d2 = DMath.sq(cand.frontX - waveA.frontX) + DMath.sq(cand.frontY - waveA.frontY);
        if (d2 < bestD2) {
          bestD2 = d2;
          waveB = cand;
        }
      }
      if (!waveB) continue;
      const { sectors, aIsSideA } = getCachedSectors(state, sectorCache, a, b);
      const secA = sectors[waveA._sectorIdx];
      const secB = sectors[waveB._sectorIdx];
      waveA.clashDef = averageDefense(state, aIsSideA ? secA.points : secA.enemyPoints);
      waveB.clashDef = averageDefense(state, aIsSideA ? secB.enemyPoints : secB.points);
      waveA.isFlankClash = true;
      waveB.isFlankClash = true;
      exchangeLosses(waveA, waveB);
    }
  }
}

export function resolveFrontlineClashes(state) {
  let heatChanged = false;
  const sectorCache = new Map();
  consolidateCombatWaves(state, sectorCache);
  pruneFrontTracks(state);

  for (let i = 0; i < state.entities.length; i++) {
    const a = state.entities[i];
    if (!a.alive || a.waves.length === 0) continue;

    for (let wa = 0; wa < a.waves.length; wa++) {
      const waveA = a.waves[wa];
      if (waveA.targetOwnerId === 0 || waveA.remainingTroops < 1.5 || waveA._sectorIdx < 0) continue;

      const b = state.getEntity(waveA.targetOwnerId);
      if (!b || !b.alive || a.id >= b.id) continue;

      let waveB = null;
      for (let wb = 0; wb < b.waves.length; wb++) {
        const cand = b.waves[wb];
        if (cand.targetOwnerId === a.id && cand._sectorIdx === waveA._sectorIdx && cand.remainingTroops >= 1.5) {
          waveB = cand;
          break;
        }
      }
      if (!waveB) continue;

      const { sectors, aIsSideA } = getCachedSectors(state, sectorCache, a, b);
      const sector = sectors[waveA._sectorIdx];
      if (!sector) continue;

      paintClashSector(state, sector, aIsSideA, waveA, waveB);
      heatChanged = true;

      exchangeLosses(waveA, waveB);
    }
  }
  resolveFlankClashes(state, sectorCache);

  // Peint aussi la ligne jaune→rouge sur les offensives sans contre-vague dans leur secteur (combat entre factions uniquement)
  for (let i = 0; i < state.entities.length; i++) {
    const a = state.entities[i];
    if (!a.alive || a.waves.length === 0) continue;
    for (let wa = 0; wa < a.waves.length; wa++) {
      const wave = a.waves[wa];
      if (wave.targetOwnerId === 0 || (wave.inClash && !wave.isFlankClash) || wave.remainingTroops < 1.5 || wave._sectorIdx < 0) {
        continue;
      }
      const b = state.getEntity(wave.targetOwnerId);
      if (!b || !b.alive) continue;
      const { sectors, aIsSideA } = getCachedSectors(state, sectorCache, a, b);
      const sector = sectors[wave._sectorIdx];
      if (!sector) continue;

      const ptsAttacker = aIsSideA ? sector.points : sector.enemyPoints;
      const level = computeCombatHeatLevel(wave.remainingTroops, sector.count);
      paintThermalBorder(state, ptsAttacker, level, 5);
      heatChanged = true;
    }
  }

  return heatChanged;
}

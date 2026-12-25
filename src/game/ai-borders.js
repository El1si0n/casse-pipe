/**
 * Rôle : Utilitaires IA pour l'agitation, le scan frontalier, l'évaluation des menaces et le rappel de vagues.
 * Exports : updateNationRestlessness, scanBorders, haltPeacefulExpansion, collectActiveThreats, abortDistractingOffensives.
 * Dépendances : src/config/constants.js, src/config/terrain.js, ai-terrain.js, intel.js, orders.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { getTerrainMeta, isIceSheet, isPassableTerrain } from '../config/terrain.js';
import { findLandAcrossIce, scoreExpansionTile } from './ai-terrain.js';
import { knownForce, knownTroops } from './intel.js';
import { cancelEntityWave } from './orders.js';

// impatience : vitesse à laquelle une armée pleine s'agite (0 pendant le répit d'ouverture des niveaux qui en ont un)
export function updateNationRestlessness(ent, dt, impatience) {
  if (ent.type !== 'nation') return;
  const capRatio = ent.maxTroops > 0 ? ent.troops / ent.maxTroops : 0;
  const inCombat = ent.incomingFrom.size > 0 || ent.waves.some((w) => w.targetOwnerId !== 0);
  if (inCombat) {
    ent.restlessness = Math.max(0, ent.restlessness - dt * 2.5);
  } else if (capRatio >= 0.82) {
    ent.restlessness = Math.min(60, ent.restlessness + dt * ent.personality * impatience);
  } else {
    ent.restlessness = Math.max(0, ent.restlessness - dt * 0.5);
  }
}

export function scanBorders(state, ent) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;

  let unclaimedCount = 0;
  const neighbors = new Map();
  // Meilleure terre libre en bordure (échantillon déterministe d'une tuile sur cinq) : cap de l'expansion
  let expansionFocus = null;
  let expansionScore = -Infinity;
  // Banquise et lacs gelés : ni terre à prendre ni frontière, sauf si une terre libre se devine sur l'autre rive
  let iceCrossing = null;
  let iceBorder = 0;

  const minY = Math.max(0, ent.minY);
  const maxY = Math.min(height - 1, ent.maxY);
  const minX = Math.max(0, ent.minX);
  const maxX = Math.min(width - 1, ent.maxX);

  for (let y = minY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      const idx = row + x;
      if (owner[idx] !== ent.id) continue;

      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const nOwner = owner[nIdx];
        if (nOwner === ent.id) continue;

        const tid = terrain[nIdx];
        if (!isPassableTerrain(tid)) continue;

        const meta = getTerrainMeta(tid);
        if (nOwner === 0 && isIceSheet(tid)) {
          iceBorder++;
          if (ent.type === 'nation' && nIdx % 5 === 0) {
            const land = findLandAcrossIce(state, nx, ny, DX4[d], DY4[d]);
            if (land && (!iceCrossing || land.dist < iceCrossing.dist)) iceCrossing = land;
          }
        } else if (nOwner === 0) {
          unclaimedCount++;
          if (nIdx % 5 === 0) {
            const s = scoreExpansionTile(state, nx, ny, DX4[d], DY4[d]);
            if (s > expansionScore) {
              expansionScore = s;
              expansionFocus = { x: nx, y: ny };
            }
          }
        } else {
          let info = neighbors.get(nOwner);
          if (!info) {
            info = { count: 0, sumX: 0, sumY: 0, costSum: 0, ownDefSum: 0 };
            neighbors.set(nOwner, info);
          }
          info.count++;
          info.sumX += nx;
          info.sumY += ny;
          info.costSum += meta.defense;
          // Notre propre tuile face à ce voisin : un fleuve ou une crête de notre côté nous protège
          info.ownDefSum += getTerrainMeta(terrain[idx]).defense;
        }
      }
    }
  }

  if (unclaimedCount === 0 && iceCrossing) return { unclaimedCount: iceBorder, neighbors, expansionFocus: iceCrossing };
  return { unclaimedCount, neighbors, expansionFocus };
}

export function haltPeacefulExpansion(ent) {
  for (let w = ent.waves.length - 1; w >= 0; w--) {
    if (ent.waves[w].targetOwnerId === 0) {
      ent.troops = Math.min(ent.maxTroops, ent.troops + ent.waves[w].remainingTroops);
      ent.waves.splice(w, 1);
    }
  }
}

/** Offensives subies et déjà remarquées ; waveForce : force de chacune telle que la faction la juge. */
export function collectActiveThreats(state, ent, fallbackFraction = 0) {
  const threats = [];
  for (const [attId, alert] of ent.incomingFrom.entries()) {
    if (state._simTick - alert.firstTick < alert.reactDelayTicks) continue;
    const att = state.getEntity(attId);
    if (!att || !att.alive) continue;

    let waveForce = 0;
    for (let wi = 0; wi < att.waves.length; wi++) {
      const aw = att.waves[wi];
      if (aw.targetOwnerId === ent.id) waveForce += aw.remainingTroops;
    }
    if (waveForce <= 0) waveForce = att.troops * fallbackFraction;
    if (waveForce > 0) {
      threats.push({ attacker: att, alert, waveForce: knownForce(state, ent, att, waveForce) });
    }
  }
  threats.sort((a, b) => b.waveForce - a.waveForce);
  return threats;
}

export function abortDistractingOffensives(state, ent, threats, options = {}) {
  if (!threats || threats.length === 0) return false;
  const { perceivedThreat = 0, tunnelVisionChance = 0 } = options;

  const multiFront = threats.length >= 2;
  const capRatio = ent.maxTroops > 0 ? ent.troops / ent.maxTroops : 0;
  const heavyPressure = perceivedThreat >= ent.troops * 0.35 || capRatio < 0.42;
  if (!multiFront && !heavyPressure) return false;

  const effectiveTunnelVision = multiFront ? tunnelVisionChance * 0.35 : tunnelVisionChance;
  if (effectiveTunnelVision > 0 && state.rng() < effectiveTunnelVision) return false;

  const attackerIds = new Set();
  for (let i = 0; i < threats.length; i++) attackerIds.add(threats[i].attacker.id);

  let aborted = false;
  for (let w = ent.waves.length - 1; w >= 0; w--) {
    const wave = ent.waves[w];
    if (wave.targetOwnerId === 0 || attackerIds.has(wave.targetOwnerId)) continue;

    if (!multiFront && capRatio >= 0.34 && perceivedThreat < ent.troops * 0.55) {
      const target = state.getEntity(wave.targetOwnerId);
      if (target && target.alive && target.tileCount <= 60 && knownTroops(state, ent, target) < wave.remainingTroops * 0.6) {
        continue;
      }
    }

    if (cancelEntityWave(state, ent, w)) aborted = true;
  }
  return aborted;
}

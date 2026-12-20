/**
 * Rôle : Utilitaires IA pour le suivi d'agitation, le scan frontalier et l'arrêt d'expansion pacifique.
 * Exports : updateNationRestlessness, scanBorders, haltPeacefulExpansion.
 * Dépendances : src/config/constants.js, src/config/terrain.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { getTerrainMeta, isPassableTerrain } from '../config/terrain.js';

export function updateNationRestlessness(ent, dt) {
  if (ent.type !== 'nation') return;
  const capRatio = ent.maxTroops > 0 ? ent.troops / ent.maxTroops : 0;
  const inCombat = ent.incomingFrom.size > 0 || ent.waves.some((w) => w.targetOwnerId !== 0);
  if (inCombat) {
    ent.restlessness = Math.max(0, ent.restlessness - dt * 2.5);
  } else if (capRatio >= 0.82) {
    ent.restlessness = Math.min(60, ent.restlessness + dt * ent.personality);
  } else {
    ent.restlessness = Math.max(0, ent.restlessness - dt * 0.5);
  }
}

export function scanBorders(state, ent) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;

  let unclaimedCount = 0;
  const neighbors = new Map();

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
        if (nOwner === 0) {
          unclaimedCount++;
        } else {
          let info = neighbors.get(nOwner);
          if (!info) {
            info = { count: 0, sumX: 0, sumY: 0, costSum: 0 };
            neighbors.set(nOwner, info);
          }
          info.count++;
          info.sumX += nx;
          info.sumY += ny;
          info.costSum += meta.defense;
        }
      }
    }
  }

  return { unclaimedCount, neighbors };
}

export function haltPeacefulExpansion(ent) {
  for (let w = ent.waves.length - 1; w >= 0; w--) {
    if (ent.waves[w].targetOwnerId === 0) {
      ent.troops = Math.min(ent.maxTroops, ent.troops + ent.waves[w].remainingTroops);
      ent.waves.splice(w, 1);
    }
  }
}

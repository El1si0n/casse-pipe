/**
 * Rôle : Sélection autonome de cibles maritimes IA (colonisation d'îles et assauts amphibies symétriques).
 * Exports : tryAINavalExpansion.
 * Dépendances : constants.js, factions.js, terrain.js, diplomacy-store.js, ai-profiles.js, diplomacy-ai.js, ships.js.
 */

import { MAX_SHIPS_PER_ENTITY } from '../config/constants.js';
import { DIFFICULTY_PRESETS } from '../config/factions.js';
import { isPassableTerrain } from '../config/terrain.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import {
  computeRearThreatPenalty,
  ensureNationArchetype,
  estimateForce,
  pickHumanRatio,
} from './ai-profiles.js';
import { computeAlliedDeterrence } from './diplomacy-ai.js';
import { countActiveShips, launchNavalInvasion } from './ships.js';

export function tryAINavalExpansion(
  state,
  nation,
  preferColonizeOnly = false,
  toast = null,
  scanNeighbors = null
) {
  if (!state.naval || !nation || !nation.alive) return false;

  const activeShips = countActiveShips(state, nation.id);
  if (activeShips >= MAX_SHIPS_PER_ENTITY) return false;

  const capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
  if (activeShips > 0 && (capRatio < 0.45 + activeShips * 0.12 || nation.troops < 700 + activeShips * 450)) {
    return false;
  }

  const oceanComps = state.naval.getEntityOceanComponents(nation, state.ownerGrid);
  if (oceanComps.size === 0) return false;

  const profile = DIFFICULTY_PRESETS[state.difficulty] || DIFFICULTY_PRESETS.normal;
  const arch = ensureNationArchetype(state, nation, profile);
  const navalSkill = profile.navalSkill || 0.7;

  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;

  let bestCandidate = null;
  let bestScore = -Infinity;

  for (let tries = 0; tries < 96; tries++) {
    const tx = 8 + Math.floor(state.rng() * (width - 16));
    const ty = 8 + Math.floor(state.rng() * (height - 16));
    const idx = ty * width + tx;
    if (owner[idx] !== 0 || !isPassableTerrain(terrain[idx])) continue;
    const comp = landComponent ? landComponent[idx] : 0;
    if (comp === 0 || nation.compCounts.has(comp)) continue;

    const dist = Math.hypot(tx - nation.labelX, ty - nation.labelY);
    if (dist > Math.max(width, height) * 0.62) continue;
    const score = 210 - dist * 0.62;
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = {
        ownerId: 0,
        x: tx,
        y: ty,
        ratio: pickHumanRatio(state, 0.2, profile, arch, 0.15, 0.35),
      };
    }
  }

  if (!bestCandidate && !preferColonizeOnly && state.elapsedSeconds >= 45) {
    const isStagnant = nation.restlessness >= 8;
    for (let i = 0; i < state.entities.length; i++) {
      const target = state.entities[i];
      if (!target.alive || target.id === nation.id) continue;
      if (target.type !== 'bot' && state.elapsedSeconds < 55) continue;
      if (!canAttackEntity(state, nation.id, target.id).ok) continue;

      const dist = Math.hypot(target.labelX - nation.labelX, target.labelY - nation.labelY);
      if (dist > Math.max(width, height) * 0.6) continue;

      let sharesLandmass = false;
      for (const c of target.compCounts.keys()) {
        if (nation.compCounts.has(c)) {
          sharesLandmass = true;
          break;
        }
      }
      if (sharesLandmass && dist < 45) continue;

      const perceivedTroops = estimateForce(state, target.troops, profile.estimateError);
      const deter =
        target.type === 'bot'
          ? 0
          : computeAlliedDeterrence(state, nation, target, scanNeighbors || new Map());
      const troopRatio = nation.troops / Math.max(200, perceivedTroops + deter);
      const rearCaution =
        target.type === 'bot' ? 0 : computeRearThreatPenalty(state, nation, target.id, scanNeighbors);
      const baseNationMin = (isStagnant ? 1.25 : 1.58) + rearCaution * 0.65;
      const minRatio =
        target.type === 'bot' ? 1.24 : Math.max(1.12, baseNationMin - (navalSkill - 0.5) * 0.24);
      if (troopRatio < minRatio) continue;

      const islandBonus = sharesLandmass ? 0 : 32;
      const score = islandBonus + (target.type === 'bot' ? 92 : 76) + troopRatio * 34 - dist * 0.42;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = {
          ownerId: target.id,
          x: Math.round(target.labelX),
          y: Math.round(target.labelY),
          ratio: pickHumanRatio(state, target.type === 'bot' ? 0.2 : 0.25, profile, arch, 0.15, 0.45),
        };
      }
    }
  }

  if (!bestCandidate) return false;
  const res = launchNavalInvasion(
    state,
    nation,
    bestCandidate.ownerId,
    bestCandidate.x,
    bestCandidate.y,
    bestCandidate.ratio,
    toast
  );
  if (res.ok) nation.restlessness = 0;
  return res.ok;
}

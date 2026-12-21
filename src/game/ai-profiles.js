/**
 * Rôle : Archétypes de joueurs IA, fierté face aux trêves, estimation humaine, paliers à 5 % et prudence frontalière (allégée derrière une barrière naturelle).
 * Exports : AI_ARCHETYPES, ensureNationArchetype, pickMixedLevel, pickTruceTemper, snapAttackRatio, estimateForce, pickHumanRatio, computeDistractionScore, computeRearThreatPenalty.
 * Dépendances : src/config/constants.js, src/config/diplomacy.js, src/config/factions.js, src/state/diplomacy-store.js.
 */

import { ATTACK_RATIO_MAX, ATTACK_RATIO_MIN, ATTACK_RATIO_STEP } from '../config/constants.js';
import { TRUCE_TEMPERS } from '../config/diplomacy.js';
import { AI_LEVEL_MIX, AI_TEMPER_SHARE } from '../config/factions.js';
import { canAttackEntity } from '../state/diplomacy-store.js';

export const AI_ARCHETYPES = {
  cautious: {
    id: 'cautious',
    misreadMult: 0.7,
    expandMinCap: 0.44,
    launchMinCap: 0.54,
    aggressionMult: 0.78,
    commitBias: -0.05,
    navalMult: 0.75,
    diplomacyBias: 7,
  },
  balanced: {
    id: 'balanced',
    misreadMult: 1.0,
    expandMinCap: 0.38,
    launchMinCap: 0.44,
    aggressionMult: 1.0,
    commitBias: 0,
    navalMult: 1.0,
    diplomacyBias: 2,
  },
  impulsive: {
    id: 'impulsive',
    misreadMult: 1.7,
    expandMinCap: 0.32,
    launchMinCap: 0.36,
    aggressionMult: 1.24,
    commitBias: 0.1,
    navalMult: 0.9,
    diplomacyBias: -5,
  },
  expansionist: {
    id: 'expansionist',
    misreadMult: 1.15,
    expandMinCap: 0.34,
    launchMinCap: 0.44,
    aggressionMult: 1.05,
    commitBias: 0.05,
    navalMult: 1.45,
    diplomacyBias: 0,
  },
};

export function ensureNationArchetype(state, nation, profile) {
  if (nation.archetype && AI_ARCHETYPES[nation.archetype]) {
    return AI_ARCHETYPES[nation.archetype];
  }
  const dominant = state.rules.temper;
  if (dominant !== 'varied' && state.rng() < AI_TEMPER_SHARE) {
    nation.archetype = dominant;
    return AI_ARCHETYPES[dominant];
  }
  const weights = (profile && profile.archetypeWeights) || {
    cautious: 0.25,
    balanced: 0.35,
    impulsive: 0.22,
    expansionist: 0.18,
  };
  let total = 0;
  const keys = Object.keys(weights);
  for (let i = 0; i < keys.length; i++) total += weights[keys[i]];

  let roll = state.rng() * total;
  let picked = 'balanced';
  for (let i = 0; i < keys.length; i++) {
    roll -= weights[keys[i]];
    if (roll <= 0) {
      picked = keys[i];
      break;
    }
  }
  nation.archetype = AI_ARCHETYPES[picked] ? picked : 'balanced';
  return AI_ARCHETYPES[nation.archetype];
}

// Niveaux mélangés : niveau propre à une nation, tiré autour de celui de la partie (jamais montré au joueur)
export function pickMixedLevel(rng, difficulty) {
  const mix = AI_LEVEL_MIX[difficulty] || AI_LEVEL_MIX.normal;
  let roll = rng();
  for (const level of Object.keys(mix)) {
    roll -= mix[level];
    if (roll < 0) return level;
  }
  return difficulty;
}

// Fierté tirée une fois par nation, indépendamment de l'archétype : un prudent peut être trop fier pour traiter
export function pickTruceTemper(rng) {
  let roll = rng();
  for (const key of Object.keys(TRUCE_TEMPERS)) {
    roll -= TRUCE_TEMPERS[key].weight;
    if (roll < 0) return key;
  }
  return 'measured';
}

export function snapAttackRatio(ratio, min = ATTACK_RATIO_MIN, max = ATTACK_RATIO_MAX) {
  const clamped = Math.max(min, Math.min(max, ratio));
  const snapped = Math.round(clamped / ATTACK_RATIO_STEP) * ATTACK_RATIO_STEP;
  return Math.round(Math.max(min, Math.min(max, snapped)) * 100) / 100;
}

export function estimateForce(state, actualForce, estimateError = 0.15) {
  const spread = Math.max(0, estimateError);
  const factor = 1 + (state.rng() * 2 - 1) * spread;
  return Math.max(1, actualForce * factor);
}

export function pickHumanRatio(
  state,
  baseRatio,
  profile,
  archetype,
  min = 0.15,
  max = 0.55
) {
  let raw = baseRatio + (archetype ? archetype.commitBias : 0);
  const errChance = profile ? profile.overcommitChance || 0 : 0;
  if (errChance > 0) {
    const roll = state.rng();
    if (roll < errChance) {
      raw += state.rng() < 0.5 ? 0.1 : 0.15;
    } else if (roll < errChance * 1.55) {
      raw -= 0.05;
    }
  }
  return snapAttackRatio(raw, min, max);
}

export function computeDistractionScore(state, target, observerId) {
  for (let i = 0; i < target.waves.length; i++) {
    const w = target.waves[i];
    if (w.targetOwnerId === 0 || w.targetOwnerId === observerId) continue;
    const enemy = state.getEntity(w.targetOwnerId);
    if (!enemy || !enemy.alive) continue;
    if (enemy.type !== 'bot') return 0.25;
  }
  return 0;
}

export function computeRearThreatPenalty(state, nation, targetId, scanNeighbors) {
  if (!scanNeighbors || scanNeighbors.size === 0) return 0;
  let penalty = 0;
  for (const [neighborId, info] of scanNeighbors.entries()) {
    if (neighborId === targetId || info.count < 4) continue;
    const other = state.getEntity(neighborId);
    if (!other || !other.alive || other.type === 'bot') continue;
    if (!canAttackEntity(state, other.id, nation.id).ok) continue;
    const threatRatio = other.troops / Math.max(200, nation.troops);
    if (threatRatio >= 0.72) {
      // Un voisin tenu à distance par un fleuve ou une chaîne inquiète moins
      const ownDef = info.ownDefSum ? info.ownDefSum / info.count : 1;
      const barrier = ownDef > 2.2 ? 0.45 : ownDef > 1.5 ? 0.7 : 1;
      penalty += Math.min(0.24, (threatRatio - 0.65) * 0.28) * barrier;
    }
  }
  return Math.min(0.42, penalty);
}

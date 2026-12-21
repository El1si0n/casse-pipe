/**
 * Rôle : Contrôleur décisionnel IA symétrique pour les nations à comportement humain (lecture du terrain, orchestration des tribus).
 * Exports : AIController.
 * Dépendances : constants.js, diplomacy.js, factions.js, diplomacy-store.js, ai-borders.js, ai-bot.js, ai-naval.js, ai-profiles.js, ai-terrain.js, diplomacy-ai.js, orders.js, ships.js.
 */

import { MAX_SHIPS_PER_ENTITY } from '../config/constants.js';
import { HEGEMON_LAND_SHARE } from '../config/diplomacy.js';
import { DIFFICULTY_PRESETS } from '../config/factions.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import {
  abortDistractingOffensives,
  collectActiveThreats,
  haltPeacefulExpansion,
  scanBorders,
  updateNationRestlessness,
} from './ai-borders.js';
import { thinkBot } from './ai-bot.js';
import { tryAINavalExpansion } from './ai-naval.js';
import {
  computeDistractionScore,
  computeRearThreatPenalty,
  ensureNationArchetype,
  estimateForce,
  pickHumanRatio,
} from './ai-profiles.js';
import { isTerrainMisread, pickAttackSector, terrainFactorFor, terrainJudgment, terrainShield } from './ai-terrain.js';
import {
  computeAlliedDeterrence,
  getDiplomacyThresholdShift,
  runAIDiplomacy,
  tryAITruceRequest,
  tryAIAllyDefense,
} from './diplomacy-ai.js';
import { launchEntityAttack } from './orders.js';
import { countActiveShips } from './ships.js';

export class AIController {
  constructor(difficulty = 'normal') {
    this.setDifficulty(difficulty);
  }

  setDifficulty(difficulty) {
    this.profile = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
  }

  update(state, dt, toast) {
    const entities = state.entities;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent.alive || ent.isPlayer) continue;

      updateNationRestlessness(ent, dt);

      const underAttack = ent.incomingFrom.size > 0;
      ent.aiTimer -= underAttack ? dt * 1.1 : dt;
      if (ent.aiTimer > 0) continue;

      if (ent.type === 'bot') {
        const botBase = 2.6 + state.rng() * 1.8;
        ent.aiTimer = state.elapsedSeconds < 90 ? botBase * 0.9 : botBase;
        thinkBot(state, ent);
      } else {
        const [baseMin, baseMax] = this.profile.aiThinkInterval;
        ent.aiTimer = baseMin + state.rng() * (baseMax - baseMin);
        this.thinkNation(state, ent, toast);
      }
    }
  }

  thinkNation(state, nation, toast) {
    let capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
    const arch = ensureNationArchetype(state, nation, this.profile);
    const estErr = this.profile.estimateError || 0.16;
    // Lecture du terrain humaine : rarement fausse, jamais parfaite (difficulté × tempérament)
    const judgment = terrainJudgment(this.profile, arch);

    if (nation.incomingFrom.size > 0) {
      const threats = collectActiveThreats(state, nation);
      if (threats.length > 0) {
        const topAttacker = threats[0].attacker;
        const desperate = topAttacker.troops > nation.troops * 2.4 && nation.tileCount < 450;
        const tryEvacuate = desperate && state.rng() < 0.2;
        const hesitated = state.rng() < (this.profile.overcommitChance || 0) * 0.35;

        if (hesitated) return;
        // Sous le feu, l'IA peut demander la paix tout en continuant de se défendre
        tryAITruceRequest(state, nation);
        if (!tryEvacuate) {
          let totalThreat = 0;
          for (let i = 0; i < threats.length; i++) totalThreat += threats[i].waveForce;
          const perceivedTotal = estimateForce(state, totalThreat, estErr);
          const tunnelVisionChance =
            (this.profile.overcommitChance || 0) * (arch.id === 'impulsive' ? 0.85 : 0.45);

          haltPeacefulExpansion(nation);
          abortDistractingOffensives(state, nation, threats, {
            perceivedThreat: perceivedTotal,
            tunnelVisionChance,
          });
          capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;

          if (capRatio > 0.22 && nation.troops > 220) {
            const maxCommit = threats.length >= 2 ? 0.35 : 0.45;
            for (let i = 0; i < threats.length; i++) {
              const { attacker, alert, waveForce } = threats[i];
              const myCounter = nation.waves.find(
                (w) =>
                  w.targetOwnerId === attacker.id &&
                  Math.hypot(w.frontX - alert.x, w.frontY - alert.y) < 34
              );
              // Derrière un fleuve ou une crête, le terrain fait une partie du travail : riposte plus économe
              const shield = terrainShield(state, nation.id, alert.x, alert.y, judgment);
              const perceivedWave = estimateForce(state, waveForce, estErr) / shield;
              const needsCounter = !myCounter || myCounter.remainingTroops < perceivedWave * 0.78;
              if (!needsCounter) continue;

              const rawRatio = Math.max(
                0.15,
                Math.min(maxCommit - 0.05, (perceivedWave * 0.92) / Math.max(1, nation.troops))
              );
              const ratio = pickHumanRatio(state, rawRatio, this.profile, arch, 0.15, maxCommit);
              launchEntityAttack(state, nation, attacker.id, alert.x, alert.y, ratio, 0, toast);
              break;
            }
          }
          return;
        }
      }
    }

    const scan = scanBorders(state, nation);
    runAIDiplomacy(state, nation, scan, toast);
    if (tryAIAllyDefense(state, nation, scan, toast)) return;

    const canSendShip = countActiveShips(state, nation.id) < MAX_SHIPS_PER_ENTITY;
    const navalRate = (this.profile.navalSkill || 0.7) * arch.navalMult;

    if (scan.unclaimedCount > 5) {
      const existingExpand = nation.waves.find((w) => w.targetOwnerId === 0);
      if (!existingExpand && capRatio >= arch.expandMinCap) {
        if (
          state.elapsedSeconds >= 28 &&
          capRatio >= 0.5 &&
          nation.troops >= 750 &&
          canSendShip &&
          state.rng() < 0.24 * navalRate
        ) {
          if (tryAINavalExpansion(state, nation, true, toast, scan.neighbors)) return;
        }
        const ratio = pickHumanRatio(state, capRatio > 0.68 ? 0.3 : 0.25, this.profile, arch, 0.15, 0.45);
        // Cap sur les plaines et vallées fertiles plutôt que sur le désert ou la montagne
        const focus = isTerrainMisread(state, judgment) ? null : scan.expansionFocus;
        launchEntityAttack(state, nation, 0, focus ? focus.x : -1, focus ? focus.y : -1, ratio);
        return;
      }
    }

    if (nation.incomingFrom.size === 0 && capRatio >= 0.52) {
      for (let w = 0; w < nation.waves.length; w++) {
        const wave = nation.waves[w];
        if (wave.targetOwnerId === 0) continue;
        const target = state.getEntity(wave.targetOwnerId);
        if (!target || !target.alive) continue;
        const perceivedEnemy = estimateForce(state, target.troops, estErr);
        if (perceivedEnemy < nation.troops * 0.65) {
          const ratio = pickHumanRatio(state, 0.25, this.profile, arch, 0.15, 0.4);
          launchEntityAttack(state, nation, target.id, target.labelX, target.labelY, ratio, 0, toast);
          return;
        }
      }
    }

    const activeOffensiveFronts = nation.waves.filter((w) => w.targetOwnerId !== 0).length;
    if (activeOffensiveFronts >= 1) return;

    const baseMinCap = Math.max(this.profile.sweetSpotMin, arch.launchMinCap);
    const minLaunchRatio = Math.max(0.34, Math.min(0.72, baseMinCap / nation.personality));
    if (capRatio < minLaunchRatio || nation.troops < 480) return;

    let bestTargetId = 0;
    let bestInfo = null;
    let bestSector = null;
    let bestScore = -Infinity;
    // Voisin qu'on battrait en plaine mais que montagnes et fleuves protègent : candidat à un débarquement
    let terrainBlockedId = 0;
    const isStagnant = scan.unclaimedCount <= 10 && nation.restlessness >= 10;
    const restlessnessDiscount = isStagnant ? Math.min(0.85, (nation.restlessness - 8) * 0.05) : 0;
    const nationWarPenalty = scan.unclaimedCount > 28 ? 0.45 : scan.unclaimedCount > 12 ? 0.2 : 0;
    const totalLand = Math.max(1, state.map.totalPassableLand);

    for (const [neighborId, info] of scan.neighbors.entries()) {
      if (info.count < 4) continue;
      const target = state.getEntity(neighborId);
      if (!target || !target.alive) continue;
      if (!canAttackEntity(state, nation.id, target.id).ok) continue;

      const perceivedTroops = estimateForce(state, target.troops, estErr);
      const deter = target.type === 'bot' ? 0 : computeAlliedDeterrence(state, nation, target, scan.neighbors);
      const troopRatio = nation.troops / Math.max(180, perceivedTroops + deter);
      const targetCapRatio = target.maxTroops > 0 ? target.troops / target.maxTroops : 1;
      const distraction = computeDistractionScore(state, target, nation.id);
      const vulnerableBonus = (targetCapRatio < 0.34 ? 0.25 : 0) + distraction;

      // Lecture du terrain seulement pour un voisin à portée : on attaque par le secteur le plus praticable
      if (troopRatio < (target.type === 'bot' ? 1.32 : 0.95)) continue;
      const sector = pickAttackSector(state, nation, target, judgment);
      const avgDef = sector ? sector.avgDef : info.costSum / info.count;
      const terrainFactor = terrainFactorFor(avgDef, isStagnant);
      const richBonus = sector ? (sector.richness - 0.8) * 0.35 : 0;

      if (target.type === 'bot') {
        const score = 2.6 + troopRatio * 1.15 * terrainFactor + Math.min(1.0, info.count * 0.02) + richBonus;
        if (score > bestScore) { bestScore = score; bestTargetId = neighborId; bestInfo = info; bestSector = sector; }
      } else {
        const targetIsHegemon = target.tileCount / totalLand >= HEGEMON_LAND_SHARE;
        const aggressionBias = this.profile.aggression * arch.aggressionMult * nation.personality;
        const rearCaution = computeRearThreatPenalty(state, nation, target.id, scan.neighbors);
        const baseThreshold =
          (targetIsHegemon ? 1.48 : 1.72) - aggressionBias * 0.4 + nationWarPenalty + rearCaution;
        const dipShift = getDiplomacyThresholdShift(state, nation, target);
        const effectiveThreshold = Math.max(0.95, baseThreshold + dipShift - restlessnessDiscount);
        const effectiveStrength = troopRatio * terrainFactor + vulnerableBonus * 0.34;
        if (effectiveStrength >= effectiveThreshold) {
          const balanceBias = targetIsHegemon ? 0.18 : 0;
          const score = effectiveStrength + balanceBias + Math.min(1.0, info.count * 0.014) + richBonus;
          if (score > bestScore) { bestScore = score; bestTargetId = neighborId; bestInfo = info; bestSector = sector; }
        } else if (troopRatio * 1.05 + vulnerableBonus * 0.34 >= effectiveThreshold) {
          terrainBlockedId = neighborId;
        }
      }
    }

    const wantsSeaStrike =
      state.elapsedSeconds >= 45 &&
      capRatio >= 0.48 &&
      nation.troops >= 750 &&
      canSendShip &&
      (scan.unclaimedCount <= 12 || state.rng() < 0.18 * navalRate);

    // Route terrestre fermée par la nature : la mer devient l'option privilégiée pour prendre à revers
    if (!bestTargetId && terrainBlockedId && canSendShip && capRatio >= 0.48 && state.rng() < 0.55 * navalRate) {
      if (tryAINavalExpansion(state, nation, false, toast, scan.neighbors, terrainBlockedId)) return;
    }

    if (wantsSeaStrike && (!bestTargetId || state.rng() < 0.14 * navalRate)) {
      if (tryAINavalExpansion(state, nation, false, toast, scan.neighbors)) return;
    }

    if (bestTargetId && bestInfo) {
      const target = state.getEntity(bestTargetId);
      const midX = bestSector ? bestSector.x : bestInfo.sumX / bestInfo.count;
      const midY = bestSector ? bestSector.y : bestInfo.sumY / bestInfo.count;
      const baseCommit =
        target && target.type === 'bot'
          ? Math.max(0.2, Math.min(0.3, (target.troops / Math.max(1, nation.troops)) * 0.55))
          : isStagnant
            ? 0.3
            : 0.25;
      const commitRatio = pickHumanRatio(state, baseCommit, this.profile, arch, 0.15, 0.5);
      nation.restlessness = 0;
      launchEntityAttack(state, nation, bestTargetId, midX, midY, commitRatio, 0, toast);
      return;
    }

    if (capRatio >= 0.48 && nation.troops >= 700 && canSendShip && state.rng() < 0.3 * navalRate) {
      tryAINavalExpansion(state, nation, false, toast, scan.neighbors);
    }
  }
}

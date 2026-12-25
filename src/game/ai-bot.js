/**
 * Rôle : Contrôleur décisionnel des tribus neutres (défense appuyée sur le terrain, expansion par poussées vers les bonnes terres selon leur caractère, raids selon leur vigueur).
 * Exports : thinkBot.
 * Dépendances : src/config/factions.js, ai-borders.js, ai-defense.js, ai-encirclement.js, ai-offense.js, ai-profiles.js, ai-terrain.js, intel.js, orders.js, det-math.js.
 */

import { TRIBE_RAID_GRACE, TRIBE_TEMPERS, TRIBE_VIGOR, TRIBE_WITS } from '../config/factions.js';
import * as DMath from '../core/det-math.js';
import {
  abortDistractingOffensives,
  collectActiveThreats,
  haltPeacefulExpansion,
  scanBorders,
} from './ai-borders.js';
import { chooseRipostePoint, isMinorThreat } from './ai-defense.js';
import { rescuePockets } from './ai-encirclement.js';
import { holdsBack, reviewOffensives } from './ai-offense.js';
import { AI_ARCHETYPES, snapAttackRatio } from './ai-profiles.js';
import { isTerrainMisread, terrainJudgment, terrainShield } from './ai-terrain.js';
import { knownTroops } from './intel.js';
import { launchEntityAttack } from './orders.js';

// Remplissage de l'armée sous lequel une tribu ne tente rien
const MIN_CAP = 0.28;

// Part de son plafond de troupes qu'une tribu veut réunir avant de repartir vers des terres libres : elle monte avec sa taille
function gatheringNeeded(bot, vigor, temper) {
  if (vigor.expansion === 0) return Infinity;
  const breaths = bot.tileCount / (bot.breath * temper.reach * vigor.expansion);
  return Math.min(temper.ceiling, MIN_CAP + temper.strain * breaths);
}

export function thinkBot(state, bot) {
  const vigor = TRIBE_VIGOR[state.rules.tribeVigor];
  const temper = TRIBE_TEMPERS[bot.tribeTemper];
  const judgment = terrainJudgment(null);
  let capRatio = bot.maxTroops > 0 ? bot.troops / bot.maxTroops : 0;

  if (rescuePockets(state, bot, TRIBE_WITS)) return;
  reviewOffensives(state, bot, TRIBE_WITS, AI_ARCHETYPES.balanced);
  if (bot.incomingFrom.size > 0) {
    const threats = collectActiveThreats(state, bot, 0.2);
    if (threats.length > 0 && !isMinorThreat(state, bot, threats, TRIBE_WITS)) {
      let totalThreat = 0;
      for (let i = 0; i < threats.length; i++) totalThreat += threats[i].waveForce;

      haltPeacefulExpansion(bot);
      abortDistractingOffensives(state, bot, threats, {
        perceivedThreat: totalThreat,
        tunnelVisionChance: 0.12,
      });
      capRatio = bot.maxTroops > 0 ? bot.troops / bot.maxTroops : 0;

      if (capRatio > 0.18 && bot.troops > 130) {
        const maxCommit = threats.length >= 2 ? 0.3 : 0.35;
        for (let i = 0; i < threats.length; i++) {
          const { attacker, waveForce } = threats[i];
          const alert = chooseRipostePoint(state, bot, threats[i], TRIBE_WITS);
          const myCounter = bot.waves.find(
            (w) =>
              w.targetOwnerId === attacker.id &&
              DMath.hypot(w.frontX - alert.x, w.frontY - alert.y) < 34
          );
          const perceived = waveForce / terrainShield(state, bot.id, alert.x, alert.y, judgment);
          const needsCounter = !myCounter || myCounter.remainingTroops < perceived * 0.72;
          if (!needsCounter) continue;
          if (holdsBack(state, bot, attacker.id) && bot.troops * maxCommit < perceived * 0.75) continue;

          const raw = Math.max(0.2, Math.min(maxCommit, (perceived * 0.85) / Math.max(1, bot.troops)));
          const ratio = snapAttackRatio(raw, 0.2, maxCommit);
          launchEntityAttack(state, bot, attacker.id, alert.x, alert.y, ratio);
          break;
        }
      }
      return;
    }
  }

  if (bot.waves.length >= 1 || capRatio < MIN_CAP || bot.troops < 95) return;

  const scan = scanBorders(state, bot);
  if (scan.unclaimedCount > 0 && capRatio >= gatheringNeeded(bot, vigor, temper)) {
    const ratio = snapAttackRatio((capRatio > 0.56 ? 0.3 : 0.25) + temper.commit, 0.15, 0.35);
    const focus = isTerrainMisread(state, judgment) ? null : scan.expansionFocus;
    launchEntityAttack(state, bot, 0, focus ? focus.x : -1, focus ? focus.y : -1, ratio);
    return;
  }

  if (vigor.raidRatio > 0 && capRatio >= 0.62 && bot.troops >= 900) {
    const raidsNations = vigor.raidsNations && state.elapsedSeconds >= TRIBE_RAID_GRACE;
    let bestBotId = 0;
    let bestBotInfo = null;
    let bestRatio = vigor.raidRatio * temper.raidEdge;
    for (const [neighborId, info] of scan.neighbors.entries()) {
      if (info.count < 4) continue;
      const target = state.getEntity(neighborId);
      if (!target || !target.alive || (target.type !== 'bot' && !raidsNations)) continue;
      const tr = bot.troops / Math.max(180, knownTroops(state, bot, target));
      if (tr > bestRatio) {
        bestRatio = tr;
        bestBotId = neighborId;
        bestBotInfo = info;
      }
    }
    if (bestBotId && bestBotInfo) {
      launchEntityAttack(
        state,
        bot,
        bestBotId,
        bestBotInfo.sumX / bestBotInfo.count,
        bestBotInfo.sumY / bestBotInfo.count,
        0.3
      );
    }
  }
}

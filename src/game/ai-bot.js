/**
 * Rôle : Contrôleur décisionnel des tribus neutres (défense, expansion locale et escarmouches entre tribus).
 * Exports : thinkBot.
 * Dépendances : ai-borders.js, ai-profiles.js, orders.js.
 */

import { haltPeacefulExpansion, scanBorders } from './ai-borders.js';
import { estimateForce, snapAttackRatio } from './ai-profiles.js';
import { launchEntityAttack } from './orders.js';

export function thinkBot(state, bot) {
  const capRatio = bot.maxTroops > 0 ? bot.troops / bot.maxTroops : 0;

  if (bot.incomingFrom.size > 0) {
    let topAttacker = null;
    let topAlert = null;
    let topWave = 0;
    for (const [attId, alert] of bot.incomingFrom.entries()) {
      if (state._simTick - alert.firstTick < alert.reactDelayTicks) continue;
      const att = state.getEntity(attId);
      if (!att || !att.alive) continue;
      const w = att.waves.find((aw) => aw.targetOwnerId === bot.id);
      const force = w ? w.remainingTroops : att.troops * 0.2;
      if (force > topWave) {
        topWave = force;
        topAttacker = att;
        topAlert = alert;
      }
    }

    if (topAttacker && topAlert) {
      haltPeacefulExpansion(bot);
      const myCounter = bot.waves.find(
        (w) =>
          w.targetOwnerId === topAttacker.id &&
          Math.hypot(w.frontX - topAlert.x, w.frontY - topAlert.y) < 34
      );
      const perceived = estimateForce(state, topWave, 0.18);
      const needsCounter = !myCounter || myCounter.remainingTroops < perceived * 0.72;
      if (needsCounter && capRatio > 0.18 && bot.troops > 130) {
        const raw = Math.max(0.2, Math.min(0.35, (perceived * 0.85) / Math.max(1, bot.troops)));
        const ratio = snapAttackRatio(raw, 0.2, 0.35);
        launchEntityAttack(state, bot, topAttacker.id, topAlert.x, topAlert.y, ratio);
      }
      return;
    }
  }

  if (bot.waves.length >= 1 || capRatio < 0.28 || bot.troops < 95) return;

  const scan = scanBorders(state, bot);
  if (scan.unclaimedCount > 0 && bot.tileCount < bot.botMaxTiles) {
    const ratio = snapAttackRatio(capRatio > 0.56 ? 0.3 : 0.25, 0.15, 0.35);
    launchEntityAttack(state, bot, 0, -1, -1, ratio);
    return;
  }

  if (capRatio >= 0.62 && bot.troops >= 900) {
    let bestBotId = 0;
    let bestBotInfo = null;
    let bestRatio = 1.45;
    for (const [neighborId, info] of scan.neighbors.entries()) {
      if (info.count < 4) continue;
      const target = state.getEntity(neighborId);
      if (!target || !target.alive || target.type !== 'bot') continue;
      const tr = bot.troops / Math.max(180, target.troops);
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

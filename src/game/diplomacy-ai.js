/**
 * Rôle : Décisions diplomatiques de l'IA (dissuasion alliée, défense mutuelle, renforts, alliances et trêves par émissaire, trahisons).
 * Exports : computeAlliedDeterrence, getDiplomacyThresholdShift, tryAIAllyDefense, tryAITruceRequest, runAIDiplomacy.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, contacts.js, diplomacy.js, truces.js, emissaries.js, diplomacy-aid.js, intel.js, orders.js, ships.js, det-math.js, core/french.js.
 */

import {
  BETRAYAL_WEIGHT,
  PROPOSAL_MIN_CHANCE,
  TRUCE_AI_MIN_WISH,
  TRUCE_COOLDOWN,
  TRUCE_TEMPERS,
} from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { TheName, theName } from '../core/french.js';
import {
  areAllied,
  canAttackEntity,
  dirKey,
  getAllyCount,
  getAllyIds,
  getRelation,
  hasPendingEmissary,
  isDiplomaticNation,
  isTraitor,
} from '../state/diplomacy-store.js';
import { hasMet } from './contacts.js';
import { countActiveContingents, inspectReinforceTarget, sendContingent } from './diplomacy-aid.js';
import {
  betrayAlliance,
  countAliveNations,
  evaluateAllianceAcceptance,
  isActivelyAtWar,
} from './diplomacy.js';
import { sendEmissary } from './emissaries.js';
import { knownTroops } from './intel.js';
import { evaluateTruceAcceptance, isTruceContext } from './truces.js';
import { launchEntityAttack } from './orders.js';
import { canLaunchShip, launchNavalInvasion } from './ships.js';

export function computeAlliedDeterrence(state, attacker, target, scanNeighbors) {
  // Entre camps, la guerre est déjà générale : attaquer l'un n'attire pas l'autre
  if (attacker.camp > 0 && target.camp > 0) return 0;
  const dip = state.diplomacy;
  const allyIds = getAllyIds(dip, target.id);
  if (allyIds.length === 0) return 0;

  let extraTroops = 0;
  for (let i = 0; i < allyIds.length; i++) {
    const allyId = allyIds[i];
    if (allyId === attacker.id) continue;
    const ally = state.getEntity(allyId);
    if (!isDiplomaticNation(ally) || !hasMet(state, attacker, ally)) continue;
    if (scanNeighbors.has(allyId)) {
      extraTroops += knownTroops(state, attacker, ally) * 0.36;
    } else if (DMath.hypot(ally.labelX - attacker.labelX, ally.labelY - attacker.labelY) < 120) {
      extraTroops += knownTroops(state, attacker, ally) * 0.14;
    }
  }
  return extraTroops;
}

export function getDiplomacyThresholdShift(state, nation, target) {
  const dip = state.diplomacy;
  const rel = getRelation(dip, nation.id, target.id);
  let shift = 0;
  if (rel > 0) shift += Math.min(0.42, rel * 0.006);
  else if (rel < 0) shift -= Math.min(0.32, Math.abs(rel) * 0.005);

  if (isTraitor(dip, target.id, state.elapsedSeconds)) {
    shift -= 0.24;
  }
  return shift;
}

export function tryAIAllyDefense(state, nation, scan, toast) {
  const dip = state.diplomacy;
  const calls = dip.defenseCalls.get(nation.id);
  if (!calls || calls.size === 0) return false;

  const capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
  if (capRatio < 0.32 || nation.troops < 320 || nation.incomingFrom.size > 0) return false;
  if (nation.waves.some((w) => w.targetOwnerId !== 0)) return false;

  const now = state.elapsedSeconds;
  let bestAgg = null;
  let bestDef = null;
  let bestBorder = null;
  let bestScore = -Infinity;

  for (const [aggId, info] of calls.entries()) {
    if (info.expiresAt <= now || info.answered) continue;
    const agg = state.getEntity(aggId);
    const def = state.getEntity(info.defenderId);
    if (!isDiplomaticNation(agg) || !isDiplomaticNation(def)) continue;
    if (!areAllied(dip, nation.id, def.id)) continue;
    if (!canAttackEntity(state, nation.id, agg.id).ok) continue;

    const relAlly = getRelation(dip, nation.id, def.id);
    const relAgg = getRelation(dip, nation.id, agg.id);
    const border = scan.neighbors.get(agg.id) || null;
    const strengthRatio = nation.troops / Math.max(200, knownTroops(state, nation, agg));

    if (border && border.count >= 4) {
      if (strengthRatio < 0.55) continue;
      const score = 40 + relAlly * 0.6 - relAgg * 0.4 + strengthRatio * 20;
      if (score > bestScore) {
        bestScore = score;
        bestAgg = agg;
        bestDef = def;
        bestBorder = border;
      }
    } else if (
      strengthRatio >= 0.9 &&
      canLaunchShip(state, nation.id) &&
      state.elapsedSeconds >= 45
    ) {
      const dist = DMath.hypot(agg.labelX - nation.labelX, agg.labelY - nation.labelY);
      if (dist < 150) {
        const score = 15 + relAlly * 0.5 - relAgg * 0.3 + strengthRatio * 14 - dist * 0.12;
        if (score > bestScore) {
          bestScore = score;
          bestAgg = agg;
          bestDef = def;
          bestBorder = null;
        }
      }
    }
  }

  if (!bestAgg || bestScore < 28) return false;
  calls.get(bestAgg.id).answered = true;

  if (bestBorder) {
    const midX = bestBorder.sumX / bestBorder.count;
    const midY = bestBorder.sumY / bestBorder.count;
    const res = launchEntityAttack(state, nation, bestAgg.id, midX, midY, 0.25, 0, toast);
    if (res.ok && toast && (bestDef.isPlayer || bestAgg.isPlayer)) {
      toast(
        bestDef.isPlayer
          ? `${TheName(nation)} contre-attaque ${theName(bestAgg)} pour vous défendre`
          : `${TheName(nation)} défend son allié ${theName(bestDef)}`,
        { icon: 'shield', tone: bestDef.isPlayer ? 'success' : 'warning', important: !bestDef.isPlayer }
      );
    }
    return res.ok;
  }

  const res = launchNavalInvasion(
    state,
    nation,
    bestAgg.id,
    Math.round(bestAgg.labelX),
    Math.round(bestAgg.labelY),
    0.25,
    toast
  );
  if (res.ok && toast && (bestDef.isPlayer || bestAgg.isPlayer)) {
    toast(
      bestDef.isPlayer
        ? `${TheName(nation)} envoie un navire contre ${theName(bestAgg)}`
        : `${TheName(nation)} défend par mer son allié ${theName(bestDef)}`,
      { icon: 'ship', tone: bestDef.isPlayer ? 'success' : 'warning', important: !bestDef.isPlayer }
    );
  }
  return res.ok;
}

function tryAIReinforceAlly(state, nation, toast = null) {
  const dip = state.diplomacy;
  const allyIds = getAllyIds(dip, nation.id);
  if (allyIds.length === 0) return false;

  const capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
  if (capRatio < 0.48 || nation.troops < 650 || nation.incomingFrom.size > 0) return false;
  if (countActiveContingents(dip, nation.id) >= 1) return false;

  let bestAlly = null;
  let bestUrgency = 0;

  for (let i = 0; i < allyIds.length; i++) {
    const ally = state.getEntity(allyIds[i]);
    if (!isDiplomaticNation(ally)) continue;
    const allyCap = ally.maxTroops > 0 ? ally.troops / ally.maxTroops : 1;
    const underAttack = ally.incomingFrom.size > 0;
    const rel = getRelation(dip, nation.id, ally.id);

    if (!underAttack && (allyCap > 0.36 || rel < 14)) continue;
    if (underAttack && allyCap > 0.65) continue;

    const urgency = (underAttack ? 1.4 : 0.7) * (1 - allyCap) + Math.max(0, rel) * 0.006;
    if (urgency > bestUrgency && inspectReinforceTarget(state, nation, ally, 0.2).ok) {
      bestUrgency = urgency;
      bestAlly = ally;
    }
  }

  if (!bestAlly || bestUrgency < 0.42 || state.rng() > 0.45) return false;
  return sendContingent(state, nation, bestAlly, bestAlly.incomingFrom.size > 0 ? 0.2 : 0.15, toast).ok;
}

/**
 * Demande de trêve IA : une nation qui recule, s'épuise ou se bat sur plusieurs fronts envoie un émissaire
 * à l'ennemi avec qui la paix lui serait la plus utile. Son envie se lit comme sa propre réponse à une demande adverse,
 * et sa fierté espace ses démarches.
 */
export function tryAITruceRequest(state, nation) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const temper = TRUCE_TEMPERS[nation.truceTemper];
  if (now < 30 || state.rng() > 0.2 * (temper ? temper.askMult : 1)) return false;

  let best = null;
  let bestWish = TRUCE_AI_MIN_WISH;
  for (let i = 0; i < state.entities.length; i++) {
    const enemy = state.entities[i];
    if (enemy === nation || !isTruceContext(state, nation, enemy)) continue;
    if (hasPendingEmissary(dip, nation.id, enemy.id, 'truce')) continue;
    if ((dip.truceCooldowns.get(dirKey(nation.id, enemy.id)) || 0) > now) continue;
    const wish = evaluateTruceAcceptance(state, enemy, nation).wish;
    if (wish <= bestWish) continue;
    // Inutile d'envoyer un émissaire à une IA qui refusera presque sûrement ; un humain, lui, est toujours sollicité
    if (!enemy.isHuman && evaluateTruceAcceptance(state, nation, enemy).chance < 0.2) continue;
    bestWish = wish;
    best = enemy;
  }
  if (!best) return false;
  dip.truceCooldowns.set(dirKey(nation.id, best.id), now + TRUCE_COOLDOWN);
  sendEmissary(state, nation, best, 'truce');
  return true;
}

export function runAIDiplomacy(state, nation, scan, toast) {
  const now = state.elapsedSeconds;
  if (now < 30) return;
  // Une trêve reste possible en duel final, contrairement aux alliances
  if (tryAITruceRequest(state, nation)) return;
  if (nation.camp > 0) {
    // Membre d'un camp : ses alliés sont donnés, il ne reste qu'à les secourir
    tryAIReinforceAlly(state, nation, toast);
    return;
  }
  if (state.rules.alliesMax === 0 || countAliveNations(state) <= 2) return;
  const dip = state.diplomacy;

  if (tryAIReinforceAlly(state, nation, toast)) return;

  // 1. Trahison opportuniste rare (si encerclé par des alliés, très agité ou largement dominant)
  const myAllies = getAllyIds(dip, nation.id);
  if (myAllies.length > 0 && !isTraitor(dip, nation.id, now) && state.rng() < BETRAYAL_WEIGHT[state.rules.betrayal].aiChance) {
    let hasNonAllyNationNeighbor = false;
    for (const [nid, info] of scan.neighbors.entries()) {
      if (info.count < 4) continue;
      const nb = state.getEntity(nid);
      if (isDiplomaticNation(nb) && !areAllied(dip, nation.id, nid)) {
        hasNonAllyNationNeighbor = true;
        break;
      }
    }
    const boxedIn = !hasNonAllyNationNeighbor && scan.unclaimedCount <= 10 && nation.restlessness >= 14;
    for (let i = 0; i < myAllies.length; i++) {
      const ally = state.getEntity(myAllies[i]);
      if (!isDiplomaticNation(ally)) continue;
      const rel = getRelation(dip, nation.id, ally.id);
      const hugeLead = nation.troops > ally.troops * 2.5 && nation.tileCount > ally.tileCount * 1.9;
      if ((boxedIn && scan.neighbors.has(ally.id)) || (rel < -18 && hugeLead)) {
        betrayAlliance(state, nation, ally, toast);
        return;
      }
    }
  }

  // 2. Propositions d'alliance (IA vers humain et entre IA)
  if (getAllyCount(dip, nation.id) >= state.rules.alliesMax || isTraitor(dip, nation.id, now)) return;
  if (state.rng() > 0.24) return;

  let bestCandidate = null;
  let bestScore = 14;
  for (let i = 0; i < state.entities.length; i++) {
    const other = state.entities[i];
    if (!isDiplomaticNation(other) || other.id === nation.id || other.camp > 0) continue;
    if (!hasMet(state, nation, other) || areAllied(dip, nation.id, other.id) || isActivelyAtWar(nation, other)) continue;
    if (hasPendingEmissary(dip, nation.id, other.id, 'alliance')) continue;
    if (getAllyCount(dip, other.id) >= state.rules.alliesMax || isTraitor(dip, other.id, now)) continue;
    if ((dip.cooldowns.get(dirKey(nation.id, other.id)) || 0) > now) continue;

    const dist = DMath.hypot(other.labelX - nation.labelX, other.labelY - nation.labelY);
    if (!scan.neighbors.has(other.id) && dist > 165) continue;

    const evalThem = evaluateAllianceAcceptance(state, nation, other, false);
    if (!other.isHuman && evalThem.chance < PROPOSAL_MIN_CHANCE) continue;
    const evalMe = evaluateAllianceAcceptance(state, other, nation, false);
    if (!evalMe.accept) continue;

    const combined = evalMe.score;
    if (combined > bestScore) {
      bestScore = combined;
      bestCandidate = other;
    }
  }

  if (!bestCandidate) return;
  // La proposition voyage : l'offre n'arrive (carte du joueur ou verdict IA) qu'avec l'émissaire.
  sendEmissary(state, nation, bestCandidate);
}

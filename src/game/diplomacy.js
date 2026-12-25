/**
 * Rôle : Évaluation, signature, proposition, trahison et gestion des offres d'alliances.
 * Exports : countAliveNations, isActivelyAtWar, cancelResidualHostilities, evaluateAllianceAcceptance, signAlliance, drawAcceptance, resolveAllianceProposal, isBreakable, betrayAlliance, pushHumanOffer, respondToDiplomacyOffer.
 * Dépendances : src/config/diplomacy.js, src/state/diplomacy-store.js, src/game/ai-profiles.js, src/game/intel.js, src/game/match-report.js, src/game/naval-arrival.js, core/format.js, french.js.
 */

import {
  BETRAYAL_TRUCE, BETRAYAL_WEIGHT, HEGEMON_LAND_SHARE, PROPOSAL_COOLDOWN, PROPOSAL_LIFETIME,
  REL_ALLIANCE_SIGNED, REL_BETRAY_GLOBAL, REL_BETRAY_VICTIM, REL_REFUSE_PENALTY,
  RESTLESS_ALLIANCE_FROM, RESTLESS_ALLIANCE_WEIGHT,
} from '../config/diplomacy.js';
import { GAP } from '../core/format.js';
import { ofName, TheName, theName } from '../core/french.js';
import {
  adjustRelation, areAllied, dirKey, getAllyCount, getRelation,
  getTruce, isDiplomaticNation, isTraitor, pairKey, recordPlayerBetrayalMark,
} from '../state/diplomacy-store.js';
import { AI_ARCHETYPES } from './ai-profiles.js';
import { knownTroops } from './intel.js';
import { recordBetrayal } from './match-report.js';
import { startShipReturn } from './naval-arrival.js';

export function countAliveNations(state) {
  let count = 0;
  for (let i = 0; i < state.entities.length; i++) {
    if (isDiplomaticNation(state.entities[i])) count++;
  }
  return count;
}

export function isActivelyAtWar(a, b) {
  return (
    a.waves.some((w) => w.targetOwnerId === b.id) ||
    b.waves.some((w) => w.targetOwnerId === a.id) ||
    a.incomingFrom.has(b.id) ||
    b.incomingFrom.has(a.id)
  );
}

export function cancelResidualHostilities(state, entA, entB, toast = null) {
  const refundWaves = (ent, targetId) => {
    for (let i = ent.waves.length - 1; i >= 0; i--) {
      if (ent.waves[i].targetOwnerId === targetId) {
        state.pockets.giveBack(ent, ent.waves[i].pocket, ent.waves[i].remainingTroops);
        ent.waves.splice(i, 1);
      }
    }
    ent.incomingFrom.delete(targetId);
  };
  refundWaves(entA, entB.id);
  refundWaves(entB, entA.id);
  // Les navires en route l'un vers l'autre font demi-tour (retour visible au port le plus proche).
  for (let i = state.ships.length - 1; i >= 0; i--) {
    const s = state.ships[i];
    if (s.returning) continue;
    if (
      (s.ownerId === entA.id && s.targetOwnerId === entB.id) ||
      (s.ownerId === entB.id && s.targetOwnerId === entA.id)
    ) {
      const owner = state.getEntity(s.ownerId);
      const other = s.ownerId === entA.id ? entB : entA;
      const reason = `Paix avec ${theName(other)} : le bateau fait demi-tour`;
      if (!owner || !owner.alive || !startShipReturn(state, s, owner, toast, reason)) state.ships.splice(i, 1);
    }
  }
}

function alliesLimitText(max) {
  return `Limite de ${max} alliance${max > 1 ? 's' : ''} atteinte`;
}

export function evaluateAllianceAcceptance(state, proposer, target, isRenewal = false) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  if (!isDiplomaticNation(proposer) || !isDiplomaticNation(target) || proposer.id === target.id) {
    return { accept: false, chance: 0, score: -999, label: 'Indisponible', reason: 'Cible invalide' };
  }
  if (state.rules.alliesMax === 0) {
    return { accept: false, chance: 0, score: -999, label: 'Interdit', reason: 'Alliances interdites dans cette partie' };
  }
  if (proposer.camp > 0 || target.camp > 0) {
    return { accept: false, chance: 0, score: -999, label: 'Camps fixes', reason: 'Les camps ne changent pas en cours de partie' };
  }
  if (countAliveNations(state) <= 2) {
    return { accept: false, chance: 0, score: -999, label: 'Duel final', reason: 'Impossible en duel final' };
  }
  if (isTraitor(dip, proposer.id, now)) {
    return { accept: false, chance: 0, score: -999, label: 'Traître', reason: 'Personne ne s’allie à un traître' };
  }
  // Une trêve négociée prépare la paix : elle n'empêche pas de proposer une alliance
  const truce = getTruce(dip, proposer.id, target.id, now);
  if (!isRenewal && truce && truce.reason !== 'negotiated') {
    return { accept: false, chance: 0, score: -999, label: 'Trêve', reason: 'Trêve en cours' };
  }
  const { alliesMax } = state.rules;
  if (!isRenewal && (getAllyCount(dip, proposer.id) >= alliesMax || getAllyCount(dip, target.id) >= alliesMax)) {
    return { accept: false, chance: 0, score: -999, label: `Max ${alliesMax}`, reason: alliesLimitText(alliesMax) };
  }
  if (isActivelyAtWar(proposer, target)) {
    return { accept: false, chance: 0, score: -100, label: 'En guerre', reason: 'Impossible pendant une guerre active' };
  }

  // Entre humains, rien ne se calcule : l'autre joueur lira la proposition et décidera
  if (proposer.isHuman && target.isHuman) return { accept: true, chance: 1, score: 0, label: 'À son choix', reason: '' };

  const rel = getRelation(dip, proposer.id, target.id);
  let score = (isRenewal ? 10 : -5) + rel * 0.95;

  let targetUnderNationAttack = false;
  let sharedEnemy = false;
  for (const attId of target.incomingFrom.keys()) {
    const att = state.getEntity(attId);
    if (!isDiplomaticNation(att)) continue;
    targetUnderNationAttack = true;
    if (proposer.waves.some((w) => w.targetOwnerId === attId)) sharedEnemy = true;
  }
  if (sharedEnemy) score += 26;
  else if (targetUnderNationAttack) score += 16;

  const troopRatio = knownTroops(state, target, proposer) / Math.max(200, target.troops);
  if (troopRatio >= 0.65 && troopRatio <= 2.4) score += 7;
  else if (troopRatio < 0.35 && !targetUnderNationAttack) score -= 14;

  const totalLand = Math.max(1, state.map ? state.map.totalPassableLand : 1);
  const propShare = proposer.tileCount / totalLand;
  if (propShare >= HEGEMON_LAND_SHARE && !targetUnderNationAttack) {
    score -= (propShare - 0.18) * 115;
  }

  score += (1.02 - (target.personality || 1)) * 22;
  if (target.archetype && AI_ARCHETYPES[target.archetype]) {
    score += AI_ARCHETYPES[target.archetype].diplomacyBias;
  }

  // Armée pleine et plus de place : la nation préfère garder les mains libres
  score -= Math.max(0, target.restlessness - RESTLESS_ALLIANCE_FROM) * RESTLESS_ALLIANCE_WEIGHT;

  const chance = Math.max(0, Math.min(1, (score + 10) / 30));
  const accept = chance >= 0.55;
  const label =
    chance <= 0
      ? 'Refus'
      : chance >= 0.8
        ? 'Favorable'
        : chance >= 0.55
          ? 'Ouvert'
          : chance >= 0.3
            ? 'Hésitant'
            : 'Faible';
  return { accept, chance, score, label, reason: `${TheName(target)} a décliné l’alliance` };
}

export function signAlliance(state, entA, entB, toast, isRenewal = false) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const key = pairKey(entA.id, entB.id);
  const a = Math.min(entA.id, entB.id);
  const b = Math.max(entA.id, entB.id);
  const { allianceSeconds } = state.rules;
  const expiresAt = allianceSeconds === 'endless' ? Infinity : now + allianceSeconds;
  dip.alliances.set(key, { a, b, expiresAt, renewOffered: false });
  dip.truces.delete(key);
  dip.offers = dip.offers.filter((o) => pairKey(o.fromId, o.toId) !== key);
  if (entA.isPlayer || entB.isPlayer) {
    const otherId = entA.isPlayer ? entB.id : entA.id;
    dip.playerBetrayers.delete(otherId);
  }
  adjustRelation(dip, entA.id, entB.id, isRenewal ? 6 : REL_ALLIANCE_SIGNED);
  cancelResidualHostilities(state, entA, entB, toast);
  state.territoryDirty = true;

  if (toast) {
    if (entA.isPlayer || entB.isPlayer) {
      const other = entA.isPlayer ? entB : entA;
      toast(
        isRenewal ? `Alliance renouvelée avec ${theName(other)}` : `Alliance conclue avec ${theName(other)}`,
        { icon: 'alliance', tone: 'success' }
      );
    } else if (!isRenewal) {
      toast(`${TheName(entA)} et ${theName(entB)} concluent une alliance`, { logOnly: true, scope: 'world', about: [entA, entB] });
    }
  }
}

/** Tirage d'une réponse selon ses chances (certaine à 1, exclue à 0). */
export function drawAcceptance(state, chance) {
  return chance >= 1 || (chance > 0 && state.rng() < chance);
}

/**
 * Verdict d'une proposition d'alliance une fois la demande parvenue à la cible (ou immédiat pour un renouvellement).
 * Même règle pour tout envoyeur, humain ou IA : la cible, toujours une IA, tire au sort selon la probabilité estimée.
 */
export function resolveAllianceProposal(state, proposer, target, toast, isRenewal = false) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const evalRes = evaluateAllianceAcceptance(state, proposer, target, isRenewal);
  const accepted = drawAcceptance(state, evalRes.chance);
  if (accepted) {
    signAlliance(state, proposer, target, toast, isRenewal);
    return { ok: true };
  }

  dip.cooldowns.set(dirKey(proposer.id, target.id), now + PROPOSAL_COOLDOWN);
  adjustRelation(dip, proposer.id, target.id, REL_REFUSE_PENALTY);
  if (proposer.isPlayer && toast) {
    toast(evalRes.reason, { icon: 'betrayal', tone: 'danger' });
  }
  return { ok: false, reason: evalRes.reason };
}

/** Une alliance peut-elle être trahie ? Jamais entre membres d'un camp, ni quand les paramètres de partie l'excluent. */
export function isBreakable(state, alliance) {
  return Boolean(alliance) && !alliance.isCamp && state.rules.betrayal !== 'none';
}

export function betrayAlliance(state, betrayer, victim, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const key = pairKey(betrayer.id, victim.id);
  if (!isBreakable(state, dip.alliances.get(key))) return { ok: false };

  dip.alliances.delete(key);
  dip.offers = dip.offers.filter((o) => pairKey(o.fromId, o.toId) !== key);
  dip.truces.set(key, {
    a: Math.min(betrayer.id, victim.id),
    b: Math.max(betrayer.id, victim.id),
    until: now + BETRAYAL_TRUCE,
    reason: 'betrayal',
  });
  const weight = BETRAYAL_WEIGHT[state.rules.betrayal];
  dip.traitorUntil.set(betrayer.id, now + weight.traitor);
  adjustRelation(dip, betrayer.id, victim.id, REL_BETRAY_VICTIM * weight.grudge);
  recordBetrayal(state, betrayer, victim);

  for (let i = 0; i < state.entities.length; i++) {
    const other = state.entities[i];
    if (!isDiplomaticNation(other) || other.id === betrayer.id || other.id === victim.id) continue;
    adjustRelation(dip, betrayer.id, other.id, REL_BETRAY_GLOBAL * weight.grudge);
  }
  cancelResidualHostilities(state, betrayer, victim, toast);
  state.territoryDirty = true;

  if (victim.isPlayer) {
    recordPlayerBetrayalMark(dip, betrayer.id, now, 'betrayal', weight.traitor);
  }

  if (toast) {
    if (betrayer.isPlayer) {
      toast(`Vous avez trahi ${theName(victim)}${GAP}Trêve\u00a0${BETRAYAL_TRUCE}s`, { icon: 'betrayal', tone: 'danger' });
    } else if (victim.isPlayer) {
      toast(`${TheName(betrayer)} vous a trahi${GAP}Trêve\u00a0${BETRAYAL_TRUCE}s`, { icon: 'betrayal', tone: 'danger', important: true });
    } else {
      toast(`${TheName(betrayer)} a trahi ${theName(victim)}`, { logOnly: true, scope: 'world', about: [betrayer, victim] });
    }
  }
  return { ok: true };
}

/** Remet une proposition à un humain, qui y répondra lui-même : trois au plus attendent sa décision. */
export function pushHumanOffer(state, fromEnt, human, kind = 'alliance', toast = null) {
  const dip = state.diplomacy;
  if (!isDiplomaticNation(fromEnt) || !isDiplomaticNation(human)) return false;
  const waiting = dip.offers.filter((o) => o.toId === human.id);
  if (waiting.some((o) => o.fromId === fromEnt.id)) return false;
  if (waiting.length >= 3) {
    if (toast && fromEnt.isPlayer) toast(`${TheName(human)} a déjà trop de propositions à examiner`, { logOnly: true });
    return false;
  }

  dip.offers.push({
    id: dip._nextOfferId++,
    fromId: fromEnt.id,
    toId: human.id,
    kind,
    expiresAt: state.elapsedSeconds + PROPOSAL_LIFETIME,
  });
  if (toast && human.isPlayer) {
    const text = {
      renewal: `${TheName(fromEnt)} propose de renouveler votre alliance`,
      truce: `${TheName(fromEnt)} vous demande une trêve`,
    };
    toast(
      text[kind] || `${TheName(fromEnt)} vous propose une alliance`,
      { logOnly: true }
    );
  }
  return true;
}

/** Réponse d'un humain à une offre d'alliance ou de renouvellement qui lui est adressée. */
export function respondToDiplomacyOffer(state, offer, accepted, toast) {
  const dip = state.diplomacy;
  dip.offers.splice(dip.offers.indexOf(offer), 1);

  const fromEnt = state.getEntity(offer.fromId);
  const human = state.getEntity(offer.toId);
  if (!isDiplomaticNation(fromEnt) || !isDiplomaticNation(human)) return false;
  const reply = human.isPlayer ? toast : null;

  if (!accepted) {
    dip.cooldowns.set(dirKey(fromEnt.id, human.id), state.elapsedSeconds + PROPOSAL_COOLDOWN);
    adjustRelation(dip, fromEnt.id, human.id, REL_REFUSE_PENALTY);
    if (reply) reply(`Offre d’alliance ${ofName(fromEnt)} refusée`, { logOnly: true });
    else if (toast && fromEnt.isPlayer) toast(`${TheName(human)} a décliné l’alliance`, { icon: 'betrayal', tone: 'danger' });
    return true;
  }

  const { alliesMax } = state.rules;
  const isRenewal = offer.kind === 'renewal' && areAllied(dip, fromEnt.id, human.id);
  if (!isRenewal && (getAllyCount(dip, human.id) >= alliesMax || getAllyCount(dip, fromEnt.id) >= alliesMax)) {
    if (reply) reply(alliesLimitText(alliesMax), { tone: 'warning', feedback: true });
    return false;
  }
  if (!isRenewal && isTraitor(dip, human.id, state.elapsedSeconds)) {
    if (reply) reply('Impossible de signer une alliance en étant traître', { tone: 'warning', feedback: true });
    return false;
  }

  signAlliance(state, fromEnt, human, toast, isRenewal);
  return true;
}

/**
 * Rôle : Trêves négociées : bilan de guerre par paire, évaluation réaliste d'une demande, verdict à l'arrivée de l'émissaire et signature.
 * Exports : recordWarAction, decayWarLedgers, isTruceContext, evaluateTruceAcceptance, inspectPlayerTruce, resolveTruceArrival, signTruce, respondToTruceOffer.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, ai-profiles.js, diplomacy.js, intel.js, det-math.js, core/format.js, french.js.
 */

import {
  REL_TRUCE_REFUSED, REL_TRUCE_SIGNED, TRUCE_COOLDOWN, TRUCE_LEDGER_HALFLIFE, TRUCE_TEMPERS, TRUCE_WAR_MEMORY, WAR_FATIGUE_PEACE,
} from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { formatDelay, GAP } from '../core/format.js';
import { agree, ofName, TheName, theName } from '../core/french.js';
import {
  adjustRelation, areAllied, dirKey, findEmissary, getRelation, getTruce, getWarLedger,
  hasPendingEmissary, isDiplomaticNation, isTraitor, pairKey,
} from '../state/diplomacy-store.js';
import { AI_ARCHETYPES } from './ai-profiles.js';
import { cancelResidualHostilities, isActivelyAtWar, pushHumanOffer } from './diplomacy.js';
import { knownTroops } from './intel.js';

const LEDGER_FORGET = 90;

/**
 * Tient le bilan de guerre d'une paire : une déclaration ouvre (ou rouvre) le conflit, chaque prise compte pour l'attaquant.
 * Une offensive lancée pendant que son propre émissaire de trêve est en route est un acte de mauvaise foi.
 */
export function recordWarAction(state, attacker, defender, mode) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const key = pairKey(attacker.id, defender.id);
  let ledger = dip.warLedger.get(key);
  if (!ledger || ledger.lastAt < now - TRUCE_WAR_MEMORY) {
    ledger = { a: Math.min(attacker.id, defender.id), b: Math.max(attacker.id, defender.id), gainA: 0, gainB: 0, startedAt: now, lastAt: now };
    dip.warLedger.set(key, ledger);
  }
  ledger.lastAt = now;
  if (mode === 'capture') {
    if (attacker.id === ledger.a) ledger.gainA += 1;
    else ledger.gainB += 1;
    return;
  }
  const pending = findEmissary(dip, attacker.id, defender.id, 'truce');
  if (pending && !defender.waves.some((w) => w.targetOwnerId === attacker.id)) pending.badFaith = true;
}

// Appelé une fois par seconde de jeu : les prises anciennes pèsent de moins en moins.
export function decayWarLedgers(state) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const factor = DMath.pow(0.5, 1 / TRUCE_LEDGER_HALFLIFE);
  for (const [key, ledger] of dip.warLedger.entries()) {
    if (ledger.lastAt < now - LEDGER_FORGET) {
      dip.warLedger.delete(key);
      continue;
    }
    ledger.gainA *= factor;
    ledger.gainB *= factor;
  }
}

// Une trêve se négocie pendant une guerre ouverte ou dans les 30 s qui suivent les derniers combats.
export function isTruceContext(state, a, b) {
  if (!state.rules.truces || !isDiplomaticNation(a) || !isDiplomaticNation(b) || a.id === b.id) return false;
  const dip = state.diplomacy;
  if (areAllied(dip, a.id, b.id) || getTruce(dip, a.id, b.id, state.elapsedSeconds)) return false;
  if (isActivelyAtWar(a, b)) return true;
  const ledger = getWarLedger(dip, a.id, b.id);
  return Boolean(ledger && ledger.lastAt >= state.elapsedSeconds - TRUCE_WAR_MEMORY);
}

function chanceLabel(chance) {
  if (chance <= 0) return 'Refus';
  if (chance >= 0.8) return 'Favorable';
  if (chance >= 0.55) return 'Ouvert';
  if (chance >= 0.3) return 'Hésitant';
  return 'Faible';
}

/**
 * Ce que la cible pense d'une trêve demandée par proposer : qui gagne la guerre, épuisement, autres fronts,
 * lassitude, confiance, tempérament et fierté. Retourne { chance, wish, score, label, reason } :
 * wish est son envie de paix, chance sa probabilité d'accepter une fois la demande reçue.
 */
export function evaluateTruceAcceptance(state, proposer, target, badFaith = false) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  if (!isTruceContext(state, proposer, target)) {
    return { chance: 0, wish: 0, score: -999, label: 'Paix', reason: `Aucune guerre en cours avec ${target ? theName(target) : 'cette nation'}` };
  }
  if (badFaith) {
    return { chance: 0, wish: 0, score: -999, label: 'Refus', reason: `${TheName(target)} refuse la trêve : vous attaquez pendant les pourparlers` };
  }

  // Entre humains, rien ne se calcule : l'autre joueur lira la demande et décidera
  if (proposer.isHuman && target.isHuman) return { chance: 1, wish: 1, score: 0, label: 'À son choix', reason: '' };

  const factors = [];
  const add = (value, reason) => factors.push({ value, reason });

  // Dynamique du conflit : celui qui avance ne veut pas s'arrêter, celui qui recule demande grâce
  const ledger = getWarLedger(dip, proposer.id, target.id);
  if (ledger) {
    const targetGain = target.id === ledger.a ? ledger.gainA : ledger.gainB;
    const proposerGain = target.id === ledger.a ? ledger.gainB : ledger.gainA;
    const momentum = (targetGain - proposerGain) / (targetGain + proposerGain + 8);
    add(-momentum * 32, `${theName(target)} se sait en position de force`);
    add(Math.min(18, (now - ledger.startedAt) * 0.15), null);
  }

  // Épuisement : une armée à bout de souffle accepte, même victorieuse
  const capRatio = target.maxTroops > 0 ? target.troops / target.maxTroops : 0;
  add((0.5 - capRatio) * 40, `${theName(target)} a encore des réserves`);

  add(target.warFatigue * WAR_FATIGUE_PEACE, null);

  const ratio = target.troops / Math.max(100, knownTroops(state, target, proposer));
  if (ratio > 1) add(-Math.min(20, (ratio - 1) * 12), `${theName(target)} se croit plus ${agree(target, 'fort')}`);
  else add(Math.min(18, (1 - ratio) * 24), null);

  // Autres fronts : une paix ici libère des troupes ailleurs
  let otherFronts = 0;
  for (const attId of target.incomingFrom.keys()) {
    if (attId !== proposer.id && isDiplomaticNation(state.getEntity(attId))) otherFronts++;
  }
  for (let i = 0; i < target.waves.length; i++) {
    const tid = target.waves[i].targetOwnerId;
    if (tid !== 0 && tid !== proposer.id) otherFronts += 0.5;
  }
  add(Math.min(26, otherFronts * 12), null);

  // Confiance et rancune
  const rel = getRelation(dip, proposer.id, target.id);
  add(Math.max(-20, rel * 0.25), `${theName(target)} ne vous fait pas confiance`);
  if (isTraitor(dip, proposer.id, now)) add(-22, `${theName(target)} ne croit pas la parole d’un traître`);

  // Tempérament : un profil belliqueux veut en découdre
  let temper = (1.02 - (target.personality || 1)) * 18;
  if (target.archetype && AI_ARCHETYPES[target.archetype]) temper += AI_ARCHETYPES[target.archetype].diplomacyBias * 0.8;
  add(temper, `${theName(target)} veut en découdre`);

  // Fierté : une nation fière ne traite qu'aux abois, et encore rarement
  const pride = TRUCE_TEMPERS[target.truceTemper];
  if (pride) add(-pride.resolve, target.truceTemper === 'proud' ? `${theName(target)} refuse de plier, par fierté` : null);

  let score = -4;
  let worst = null;
  for (let i = 0; i < factors.length; i++) {
    const f = factors[i];
    score += f.value;
    if (f.reason && f.value < 0 && (!worst || f.value < worst.value)) worst = f;
  }
  const wish = Math.max(0, Math.min(1, (score + 10) / 30));
  const chance = pride ? wish * pride.acceptMult : wish;
  const reason = worst ? `Trêve refusée : ${worst.reason}` : `${TheName(target)} a décliné la trêve`;
  return { chance, wish, score, label: chanceLabel(chance), reason };
}

// État du bouton « Demander une trêve » pour le joueur face à target.
export function inspectPlayerTruce(state, player, target) {
  if (!isTruceContext(state, player, target)) return { context: false, canRequest: false, meta: '' };
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  if (hasPendingEmissary(dip, player.id, target.id, 'truce')) return { context: true, canRequest: false, meta: 'Émissaire en route' };
  const cd = (dip.truceCooldowns.get(dirKey(player.id, target.id)) || 0) - now;
  if (cd > 0) return { context: true, canRequest: false, meta: `Attente ${Math.ceil(cd)}s` };
  const evalRes = evaluateTruceAcceptance(state, player, target);
  return { context: true, canRequest: evalRes.chance > 0, meta: evalRes.label };
}

export function signTruce(state, entA, entB, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const key = pairKey(entA.id, entB.id);
  dip.truces.set(key, {
    a: Math.min(entA.id, entB.id), b: Math.max(entA.id, entB.id), until: now + state.rules.truces, reason: 'negotiated',
  });
  dip.warLedger.delete(key);
  dip.offers = dip.offers.filter((o) => !(o.kind === 'truce' && pairKey(o.fromId, o.toId) === key));
  adjustRelation(dip, entA.id, entB.id, REL_TRUCE_SIGNED);
  cancelResidualHostilities(state, entA, entB, toast);
  state.territoryDirty = true;

  if (!toast) return;
  if (entA.isPlayer || entB.isPlayer) {
    const other = entA.isPlayer ? entB : entA;
    toast(`Trêve conclue avec ${theName(other)}${GAP}${formatDelay(state.rules.truces)}`, { icon: 'truce', tone: 'success' });
  } else {
    toast(`${TheName(entA)} et ${theName(entB)} concluent une trêve`, { logOnly: true, scope: 'world', about: [entA, entB] });
  }
}

function refuseTruce(state, proposer, target, cooldown) {
  const dip = state.diplomacy;
  dip.truceCooldowns.set(dirKey(proposer.id, target.id), state.elapsedSeconds + cooldown);
  adjustRelation(dip, proposer.id, target.id, REL_TRUCE_REFUSED);
}

/**
 * Verdict à l'arrivée de l'émissaire, sur la situation du moment : un humain ciblé reçoit une carte de décision,
 * une IA tire au sort selon sa propre lecture de la guerre.
 */
export function resolveTruceArrival(state, emissary, from, to, toast) {
  if (to.isHuman) {
    if (isTruceContext(state, from, to)) pushHumanOffer(state, from, to, 'truce', toast);
    return;
  }
  const evalRes = evaluateTruceAcceptance(state, from, to, Boolean(emissary.badFaith));
  if (evalRes.chance > 0 && state.rng() < evalRes.chance) {
    signTruce(state, from, to, toast);
    return;
  }
  refuseTruce(state, from, to, TRUCE_COOLDOWN);
  if (from.isPlayer && toast) toast(evalRes.reason, { icon: 'betrayal', tone: 'danger' });
}

/** Réponse d'un humain à une demande de trêve qui lui est adressée. */
export function respondToTruceOffer(state, offer, accepted, toast) {
  const dip = state.diplomacy;
  dip.offers.splice(dip.offers.indexOf(offer), 1);
  const fromEnt = state.getEntity(offer.fromId);
  const human = state.getEntity(offer.toId);
  if (!isDiplomaticNation(fromEnt) || !isDiplomaticNation(human)) return false;

  if (!accepted) {
    refuseTruce(state, fromEnt, human, TRUCE_COOLDOWN);
    if (toast && human.isPlayer) toast(`Demande de trêve ${ofName(fromEnt)} refusée`, { logOnly: true });
    else if (toast && fromEnt.isPlayer) toast(`${TheName(human)} a décliné la trêve`, { icon: 'betrayal', tone: 'danger' });
    return true;
  }
  if (!isTruceContext(state, fromEnt, human)) {
    if (toast && human.isPlayer) toast(`Trêve avec ${theName(fromEnt)} sans objet`, { tone: 'warning', feedback: true });
    return false;
  }
  signTruce(state, fromEnt, human, toast);
  return true;
}

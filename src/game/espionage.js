/**
 * Rôle : Espions (règle « Effectifs étrangers : estimés ») : coût, envoi, sort à la frontière du pays visé selon la relation, rapport au retour et usage par l'IA.
 * Exports : inspectSpyTarget, sendSpy, spyDeathChance, resolveSpyArrival, reportSpy, exposeSpy, isHiddenSpy, visibleEmissaries, tryAISpy.
 * Dépendances : config/diplomacy.js, config/intel.js, core/format.js, french.js, state/diplomacy-store.js, state/intel-store.js, contacts.js, diplomacy.js, emissaries.js, intel.js, det-math.js.
 */

import { TRUCE_WAR_MEMORY } from '../config/diplomacy.js';
import {
  INTEL_ERROR, REL_SPY_CAUGHT, SPY_AI, SPY_DEATH_CHANCE, SPY_HOSTILE_REL, SPY_MAX, SPY_MIN, SPY_SHARE,
} from '../config/intel.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { ofName, theName } from '../core/french.js';
import {
  adjustRelation, areAllied, canAttackEntity, findEmissary, getRelation, getTruce, getWarLedger, isDiplomaticNation,
} from '../state/diplomacy-store.js';
import { fileReport, reportedError } from '../state/intel-store.js';
import { hasMet } from './contacts.js';
import { isActivelyAtWar } from './diplomacy.js';
import { sendEmissary } from './emissaries.js';
import { knownTroops } from './intel.js';

// Hommes engagés dans la mission (0 si le pays ne peut pas se le permettre)
function spyCost(nation) {
  const cost = Math.round(Math.min(SPY_MAX, Math.max(SPY_MIN, nation.troops * SPY_SHARE)));
  return nation.troops >= cost * 4 ? cost : 0;
}

/** État de l'action « Envoyer un espion » d'un humain face à une faction : { available, ok, meta }. */
export function inspectSpyTarget(state, human, target) {
  const { diplomacy } = state;
  if (!state.rules.intel || !isDiplomaticNation(human) || !isDiplomaticNation(target) || target === human
    || areAllied(diplomacy, human.id, target.id) || !hasMet(state, human, target)) {
    return { available: false, ok: false, meta: '' };
  }
  if (findEmissary(diplomacy, human.id, target.id, 'spy')) return { available: true, ok: false, meta: 'En route' };
  const cost = spyCost(human);
  return { available: true, ok: cost > 0, meta: cost > 0 ? formatTroops(cost) : 'Effectif faible' };
}

export function sendSpy(state, from, target, toast = null) {
  const cost = spyCost(from);
  if (!cost || findEmissary(state.diplomacy, from.id, target.id, 'spy')) return false;
  sendEmissary(state, from, target, 'spy', cost);
  if (toast && from.isPlayer) toast(`Espion envoyé vers ${theName(target)}${GAP}${formatTroops(cost)}\u00a0hommes`, { logOnly: true });
  return true;
}

// Guerre ouverte, ou derniers combats trop récents pour être oubliés (sauf trêve signée depuis)
function isWarfare(state, a, b) {
  if (isActivelyAtWar(a, b)) return true;
  const ledger = getWarLedger(state.diplomacy, a.id, b.id);
  return Boolean(ledger && ledger.lastAt >= state.elapsedSeconds - TRUCE_WAR_MEMORY)
    && !getTruce(state.diplomacy, a.id, b.id, state.elapsedSeconds);
}

/** Chance que le pays visé démasque et tue l'espion : la même pour le joueur et les IA. */
export function spyDeathChance(state, from, target) {
  if (isWarfare(state, from, target)) return SPY_DEATH_CHANCE.war;
  return getRelation(state.diplomacy, from.id, target.id) <= SPY_HOSTILE_REL ? SPY_DEATH_CHANCE.hostile : SPY_DEATH_CHANCE.other;
}

/** Espion à la frontière du pays visé : pris (false), ou il relève l'effectif et peut rentrer (true). */
export function resolveSpyArrival(state, spy, from, target, toast) {
  if (state.rng() < spyDeathChance(state, from, target)) {
    exposeSpy(state, spy, from, target, toast);
    return false;
  }
  spy.report = { troops: target.troops, at: state.elapsedSeconds };
  return true;
}

/** Espion rentré au pays : ce qu'il a relevé est enfin connu, et date du moment où il l'a vu. */
export function reportSpy(state, spy, from, target, toast) {
  fileReport(state.diplomacy.intel, from.id, target.id, INTEL_ERROR.exact, spy.report.at);
  if (toast && from.isPlayer) {
    toast(`Votre espion est rentré : ${theName(target)} comptait ${formatTroops(spy.report.troops)} hommes`, { icon: 'spy', tone: 'success' });
  }
}

/** Espion pris par une faction : seule la nation qu'il visait en tient rigueur à l'envoyeur. */
export function exposeSpy(state, spy, from, captor, toast) {
  if (captor.id === spy.toId) adjustRelation(state.diplomacy, from.id, captor.id, REL_SPY_CAUGHT);
  if (!toast) return;
  if (from.isPlayer) toast(`Votre espion a été démasqué par ${theName(captor)}`, { icon: 'spy', tone: 'danger' });
  else if (captor.isPlayer && captor.id === spy.toId) toast(`Un espion ${ofName(from)} démasqué sur vos terres`, { icon: 'spy', tone: 'warning' });
}

/** Un espion étranger ne se voit pas : le joueur de cet écran n'en apprend l'existence que s'il est démasqué. */
export function isHiddenSpy(state, emissary) {
  return emissary.kind === 'spy' && (!state.player || emissary.fromId !== state.player.id);
}

export function visibleEmissaries(state) {
  const list = state.diplomacy.emissaries;
  return list.some((e) => isHiddenSpy(state, e)) ? list.filter((e) => !isHiddenSpy(state, e)) : list;
}

/** Une nation IA fait vérifier de temps en temps l'effectif d'un voisin à sa portée, avant de décider d'une guerre. */
export function tryAISpy(state, nation, scan) {
  if (!state.rules.intel || state.elapsedSeconds < SPY_AI.from || nation.troops < SPY_AI.minTroops) return false;
  if (state.rng() >= SPY_AI.chance) return false;
  const dip = state.diplomacy;
  if (dip.emissaries.some((e) => e.kind === 'spy' && e.fromId === nation.id)) return false;

  let best = null;
  let bestGap = Infinity;
  for (const [neighborId, info] of scan.neighbors.entries()) {
    const target = state.getEntity(neighborId);
    if (info.count < 4 || !isDiplomaticNation(target) || !canAttackEntity(state, nation.id, neighborId).ok) continue;
    if (reportedError(dip.intel, nation.id, neighborId, state.elapsedSeconds) < SPY_AI.staleError) continue;
    const ratio = nation.troops / Math.max(200, knownTroops(state, nation, target));
    if (ratio < SPY_AI.minRatio || ratio > SPY_AI.maxRatio) continue;
    // Le doute compte surtout quand les forces semblent proches
    const gap = Math.abs(DMath.log(ratio));
    if (gap < bestGap) { bestGap = gap; best = target; }
  }
  return best ? sendSpy(state, nation, best) : false;
}

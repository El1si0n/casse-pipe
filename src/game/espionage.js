/**
 * Rôle : Espions (règle « Effectifs étrangers : estimés ») : coût, envoi vers le cœur d'un pays, rapport à l'arrivée, espion démasqué et usage par l'IA.
 * Exports : spyGoal, inspectSpyTarget, sendSpy, completeSpyMission, exposeSpy, isHiddenSpy, visibleEmissaries, tryAISpy.
 * Dépendances : config/intel.js, core/format.js, state/diplomacy-store.js, state/intel-store.js, contingent-fate.js, emissaries.js, intel.js.
 */

import { INTEL_ERROR, REL_SPY_CAUGHT, SPY_AI, SPY_MAX, SPY_MIN, SPY_SHARE } from '../config/intel.js';
import { formatTroops } from '../core/format.js';
import { adjustRelation, areAllied, canAttackEntity, findEmissary, isDiplomaticNation } from '../state/diplomacy-store.js';
import { fileReport, reportedError } from '../state/intel-store.js';
import { findHomeTile } from './contingent-fate.js';
import { sendEmissary } from './emissaries.js';
import { knownTroops } from './intel.js';

/** But d'un espion : le cœur du pays visé, pas sa première case de frontière. */
export function spyGoal(state, target) {
  return findHomeTile(state, target, target.labelX, target.labelY);
}

// Hommes engagés dans la mission (0 si le pays ne peut pas se le permettre)
function spyCost(nation) {
  const cost = Math.round(Math.min(SPY_MAX, Math.max(SPY_MIN, nation.troops * SPY_SHARE)));
  return nation.troops >= cost * 4 ? cost : 0;
}

/** État de l'action « Envoyer un espion » du joueur face à une faction : { available, ok, meta }. */
export function inspectSpyTarget(state, target) {
  const { player, diplomacy } = state;
  if (!state.rules.intel || !isDiplomaticNation(player) || !isDiplomaticNation(target) || target.isPlayer
    || areAllied(diplomacy, player.id, target.id)) {
    return { available: false, ok: false, meta: '' };
  }
  if (findEmissary(diplomacy, player.id, target.id, 'spy')) return { available: true, ok: false, meta: 'En route' };
  const cost = spyCost(player);
  return { available: true, ok: cost > 0, meta: cost > 0 ? formatTroops(cost) : 'Effectif faible' };
}

export function sendSpy(state, from, target, toast = null) {
  const cost = spyCost(from);
  if (!cost || findEmissary(state.diplomacy, from.id, target.id, 'spy')) return false;
  sendEmissary(state, from, target, 'spy', { escort: cost, goal: spyGoal(state, target) });
  if (toast && from.isPlayer) toast(`Espion envoyé chez ${target.name} · ${formatTroops(cost)} hommes`, { logOnly: true });
  return true;
}

/** Espion parvenu au cœur du pays : l'effectif exact est connu, l'espion y reste. */
export function completeSpyMission(state, from, target, toast) {
  fileReport(state.diplomacy.intel, from.id, target.id, INTEL_ERROR.exact, state.elapsedSeconds);
  if (toast && from.isPlayer) {
    toast(`Votre espion rapporte : ${target.name} compte ${formatTroops(target.troops)} hommes`, { icon: 'spy', tone: 'success' });
  }
}

/** Espion pris par une faction : seule la nation qu'il visait en tient rigueur à l'envoyeur. */
export function exposeSpy(state, spy, from, captor, toast) {
  if (captor.id === spy.toId) adjustRelation(state.diplomacy, from.id, captor.id, REL_SPY_CAUGHT);
  if (!toast) return;
  if (from.isPlayer) toast(`Votre espion a été démasqué par ${captor.name}`, { icon: 'spy', tone: 'danger' });
  else if (captor.isPlayer && captor.id === spy.toId) toast(`Un espion de ${from.name} démasqué sur vos terres`, { icon: 'spy', tone: 'warning' });
}

/** Un espion étranger ne se voit pas : le joueur n'en apprend l'existence que s'il est démasqué. */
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
    const gap = Math.abs(Math.log(ratio));
    if (gap < bestGap) { bestGap = gap; best = target; }
  }
  return best ? sendSpy(state, nation, best) : false;
}

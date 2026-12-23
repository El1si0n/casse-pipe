/**
 * Rôle : Ce qu'une faction sait des forces d'une autre : exactes entre alliés (et pour le joueur en partie classique), sinon une opinion unique à erreur lente.
 * Exports : knownForce, knownTroops, troopsLabel, updateIntel.
 * Dépendances : config/intel.js, core/format.js, core/noise.js, state/diplomacy-store.js, state/entity-store.js, state/intel-store.js.
 */

import { INTEL_AI_SKILL, INTEL_DRIFT_PERIOD, INTEL_ERROR, INTEL_EXACT, TRIBE_ESTIMATE_ERROR } from '../config/intel.js';
import { formatEstimate, formatTroops } from '../core/format.js';
import { hashSeed } from '../core/noise.js';
import { areAllied } from '../state/diplomacy-store.js';
import { getAIProfile } from '../state/entity-store.js';
import { areBordering, fileReport, noteBorder, pruneReports, reportedError } from '../state/intel-store.js';

// Secondes entre deux relevés complets des frontières, étalés par bandes de lignes
const BORDER_SCAN_SECONDS = 3;

// Tirage fixe entre -1 et 1 pour un observateur, une cible et une étape de la dérive
function driftKnot(salt, observerId, targetId, step) {
  let h = salt ^ Math.imul(observerId, 0x9e3779b1) ^ Math.imul(targetId, 0x85ebca6b) ^ Math.imul(step, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x7fffffff - 1;
}

// Erreur qui glisse d'un tirage à l'autre, décalée d'une paire à l'autre : consulter plus souvent ne révèle rien
function drift(state, observerId, targetId) {
  const { intel } = state.diplomacy;
  if (intel.salt === null) intel.salt = hashSeed(String(state.map.seed)) | 0;
  const t = state.elapsedSeconds / INTEL_DRIFT_PERIOD + ((observerId * 7 + targetId * 13) % 17) / 17;
  const step = Math.floor(t);
  const f = t - step;
  const ease = f * f * (3 - 2 * f);
  const from = driftKnot(intel.salt, observerId, targetId, step);
  return from + (driftKnot(intel.salt, observerId, targetId, step + 1) - from) * ease;
}

// Écart permis entre le réel et l'estimé pour cet observateur. Partie classique : les chiffres sont publics, seul le
// jugement des IA est imparfait, selon leur niveau.
function intelError(state, observer, target) {
  if (observer.id === target.id || areAllied(state.diplomacy, observer.id, target.id)) return 0;
  if (!state.rules.intel) {
    if (observer.isHuman) return 0;
    return observer.type === 'bot' ? TRIBE_ESTIMATE_ERROR : getAIProfile(state, observer).estimateError;
  }
  const { intel } = state.diplomacy;
  const base = areBordering(intel, observer.id, target.id) ? INTEL_ERROR.neighbor : INTEL_ERROR.far;
  const error = Math.min(base, reportedError(intel, observer.id, target.id, state.elapsedSeconds));
  return observer.isHuman ? error : error * INTEL_AI_SKILL[getAIProfile(state, observer).id];
}

/** Force de la cible (armée ou vague en marche) telle que l'observateur la juge : la même opinion sert à toutes ses décisions. */
export function knownForce(state, observer, target, force) {
  const error = intelError(state, observer, target);
  if (error < INTEL_EXACT) return force;
  // Une nation timorée voit surtout ses adversaires plus forts qu'ils ne sont
  const bias = observer.type === 'nation' ? getAIProfile(state, observer).estimateBias : 0;
  return force * (1 + error * (bias + (1 - bias) * drift(state, observer.id, target.id)));
}

/** Effectif de la cible tel que l'observateur le connaît. */
export function knownTroops(state, observer, target) {
  return knownForce(state, observer, target, target.troops);
}

/** Effectif d'une faction affiché au joueur ; tout redevient visible une fois son pays tombé ou abandonné. */
export function troopsLabel(state, ent) {
  const { player } = state;
  if (!state.rules.intel || state.state !== 'PLAYING' || !player || !player.alive || !player.isHuman) return formatTroops(ent.troops);
  const error = intelError(state, player, ent);
  if (error < INTEL_EXACT) return formatTroops(ent.troops);
  return `≈ ${formatEstimate(knownTroops(state, player, ent), error)}`;
}

// Relève une bande de lignes : deux factions se touchent dès que deux de leurs cases sont voisines
function scanBorders(state, intel) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const end = Math.min(height, intel.scanRow + Math.ceil(height / BORDER_SCAN_SECONDS));
  for (let y = intel.scanRow; y < end; y++) {
    const row = y * width;
    const hasNext = y + 1 < height;
    for (let x = 0; x < width; x++) {
      const id = owner[row + x];
      if (id === 0) continue;
      const right = x + 1 < width ? owner[row + x + 1] : 0;
      const below = hasNext ? owner[row + width + x] : 0;
      if (right !== 0 && right !== id) noteBorder(intel.draft, id, right);
      if (below !== 0 && below !== id) noteBorder(intel.draft, id, below);
    }
  }
  intel.scanRow = end;
  if (end < height) return;
  const previous = intel.borders;
  intel.borders = intel.draft;
  intel.draft = previous;
  intel.draft.clear();
  intel.scanRow = 0;
}

/**
 * Appelé une fois par seconde de jeu : entretient ce que l'alliance et la guerre apprennent. Leur fin laisse un dernier
 * rapport qui s'émousse : un ancien allié sait encore, un temps, ce que l'on vaut.
 */
export function updateIntel(state) {
  if (!state.rules.intel) return;
  const { intel, alliances } = state.diplomacy;
  const now = state.elapsedSeconds;
  pruneReports(intel, now);
  for (const { a, b } of alliances.values()) {
    fileReport(intel, a, b, INTEL_ERROR.exact, now);
    fileReport(intel, b, a, INTEL_ERROR.exact, now);
  }
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive) continue;
    for (const attackerId of ent.incomingFrom.keys()) {
      fileReport(intel, ent.id, attackerId, INTEL_ERROR.war, now);
      fileReport(intel, attackerId, ent.id, INTEL_ERROR.war, now);
    }
  }
  scanBorders(state, intel);
}

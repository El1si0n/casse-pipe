/**
 * Rôle : Sélection autonome de cibles maritimes IA (colonisation d'îles, assauts amphibies, contournement des chaînes par la mer), prudente face aux périls de la route.
 * Exports : tryAINavalExpansion.
 * Dépendances : factions.js, terrain.js, diplomacy-store.js, entity-store.js, ai-profiles.js, contacts.js, diplomacy-ai.js, intel.js, ships.js, det-math.js.
 */

import { AI_AGGRESSION } from '../config/factions.js';
import { FOG_AI } from '../config/fog.js';
import { isMeltingGround, isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { getAIProfile, getTileCapWeight } from '../state/entity-store.js';
import {
  computeRearThreatPenalty,
  computeRivalRestraint,
  ensureNationArchetype,
  pickHumanRatio,
} from './ai-profiles.js';
import { hasMet } from './contacts.js';
import { computeAlliedDeterrence } from './diplomacy-ai.js';
import { knownTroops } from './intel.js';
import { canLaunchShip, countActiveShips, launchNavalInvasion } from './ships.js';

export function tryAINavalExpansion(
  state,
  nation,
  preferColonizeOnly = false,
  toast = null,
  scanNeighbors = null,
  bypassTargetId = 0
) {
  if (!state.naval || !nation || !nation.alive) return false;

  if (!canLaunchShip(state, nation.id)) return false;
  const activeShips = countActiveShips(state, nation.id);
  // Avec une flotte permise plus grande, chaque navire déjà en mer pèse moins : l'IA peut l'employer en entier
  const fleetLoad = activeShips * Math.min(1, 3 / state.rules.shipsMax);

  const capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
  if (activeShips > 0 && (capRatio < 0.45 + fleetLoad * 0.12 || nation.troops < 700 + fleetLoad * 450)) {
    return false;
  }

  const oceanComps = state.naval.getEntityOceanComponents(nation, state.ownerGrid);
  if (oceanComps.size === 0) return false;

  const profile = getAIProfile(state, nation);
  const arch = ensureNationArchetype(state, nation, profile);
  const navalSkill = profile.navalSkill || 0.7;

  const { width, height, terrain, landComponent } = state.map;
  const owner = state.ownerGrid;

  // Dans le brouillard, une nation ne vise que des côtes proches et des pays déjà rencontrés
  const colonyReach = Math.max(width, height) * (state.rules.fog ? FOG_AI.colonyReach : 0.62);

  let bestCandidate = null;
  let bestScore = -Infinity;

  for (let tries = 0; tries < (bypassTargetId ? 0 : 96); tries++) {
    const tx = 8 + Math.floor(state.rng() * (width - 16));
    const ty = 8 + Math.floor(state.rng() * (height - 16));
    const idx = ty * width + tx;
    if (owner[idx] !== 0 || !isPassableTerrain(terrain[idx]) || isMeltingGround(terrain[idx])) continue;
    const comp = landComponent ? landComponent[idx] : 0;
    if (comp === 0 || nation.compCounts.has(comp)) continue;

    const dist = DMath.hypot(tx - nation.labelX, ty - nation.labelY);
    if (dist > colonyReach) continue;
    // Préférence pour les terres fertiles : une IA ne débarque pas volontiers dans un désert ou sur un glacier
    const score = 210 - dist * 0.62 + (getTileCapWeight(state.map, idx) - 0.8) * 60;
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = {
        ownerId: 0,
        x: tx,
        y: ty,
        ratio: pickHumanRatio(state, 0.2, profile, arch, 0.15, 0.35),
      };
    }
  }

  if (!bestCandidate && !preferColonizeOnly && (state.elapsedSeconds >= 45 || bypassTargetId)) {
    const isStagnant = nation.restlessness >= 8;
    for (let i = 0; i < state.entities.length; i++) {
      const target = state.entities[i];
      if (!target.alive || target.id === nation.id || !hasMet(state, nation, target)) continue;
      if (target.type !== 'bot' && state.elapsedSeconds < 55) continue;
      if (!canAttackEntity(state, nation.id, target.id).ok) continue;

      const dist = DMath.hypot(target.labelX - nation.labelX, target.labelY - nation.labelY);
      if (dist > Math.max(width, height) * 0.6) continue;

      let sharesLandmass = false;
      for (const c of target.compCounts.keys()) {
        if (nation.compCounts.has(c)) {
          sharesLandmass = true;
          break;
        }
      }
      // Voisin protégé par montagnes ou fleuves : seul cas où l'on débarque sur la même terre, à revers
      const isBypass = target.id === bypassTargetId;
      if (bypassTargetId && !isBypass) continue;
      if (sharesLandmass && dist < 45 && !isBypass) continue;

      const perceivedTroops = knownTroops(state, nation, target);
      const deter =
        target.type === 'bot'
          ? 0
          : computeAlliedDeterrence(state, nation, target, scanNeighbors || new Map());
      const troopRatio = nation.troops / Math.max(200, perceivedTroops + deter);
      const rearCaution =
        target.type === 'bot' ? 0 : computeRearThreatPenalty(state, nation, target.id, scanNeighbors);
      const baseNationMin = (isStagnant ? 1.25 : 1.58) + rearCaution * 0.65 + AI_AGGRESSION[state.rules.aggression].threshold +
        (target.type === 'bot' ? 0 : computeRivalRestraint(state, nation, target, profile));
      const minRatio =
        target.type === 'bot' ? 1.24 : Math.max(1.12, baseNationMin - (navalSkill - 0.5) * 0.24);
      if (troopRatio < minRatio) continue;

      const islandBonus = sharesLandmass ? (isBypass ? 40 : 0) : 32;
      const score = islandBonus + (target.type === 'bot' ? 92 : 76) + troopRatio * 34 - dist * 0.42;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = {
          ownerId: target.id,
          x: Math.round(target.labelX),
          y: Math.round(target.labelY),
          ratio: pickHumanRatio(state, target.type === 'bot' ? 0.2 : 0.25, profile, arch, 0.15, 0.45),
        };
      }
    }
  }

  if (!bestCandidate) return false;
  // Lecture imparfaite des périls : l'IA renonce à une traversée trop risquée (hiver en mer froide, longue route au large),
  // plus téméraire quand elle piétine
  const riskTolerance = (0.022 + (nation.restlessness >= 8 ? 0.015 : 0)) * (0.75 + state.rng() * 0.5);
  const res = launchNavalInvasion(
    state,
    nation,
    bestCandidate.ownerId,
    bestCandidate.x,
    bestCandidate.y,
    bestCandidate.ratio,
    toast,
    riskTolerance
  );
  if (res.ok) nation.restlessness = 0;
  return res.ok;
}

/**
 * Rôle : Coût de prise d'une case ennemie et pertes de son défenseur, communs aux offensives terrestres et aux débarquements.
 * Exports : assaultTile, repelledAssaultLoss.
 * Dépendances : src/config/diplomacy.js, src/config/factions.js, det-math.js.
 */

import { WAR_FATIGUE_DEFENSE } from '../config/diplomacy.js';
import { TRIBE_VIGOR } from '../config/factions.js';
import * as DMath from '../core/det-math.js';

// Densité de garnison au-delà de laquelle une case n'est plus mieux défendue
const DENSITY_FACTOR_MAX = 3.8;

/**
 * terrainDef : défense de la case ; moveCost : progression, saison comprise ; costMult : surcoût propre à l'assaut
 * (fronts multiples, mise à terre). Retourne les troupes dépensées par l'attaquant et perdues par le défenseur.
 */
export function assaultTile(state, defender, terrainDef, moveCost, costMult) {
  const grit = defender.type === 'bot' ? TRIBE_VIGOR[state.rules.tribeVigor].grit : 1.0;
  const densityFactor = Math.min(DENSITY_FACTOR_MAX, Math.sqrt(defender.troops / Math.max(60, defender.tileCount))) * grit;
  const reserveRatio = defender.maxTroops > 0 ? Math.min(1, defender.troops / defender.maxTroops) : 0;
  const garrisonFactor = 0.35 + 0.85 * reserveRatio;
  // Une nation lasse de la guerre se défend moins âprement
  const resolve = 1 - WAR_FATIGUE_DEFENSE * defender.warFatigue;
  return {
    tileCost: (1.45 * moveCost + densityFactor * garrisonFactor * 1.15 * terrainDef * resolve) * costMult,
    defenderLoss: Math.min(
      defender.troops,
      (0.65 + densityFactor * garrisonFactor * 0.85) / Math.max(0.85, DMath.pow(terrainDef, 0.6))
    ),
  };
}

/** Pertes du défenseur quand l'attaquant n'a plus de quoi prendre la case et y laisse ses dernières troupes. */
export function repelledAssaultLoss(defender, attackerTroops, terrainDef) {
  return Math.min(defender.troops, (attackerTroops * 0.35) / Math.max(1, terrainDef));
}

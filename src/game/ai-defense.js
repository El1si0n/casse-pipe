/**
 * Rôle : Réaction d'une faction de l'IA attaquée : mesurer la menace, garder son calme devant une petite attaque, rappeler ses hommes et riposter au bon endroit ou non.
 * Exports : isMinorThreat, chooseRipostePoint, defendNation.
 * Dépendances : det-math.js, ai-borders.js, ai-encirclement.js, ai-offense.js, ai-profiles.js, ai-terrain.js, diplomacy-ai.js, intel.js, orders.js.
 */

import * as DMath from '../core/det-math.js';
import { abortDistractingOffensives, collectActiveThreats, haltPeacefulExpansion } from './ai-borders.js';
import { findNeck } from './ai-encirclement.js';
import { holdsBack, pickBreach } from './ai-offense.js';
import { pickHumanRatio, snapAttackRatio } from './ai-profiles.js';
import { terrainShield } from './ai-terrain.js';
import { tryAITruceRequest } from './diplomacy-ai.js';
import { knownTroops } from './intel.js';
import { launchEntityAttack } from './orders.js';

// Part de l'armée du pays sous laquelle une attaque ne mérite qu'un détachement
const MINOR_SHARE = 0.06;
// Part de la vague adverse sous laquelle une riposte serait un sacrifice : mieux vaut tenir ses lignes
const HOPELESS_SHARE = 0.4;
// Une offensive à moins de cette distance du point attaqué le défend déjà
const COVER_REACH = 34;
// Distance (cases) entre l'attaque et un goulet pour que celui-ci soit en danger
const NECK_DANGER = 40;

/** Simple escarmouche au regard des troupes au pays ; un esprit nerveux (wits.panic) la prend parfois pour une invasion. */
export function isMinorThreat(state, ent, threats, wits) {
  let total = 0;
  for (const threat of threats) total += threat.waveForce;
  return total < ent.troops * MINOR_SHARE && state.rng() >= wits.panic;
}

/**
 * Où riposter : au dernier endroit touché, ou, si la faction ouvre l'œil, au passage étroit que l'ennemi menace de couper, sinon
 * sur sa percée la plus forte.
 */
export function chooseRipostePoint(state, ent, { attacker, alert }, wits) {
  if (state.rng() < wits.watch) {
    for (const wave of ent.waves) {
      if (wave.targetOwnerId === 0) continue;
      const neck = findNeck(state, ent, wave.frontX, wave.frontY);
      if (neck && DMath.hypot(neck.x - alert.x, neck.y - alert.y) < NECK_DANGER) return neck;
    }
    const breach = pickBreach(ent, attacker);
    if (breach) return { x: breach.frontX, y: breach.frontY };
  }
  return alert;
}

const findCounter = (ent, attackerId, point) =>
  ent.waves.find((w) => w.targetOwnerId === attackerId && DMath.hypot(w.frontX - point.x, w.frontY - point.y) < COVER_REACH);

// Escarmouche : un détachement à la mesure de l'attaque, et le pays continue de vivre
function sendDetachment(state, nation, { attacker, alert, waveForce }, toast) {
  if (findCounter(nation, attacker.id, alert) || waveForce < nation.troops * 0.01) return;
  launchEntityAttack(state, nation, attacker.id, alert.x, alert.y, snapAttackRatio((waveForce * 1.2) / nation.troops), 0, toast);
}

/** Réflexion d'une nation attaquée ; true si la défense l'occupe tout entière, false si elle peut penser à autre chose. */
export function defendNation(state, nation, profile, arch, judgment, toast) {
  const threats = collectActiveThreats(state, nation);
  if (threats.length === 0) return false;
  const { wits } = profile;
  if (isMinorThreat(state, nation, threats, wits)) {
    sendDetachment(state, nation, threats[0], toast);
    return false;
  }

  const desperate = knownTroops(state, nation, threats[0].attacker) > nation.troops * 2.4 && nation.tileCount < 450;
  const tryEvacuate = desperate && state.rng() < 0.2;
  if (state.rng() < profile.defense.lapse * 0.35) return true;
  // Sous le feu, l'IA peut demander la paix tout en continuant de se défendre
  tryAITruceRequest(state, nation);
  if (tryEvacuate) return false;

  let perceivedThreat = 0;
  for (const threat of threats) perceivedThreat += threat.waveForce;
  haltPeacefulExpansion(nation);
  abortDistractingOffensives(state, nation, threats, {
    perceivedThreat,
    tunnelVisionChance: profile.defense.lapse * (arch.id === 'impulsive' ? 0.85 : 0.45),
  });

  const capRatio = nation.maxTroops > 0 ? nation.troops / nation.maxTroops : 0;
  if (capRatio <= 0.22 || nation.troops <= 220) return true;
  const { effort, hold, fronts } = profile.defense;
  const maxCommit = (threats.length >= 2 ? 0.35 : 0.45) + profile.defense.maxCommit;
  let ripostes = 0;
  for (let i = 0; i < threats.length && ripostes < fronts; i++) {
    const { attacker, waveForce } = threats[i];
    const point = chooseRipostePoint(state, nation, threats[i], wits);
    const counter = findCounter(nation, attacker.id, point);
    // Derrière un fleuve ou une crête, le terrain fait une partie du travail : riposte plus économe
    const perceivedWave = waveForce / terrainShield(state, nation.id, point.x, point.y, judgment);
    if (counter && counter.remainingTroops >= perceivedWave * hold) continue;
    // Repliée depuis peu, elle ne ressort que si elle peut tenir le choc ; débordée, elle tient ses lignes, si elle garde la tête froide
    const sortie = nation.troops * maxCommit;
    if (sortie < perceivedWave * 0.75 && holdsBack(state, nation, attacker.id)) continue;
    if (sortie < perceivedWave * HOPELESS_SHARE && state.rng() < wits.watch) continue;

    const rawRatio = Math.max(0.15, Math.min(maxCommit - 0.05, (perceivedWave * effort) / Math.max(1, nation.troops)));
    const ratio = pickHumanRatio(state, rawRatio, profile, arch, 0.15, maxCommit);
    launchEntityAttack(state, nation, attacker.id, point.x, point.y, ratio, 0, toast);
    ripostes++;
  }
  return true;
}

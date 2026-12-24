/**
 * Rôle : Conduite des offensives déjà lancées par l'IA : surveiller leurs flancs, battre en retraite quand elles sont perdues, les renforcer.
 * Exports : reviewOffensives, holdsBack, pickBreach, reinforceOffensive.
 * Dépendances : constants.js, det-math.js, intel.js, orders.js.
 */

import { ATTACK_RATIO_STEP } from '../config/constants.js';
import * as DMath from '../core/det-math.js';
import { knownForce } from './intel.js';
import { cancelEntityWave, launchEntityAttack } from './orders.js';

// Distance (cases) où une avancée ennemie menace le flanc d'une offensive, et où une riposte couvre une percée
const FLANK_SIGHT = 80;
const COVER_REACH = 34;
// Pas de combat avant de juger une offensive : personne ne se replie au premier choc
const JUDGE_AFTER_TICKS = 20;
// Secondes pendant lesquelles un pays qui s'est replié laisse l'ennemi venir au lieu de ressortir aussitôt
const REGROUP_SECONDS = 9;
// Part de l'armée du pays qu'on accepte d'envoyer sauver une offensive ou barrer une percée
const RESCUE_SHARE = 0.4;

const near = (a, b, reach) => DMath.sq(a.frontX - b.frontX) + DMath.sq(a.frontY - b.frontY) < reach * reach;

function isCovered(ent, foeWave, targetId) {
  return ent.waves.some((w) => w.targetOwnerId === targetId && w.remainingTroops > foeWave.remainingTroops * 0.5 && near(w, foeWave, COVER_REACH));
}

/** Percée ennemie la plus forte que rien n'arrête encore, à moins de reach cases d'un point (frontX, frontY), ou null. */
export function pickBreach(ent, foe, from = null, reach = FLANK_SIGHT) {
  let worst = null;
  for (const wave of foe.waves) {
    if (wave.targetOwnerId !== ent.id || (from && !near(from, wave, reach))) continue;
    if (worst && wave.remainingTroops <= worst.remainingTroops) continue;
    if (!isCovered(ent, wave, foe.id)) worst = wave;
  }
  return worst;
}

// Entêtement tiré une fois par offensive : ce général-là ira jusqu'au bout, quoi qu'il arrive
function isStubborn(state, wave, wits, arch) {
  if (wave.isStubborn === undefined) wave.isStubborn = state.rng() < wits.stubborn * arch.stubbornMult;
  return wave.isStubborn;
}

function fallBack(state, ent, wave) {
  ent.regroup.set(wave.targetOwnerId, state.elapsedSeconds + REGROUP_SECONDS);
  return cancelEntityWave(state, ent, ent.waves.indexOf(wave));
}

/** Pays replié depuis peu face à cet ennemi : ses troupes attendent derrière leurs lignes. */
export function holdsBack(state, ent, foeId) {
  const until = ent.regroup.get(foeId);
  if (until === undefined) return false;
  if (state.elapsedSeconds < until) return true;
  ent.regroup.delete(foeId);
  return false;
}

/**
 * Regard d'une faction sur ses offensives en cours, une décision au plus par réflexion : barrer une percée sur leur flanc,
 * ou se replier. wits : vigilance du niveau ; arch : tempérament. Un général distrait ou têtu ne voit rien ou s'obstine.
 */
export function reviewOffensives(state, ent, wits, arch, toast = null) {
  for (let i = ent.waves.length - 1; i >= 0; i--) {
    const wave = ent.waves[i];
    const foe = wave.targetOwnerId !== 0 ? state.getEntity(wave.targetOwnerId) : null;
    if (!foe || !foe.alive || wave.ticks < JUDGE_AFTER_TICKS || state.rng() >= wits.watch) continue;
    const base = wave.pocket || ent;
    const reserve = base.troops * RESCUE_SHARE;

    const opponent = wave.inClash ? wave.clashOpponent : null;
    if (opponent) {
      const enemy = knownForce(state, ent, foe, opponent.remainingTroops);
      const isLosing = enemy > wave.remainingTroops * wits.loseRatio * arch.stubbornMult;
      // Assez d'hommes au pays pour renverser le combat : la riposte ou le renfort s'en chargera
      if (isLosing && wave.remainingTroops + reserve < enemy * 0.9 && !isStubborn(state, wave, wits, arch)) {
        return fallBack(state, ent, wave);
      }
    }

    const breach = pickBreach(ent, foe, wave);
    if (!breach || breach === opponent) continue;
    const enemy = knownForce(state, ent, foe, breach.remainingTroops);
    if (enemy < wave.remainingTroops * 0.4) continue;
    if (reserve >= enemy * 0.6) {
      const ratio = Math.max(ATTACK_RATIO_STEP, Math.min(RESCUE_SHARE, (enemy * 0.9) / Math.max(1, base.troops)));
      if (launchEntityAttack(state, ent, foe.id, breach.frontX, breach.frontY, ratio, 0, toast).ok) return true;
    } else if (enemy > wave.remainingTroops && !isStubborn(state, wave, wits, arch)) {
      return fallBack(state, ent, wave);
    }
  }
  return false;
}

/**
 * Renfort d'une offensive : d'ordinaire là où l'on se bat le plus durement, mais une nation se trompe souvent d'endroit,
 * envoie ses hommes sur une autre de ses offensives ou droit vers le cœur du pays visé.
 */
export function reinforceOffensive(state, ent, waves, ratio, wits, arch, toast) {
  let chosen = waves[0];
  let point = null;
  if (state.rng() < wits.misplace * arch.misreadMult) {
    chosen = waves[Math.floor(state.rng() * waves.length)];
    const target = state.getEntity(chosen.targetOwnerId);
    if (state.rng() < 0.5) point = { x: target.labelX, y: target.labelY };
  } else {
    const need = (w) => (w.inClash ? w.clashOpponent.remainingTroops / w.remainingTroops : 0);
    for (const wave of waves) if (need(wave) > need(chosen)) chosen = wave;
  }
  if (!point) point = { x: chosen.frontX, y: chosen.frontY };
  return launchEntityAttack(state, ent, chosen.targetOwnerId, point.x, point.y, ratio, 0, toast).ok;
}

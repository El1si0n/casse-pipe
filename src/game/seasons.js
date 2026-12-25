/**
 * Rôle : Cycle des saisons : intensité de l'hiver, des pluies tropicales et de la saison sèche, effets par tuile et annonces au journal.
 * Exports : openSeason, computeSeasonState, prepareSeasonShares, updateSeason, seasonalMoveMult, seasonalMarchMult, seasonalAttrition, tileSeasonExposure.
 * Dépendances : src/config/seasons.js, src/config/terrain.js, src/core/noise.js, det-math.js.
 */

import {
  FROZEN_MARSH, SEASON_EFFECTS, SEASON_LENGTH, SEASON_PEAK_HALF_WIDTH, SEASON_SEVERITY, SEASON_START_PHASE, SEASONS,
} from '../config/seasons.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { createRng, smoothstep } from '../core/noise.js';

const CALM = { index: 0, name: SEASONS[0].name, key: SEASONS[0].key, progress: 0, winter: 0, monsoon: 0, drought: 0 };

// Courbe annuelle en cloche : 1 au cœur de la saison visée, nulle au-delà de la demi-largeur
function seasonalPeak(phase, center) {
  let d = Math.abs(phase - center);
  if (d > 0.5) d = 1 - d;
  if (d >= SEASON_PEAK_HALF_WIDTH) return 0;
  return 0.5 + 0.5 * DMath.cos((Math.PI * d) / SEASON_PEAK_HALF_WIDTH);
}

// Point de l'année où s'ouvre la partie : saison choisie, ou tirée de la graine de partie par un PRNG à part,
// pour ne décaler ni la génération de la carte ni la simulation
function pickOpeningPhase(rules, matchSeed) {
  const chosen = SEASONS.findIndex((s) => s.key === rules.startSeason);
  const index = chosen >= 0 ? chosen : Math.floor(createRng(matchSeed ^ 0x5ea50)() * SEASONS.length);
  // Année figée : la partie reste au cœur de sa saison
  const offset = rules.yearMinutes === 'frozen' ? 0.5 / SEASONS.length : SEASON_START_PHASE;
  return (index / SEASONS.length + offset) % 1;
}

/** Fixe la saison d'ouverture dès le placement de la capitale ; son annonce attend le début de la partie. */
export function openSeason(state) {
  state.seasonStartPhase = pickOpeningPhase(state.rules, state.matchSeed);
  state.season = computeSeasonState(0, state.seasonStartPhase, state.rules);
  state.seasonAnnounced = -1;
}

// État pur de la saison à un instant donné de la partie, depuis la phase d'ouverture
export function computeSeasonState(elapsedSeconds, startPhase = SEASON_START_PHASE, rules = null) {
  const minutes = rules ? rules.yearMinutes : (SEASON_LENGTH * SEASONS.length) / 60;
  const elapsedYears = minutes === 'frozen' ? 0 : elapsedSeconds / (minutes * 60);
  const force = rules ? SEASON_SEVERITY[rules.severity] : 1;
  const yearPhase = (startPhase + elapsedYears) % 1;
  const index = Math.min(SEASONS.length - 1, Math.floor(yearPhase * SEASONS.length));
  const winter = seasonalPeak(yearPhase, 0.875) * force;
  return {
    index,
    name: SEASONS[index].name,
    key: SEASONS[index].key,
    progress: yearPhase * SEASONS.length - index,
    winter,
    monsoon: seasonalPeak(yearPhase, 0.375) * force,
    // La saison sèche des tropiques coïncide avec l'hiver des latitudes moyennes
    drought: winter,
  };
}

// Sensibilités d'une tuile, sans allocation (boucles de combat) : terres froides, tropiques humides, tropiques arides
function coldOf(t) {
  return smoothstep(0.46, 0.2, t);
}

function wetTropicOf(t, m) {
  return smoothstep(0.58, 0.72, t) * smoothstep(0.5, 0.7, m);
}

function aridTropicOf(t, m) {
  return smoothstep(0.58, 0.72, t) * smoothstep(0.35, 0.15, m);
}

function isSeasonalLand(map, idx) {
  return Boolean(map.temperature) && map.terrain[idx] >= TERRAIN.RIVER;
}

// Lecture complète pour l'interface (inspecteur) et les mesures ponctuelles
export function tileSeasonExposure(map, idx) {
  if (!isSeasonalLand(map, idx)) return null;
  const t = map.temperature[idx];
  const m = map.moisture ? map.moisture[idx] : 0.5;
  return { cold: coldOf(t), wetTropic: wetTropicOf(t, m), aridTropic: aridTropicOf(t, m) };
}

function seasonOf(state) {
  return state.season || CALM;
}

// Poids de la saison sur une tuile, selon la table d'effets donnée (SEASON_EFFECTS) : 0 hors saison rude
function seasonalLoad(state, idx, effect) {
  const s = seasonOf(state);
  const map = state.map;
  if ((s.winter <= 0 && s.monsoon <= 0) || !isSeasonalLand(map, idx)) return 0;
  const t = map.temperature[idx];
  const m = map.moisture ? map.moisture[idx] : 0.5;
  return effect.winter * s.winter * coldOf(t)
    + effect.monsoon * s.monsoon * wetTropicOf(t, m)
    + effect.drought * s.drought * aridTropicOf(t, m);
}

// Part d'un marais prise par le gel, 0 pour tout autre terrain
function marshFrost(state, idx) {
  const { winter } = seasonOf(state);
  if (winter <= 0 || state.map.terrain[idx] !== TERRAIN.MARSH || !state.map.temperature) return 0;
  return Math.min(1, winter * coldOf(state.map.temperature[idx]));
}

/** Coût de progression d'une vague : neige profonde au nord, boue des pluies et sables brûlants sous les tropiques. */
export function seasonalMoveMult(state, idx) {
  const frost = marshFrost(state, idx);
  if (frost > 0) return 1 + (FROZEN_MARSH.move - 1) * frost;
  return 1 + seasonalLoad(state, idx, SEASON_EFFECTS.move);
}

/** Vitesse des colonnes à pied (contingents, émissaires). */
export function seasonalMarchMult(state, idx) {
  const frost = marshFrost(state, idx);
  if (frost > 0) return 1 + (FROZEN_MARSH.march - 1) * frost;
  return Math.max(0.4, 1 - seasonalLoad(state, idx, SEASON_EFFECTS.march));
}

/** Usure supplémentaire par seconde : froid de l'hiver, fièvres de la mousson, points d'eau taris de la saison sèche. */
export function seasonalAttrition(state, idx) {
  return seasonalLoad(state, idx, SEASON_EFFECTS.attrition);
}

// Part des terres froides et tropicales de la carte, mesurée une fois : les annonces ne parlent que de ce qui existe
function measureClimateShares(map) {
  let land = 0;
  let cold = 0;
  let wet = 0;
  let arid = 0;
  for (let i = 0; i < map.terrain.length; i += 7) {
    const ex = tileSeasonExposure(map, i);
    if (!ex) continue;
    land++;
    cold += ex.cold;
    wet += ex.wetTropic;
    arid += ex.aridTropic;
  }
  const n = Math.max(1, land);
  return { cold: cold / n, wet: wet / n, arid: arid / n };
}

// harsh = false (rigueur nulle) : la saison change de nom sans aucun effet à annoncer
function seasonMessage(key, shares, harsh) {
  const cold = harsh && shares.cold > 0.08;
  const wet = harsh && shares.wet > 0.08;
  const arid = harsh && shares.arid > 0.05;
  if (key === 'winter') {
    if (cold) return "L'hiver s'installe : offensives ralenties et troupes usées dans les terres froides";
    if (arid) return 'La saison sèche commence : offensives et colonnes peinent dans les terres arides';
    return "L'hiver s'installe";
  }
  if (key === 'summer') {
    if (wet) return 'La saison des pluies noie les tropiques : offensives embourbées, colonnes minées par les fièvres';
    return "L'été s'installe";
  }
  if (key === 'spring') return cold ? 'Le printemps revient : dégel des terres du nord' : 'Le printemps revient';
  return cold ? "L'automne arrive : les premiers frimas gagnent le nord" : "L'automne arrive";
}

/** Mesure des climats de la carte, faite une fois : à l'avance si possible, sinon à la première annonce. */
export function prepareSeasonShares(state) {
  if (!state.seasonShares) state.seasonShares = measureClimateShares(state.map);
}

// Avance la saison de la partie et annonce au journal la saison d'ouverture puis chaque changement (sans dépêche)
export function updateSeason(state, toast) {
  if (state.seasonStartPhase === null) openSeason(state);
  const next = computeSeasonState(state.elapsedSeconds, state.seasonStartPhase, state.rules);
  state.season = next;
  if (state.state !== 'PLAYING' || state.seasonAnnounced === next.index) return;
  state.seasonAnnounced = next.index;
  prepareSeasonShares(state);
  toast(seasonMessage(next.key, state.seasonShares, state.rules.severity !== 'none'), { logOnly: true, scope: 'world' });
}

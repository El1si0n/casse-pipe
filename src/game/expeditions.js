/**
 * Rôle : Expéditions d'exploration (brouillard de guerre) : prix selon la taille, portée selon les hommes engagés, étendue découverte selon les hommes encore en vie, départ vers une case de la carte et relevé des alentours une fois sur place. En route, ce sont des colonnes comme les contingents (diplomacy-aid.js) : elles s'usent, s'embarquent et se font attaquer de même.
 * Exports : surveyRadius, scoutReach, distanceFromLand, expeditionRange, inspectExpedition, sendExpedition, startSurvey, advanceSurvey.
 * Dépendances : config/fog.js, config/terrain.js, core/det-math.js, core/format.js, contingent-fate.js, contingent-path.js.
 */

import { EXPEDITION_COST, EXPEDITION_MAX, EXPEDITION_RANGE, EXPEDITION_REACH, EXPEDITIONS, SIGHT_RANGE, SURVEY_SECONDS, UNIT_SIGHT } from '../config/fog.js';
import { TERRAIN } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { openColumn } from './contingent-fate.js';
import { findContingentOrigin, findContingentPath } from './contingent-path.js';

// Un pays garde toujours au moins cette part de ses troupes
const KEPT_SHARE = 0.4;
const GOAL_REACH = 24;
// L'étendue entière est atteinte un peu avant la fin du relevé, le temps que la vue la montre
const SURVEY_HASTE = 1.25;

function countExpeditions(state, nation) {
  return state.diplomacy.contingents.filter((c) => c.scout && c.fromId === nation.id).length;
}

/** Cases découvertes autour du but par une troupe ; costMult : prix du paramètre « Expéditions ». */
export function surveyRadius(troops, costMult) {
  return UNIT_SIGHT + EXPEDITION_REACH.step * DMath.log(1 + troops / costMult / EXPEDITION_REACH.men);
}

/** Rayon exploré en ce moment par une expédition : étroit en route, il s'étend pendant le relevé et rétrécit avec les pertes. */
export function scoutReach(c) {
  const { surveyLeft, costMult } = c.scout;
  const full = surveyRadius(c.troops, costMult);
  const route = Math.max(UNIT_SIGHT, full * EXPEDITION_REACH.route);
  if (surveyLeft <= 0) return route;
  return route + (full - route) * Math.min(1, (1 - surveyLeft / SURVEY_SECONDS) * SURVEY_HASTE);
}

/** Distance à vol d'oiseau d'une case à la terre la plus proche d'un pays. */
export function distanceFromLand(state, nation, x, y) {
  const { width } = state.map;
  const owner = state.ownerGrid;
  let best = Infinity;
  for (let ty = nation.minY; ty <= nation.maxY; ty++) {
    const dy2 = (ty - y) * (ty - y);
    if (dy2 >= best) continue;
    for (let tx = nation.minX; tx <= nation.maxX; tx++) {
      if (owner[ty * width + tx] !== nation.id) continue;
      const d2 = (tx - x) * (tx - x) + dy2;
      if (d2 < best) best = d2;
    }
  }
  return Math.sqrt(best);
}

// Hommes engagés pour cette taille, avant le prix du paramètre « Expéditions »
function partySize(nation, size) {
  return Math.max(size.min, nation.troops * size.share);
}

/** Distance maximale du but aux terres du pays, proportionnelle aux hommes qu'il engagerait en ce moment. */
export function expeditionRange(state, nation, size) {
  return SIGHT_RANGE[state.rules.sight] + partySize(nation, size) * EXPEDITION_RANGE;
}

/** État d'une taille d'expédition pour un but à cette distance des terres : { available, ok, cost, radius, meta, reason }. */
export function inspectExpedition(state, nation, sizeId, distance) {
  const costMult = EXPEDITION_COST[state.rules.expeditions];
  const size = EXPEDITIONS.find((e) => e.id === sizeId);
  if (!state.rules.fog || !costMult || !size) return { available: false, ok: false, cost: 0, radius: 0, meta: '', reason: null };
  const cost = Math.round(partySize(nation, size) * costMult);
  const radius = surveyRadius(cost, costMult);
  const refuse = (meta, reason) => ({ available: true, ok: false, cost, radius, meta, reason });
  if (distance > expeditionRange(state, nation, size)) return refuse('Trop loin', 'Trop loin pour si peu d\'hommes');
  if (countExpeditions(state, nation) >= EXPEDITION_MAX) return refuse(`Max ${EXPEDITION_MAX}`, `${EXPEDITION_MAX} expéditions au plus à la fois`);
  if (nation.troops - cost < nation.troops * KEPT_SHARE) return refuse(formatTroops(cost), 'Effectif trop faible pour cette expédition');
  return { available: true, ok: true, cost, radius, meta: formatTroops(cost), reason: null };
}

// Une colonne ne monte pas sur un sommet : elle vise la case praticable la plus proche
function reachableGoal(state, x, y) {
  const { width, height, terrain } = state.map;
  for (let r = 0; r <= GOAL_REACH; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
        if (terrain[ty * width + tx] !== TERRAIN.PEAK) return { x: tx, y: ty };
      }
    }
  }
  return null;
}

export function sendExpedition(state, nation, sizeId, x, y, toast = null) {
  const { width, height } = state.map;
  const check = inspectExpedition(state, nation, sizeId, distanceFromLand(state, nation, x, y));
  if (!check.ok) return { ok: false, reason: check.reason };
  const goal = x < width && y < height ? reachableGoal(state, x, y) : null;
  if (!goal) return { ok: false, reason: 'Lieu inaccessible' };
  const size = EXPEDITIONS.find((e) => e.id === sizeId);
  const start = findContingentOrigin(state, nation, nation, goal.x, goal.y);
  const path = findContingentPath(state, nation, nation, start.x, start.y, goal.x, goal.y);
  nation.troops -= check.cost;
  const column = openColumn(state, { sender: nation, toId: 0, troops: check.cost, start, dest: goal, path });
  // foes : pays qui l'ont déjà attaquée
  column.scout = { costMult: EXPEDITION_COST[state.rules.expeditions], surveyLeft: 0, goal, foes: new Set() };
  if (toast && nation.isPlayer) toast(`${size.label} en route${GAP}${formatTroops(check.cost)}\u00a0hommes`, { logOnly: true });
  return { ok: true };
}

export function startSurvey(c) {
  c.scout.surveyLeft = SURVEY_SECONDS;
}

/** Relevé sur place ; renvoie true quand il est terminé. */
export function advanceSurvey(c, stepDt) {
  const { scout } = c;
  scout.surveyLeft = Math.max(0, scout.surveyLeft - stepDt);
  return scout.surveyLeft === 0;
}

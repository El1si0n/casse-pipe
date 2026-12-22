/**
 * Rôle : Transit des émissaires, de leur escorte et des espions (aller, remise de la demande, retour au pays, rappel au clic), usure du terrain, tempêtes, naufrages et interceptions.
 * Exports : toggleEmissaryCourse, updateEmissaries.
 * Dépendances : config/diplomacy.js, config/intel.js, config/terrain.js, core/format.js, state/diplomacy-store.js, state/intel-store.js, contingent-endpoints.js, contingent-fate.js, contingent-path.js, diplomacy.js, espionage.js, intel.js, sea-hazards.js, seasons.js, truces.js.
 */

import { EMISSARY_ESCORT_LOST, EMISSARY_MAX_AGE, EMISSARY_RISK_PER_TILE, EMISSARY_SPEED, TRUCE_FRONT_RISK } from '../config/diplomacy.js';
import { INTEL_ERROR, SPY_RISK_PER_TILE, SPY_TRANSIT_RISK } from '../config/intel.js';
import { getMarchFactor, getTerrainMeta } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { areAllied, findEmissary, getTruce, hasPendingEmissary, isDiplomaticNation } from '../state/diplomacy-store.js';
import { fileReport } from '../state/intel-store.js';
import { classifyTileHostility, isWaterTile } from './contingent-endpoints.js';
import { findHomeTile } from './contingent-fate.js';
import { findContingentPath } from './contingent-path.js';
import { evaluateAllianceAcceptance, isActivelyAtWar, pushPlayerOffer, resolveAllianceProposal } from './diplomacy.js';
import { completeSpyMission, exposeSpy, spyGoal } from './espionage.js';
import { troopsLabel } from './intel.js';
import { rollSeaPeril, seaSpeedAt, stormLossShare } from './sea-hazards.js';
import { seasonalAttrition, seasonalMarchMult } from './seasons.js';
import { resolveTruceArrival } from './truces.js';

const REPLAN_EVERY = 2.5;
const STALL_WINDOW = 4.0;
const STALL_MIN_MOVE = 2.0;
const STALL_MAX = 3;

function tileIndex(map, x, y) {
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(map.height - 1, Math.floor(y)));
  return ty * map.width + tx;
}

function logFor(ent, toast, msg, opts = { logOnly: true }) {
  if (toast && ent && ent.isPlayer) toast(msg, opts);
}

// Verdict à l'arrivée : le joueur ciblé reçoit la carte de décision, une IA statue sur-le-champ.
function resolveArrival(state, e, from, to, toast) {
  if (e.kind === 'truce') {
    resolveTruceArrival(state, e, from, to, toast);
    return;
  }
  const check = evaluateAllianceAcceptance(state, from, to, false);
  if (check.chance <= 0) {
    logFor(from, toast, check.reason, { icon: 'betrayal', tone: 'danger' });
    return;
  }
  if (to.isPlayer) pushPlayerOffer(state, from, 'alliance', toast);
  else resolveAllianceProposal(state, from, to, toast, false);
}

// Alliance : caduque si signée ou si la guerre éclate. Trêve : caduque si une paix est déjà conclue. Espion : inutile chez un allié.
function isEmissaryObsolete(state, e, from, to) {
  if (!isDiplomaticNation(to) || areAllied(state.diplomacy, from.id, to.id)) return true;
  if (e.kind === 'spy') return false;
  if (e.kind === 'truce') return Boolean(getTruce(state.diplomacy, from.id, to.id, state.elapsedSeconds));
  return isActivelyAtWar(from, to);
}

// Terre visée par le trajet : le pays d'origine au retour, le cœur du pays pour un espion, sinon la terre la plus proche
function goalTile(state, e, from, to) {
  if (e.returning) return findHomeTile(state, from, e.x, e.y);
  return e.kind === 'spy' ? spyGoal(state, to) : findHomeTile(state, to, e.x, e.y);
}

/** Demande remise ou devenue caduque : l'émissaire et son escorte reprennent la route du pays. */
function startEmissaryReturn(state, e, from) {
  e.returning = true;
  e.recalled = false;
  const home = findHomeTile(state, from, e.x, e.y);
  e.targetX = home.x;
  e.targetY = home.y;
  e.path = findContingentPath(state, from, from, e.x, e.y, home.x, home.y);
  e.segIdx = 0;
  e.replanTimer = REPLAN_EVERY;
  e.age = 0;
  e.stallCount = 0;
}

/**
 * Clic de l'envoyeur sur son émissaire : demi-tour avant la remise de la demande, ou reprise de la route
 * si le demi-tour venait d'un clic précédent. Retourne 'return', 'resume' ou null (retour imposé : demande déjà remise).
 */
export function toggleEmissaryCourse(state, e) {
  const from = state.getEntity(e.fromId);
  if (!isDiplomaticNation(from)) return null;
  if (!e.returning) {
    startEmissaryReturn(state, e, from);
    e.recalled = true;
    return 'return';
  }
  const to = state.getEntity(e.toId);
  if (!e.recalled || isEmissaryObsolete(state, e, from, to)) return null;
  const replaced = e.kind === 'spy'
    ? findEmissary(state.diplomacy, from.id, to.id, 'spy')
    : hasPendingEmissary(state.diplomacy, from.id, to.id, e.kind);
  if (replaced) return null;
  e.returning = false;
  const dest = goalTile(state, e, from, to);
  e.recalled = false;
  e.targetX = dest.x;
  e.targetY = dest.y;
  e.path = findContingentPath(state, from, to, e.x, e.y, dest.x, dest.y);
  e.segIdx = 0;
  e.replanTimer = REPLAN_EVERY;
  e.stallCount = 0;
  return 'resume';
}

// Un émissaire reçu à la cour rapporte aussi ce qu'il y a vu (sans effet si les effectifs sont connus de tous)
function returnHome(state, e, from, to, toast) {
  const back = Math.floor(e.troops);
  from.troops = Math.min(from.maxTroops, from.troops + back);
  if (e.kind === 'spy') {
    logFor(from, toast, `Espion rentré · ${formatTroops(back)} hommes`);
    return;
  }
  let seen = '';
  if (state.rules.intel && e.received && isDiplomaticNation(to)) {
    fileReport(state.diplomacy.intel, from.id, to.id, INTEL_ERROR.envoy, state.elapsedSeconds);
    seen = ` · ${to.name} : ${troopsLabel(state, to)} hommes`;
  }
  logFor(from, toast, `Émissaire rentré · escorte de ${formatTroops(back)}${seen}`);
}

// Risque d'interception par tuile traversée en territoire hostile (jamais en mer ni en terre amie).
// Un espion passe mieux inaperçu en route, mais le pays qu'il vise est surveillé.
function tileRisk(state, e, a, b, ownerId) {
  if (e.kind === 'spy' && ownerId === e.toId) return { rate: SPY_RISK_PER_TILE, owner: state.getEntity(ownerId) };
  if (!ownerId || ownerId === a.id || ownerId === b.id) return null;
  const rate = EMISSARY_RISK_PER_TILE[classifyTileHostility(state, a, b, ownerId).level];
  return rate ? { rate: e.kind === 'spy' ? rate * SPY_TRANSIT_RISK : rate, owner: state.getEntity(ownerId) } : null;
}

// Libellé de l'émissaire dans le journal du joueur selon le sens du trajet.
function where(e, to) {
  const who = e.kind === 'spy' ? 'Espion' : 'Émissaire';
  return e.returning ? `${who} sur le chemin du retour` : `${who} vers ${to ? to.name : e.toName}`;
}

/** Périls du tick (front, mer, terrain, territoire hostile) ; renvoie true si l'émissaire est perdu. */
function rollEmissaryPerils(state, e, from, to, idx, water, step, stepDt, toast) {
  const ownerId = state.ownerGrid[idx];
  // La zone des combats tue les émissaires qui la traversent (trêve et espion à l'aller, tous au retour)
  if ((e.kind !== 'alliance' || e.returning) && !water && ownerId === from.id && state.clashGrid[idx] !== 0
    && state.rng() < 1 - Math.pow(1 - TRUCE_FRONT_RISK, step)) {
    logFor(from, toast, `${where(e, to)} tombé sur le front`, { icon: 'betrayal', tone: 'danger' });
    return true;
  }
  if (water) {
    const peril = rollSeaPeril(state, e.x, e.y, step);
    if (peril === 'storm') e.troops -= Math.max(1, Math.floor(e.troops * stormLossShare(state)));
    if (peril === 'wreck' || e.troops < EMISSARY_ESCORT_LOST) {
      logFor(from, toast, `${where(e, to)} perdu en mer`, { icon: 'ship', tone: 'danger' });
      return true;
    }
    return false;
  }
  // Usure des biomes hostiles sur l'escorte, comme pour un contingent
  const wear = getTerrainMeta(state.map.terrain[idx]).attrition + seasonalAttrition(state, idx);
  if (wear > 0) {
    e.troops -= e.troops * wear * stepDt;
    if (e.troops < EMISSARY_ESCORT_LOST) {
      logFor(from, toast, `${where(e, to)} épuisé par le terrain`, { icon: 'troops', tone: 'danger' });
      return true;
    }
  }
  const risk = tileRisk(state, e, from, e.returning ? from : to, ownerId);
  if (risk && state.rng() < 1 - Math.pow(1 - risk.rate, step)) {
    if (e.kind === 'spy' && risk.owner) {
      exposeSpy(state, e, from, risk.owner, toast);
      return true;
    }
    logFor(from, toast, `${where(e, to)} intercepté${risk.owner ? ` par ${risk.owner.name}` : ''}`, { icon: 'betrayal', tone: 'danger' });
    return true;
  }
  return false;
}

// Blocage prolongé : renvoie true quand l'émissaire n'avance plus depuis STALL_MAX fenêtres.
function isStalled(e, stepDt) {
  e.stallT += stepDt;
  if (e.stallT < STALL_WINDOW) return false;
  e.stallCount = Math.hypot(e.x - e.stallX, e.y - e.stallY) >= STALL_MIN_MOVE ? 0 : e.stallCount + 1;
  e.stallT = 0;
  e.stallX = e.x;
  e.stallY = e.y;
  return e.stallCount >= STALL_MAX;
}

function moveEmissary(state, e, from, to, step, stepDt) {
  e.replanTimer -= stepDt;
  if (e.replanTimer <= 0) {
    e.replanTimer = REPLAN_EVERY;
    const next = goalTile(state, e, from, to);
    if (Math.hypot(next.x - e.targetX, next.y - e.targetY) > 14) {
      e.targetX = next.x;
      e.targetY = next.y;
      e.path = findContingentPath(state, from, e.returning ? from : to, e.x, e.y, next.x, next.y);
      e.segIdx = 0;
    }
  }
  while (e.path && e.segIdx < e.path.length - 2) {
    const wpCheck = e.path[e.segIdx + 1];
    if (Math.hypot(wpCheck.x - e.x, wpCheck.y - e.y) <= Math.max(1.4, step)) e.segIdx++;
    else break;
  }
  const wp = (e.path && e.path[e.segIdx + 1]) || { x: e.targetX, y: e.targetY };
  const dx = wp.x - e.x;
  const dy = wp.y - e.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.001) { e.dirX = dx / dist; e.dirY = dy / dist; }
  e.x = Math.max(0, Math.min(state.map.width - 1, e.x + e.dirX * step));
  e.y = Math.max(0, Math.min(state.map.height - 1, e.y + e.dirY * step));
  e.phase += step * 0.9;
}

export function updateEmissaries(state, stepDt, toast = null) {
  const dip = state.diplomacy;
  if (!dip || dip.emissaries.length === 0 || !state.map) return;
  const { terrain } = state.map;

  for (let i = dip.emissaries.length - 1; i >= 0; i--) {
    const e = dip.emissaries[i];
    const from = state.getEntity(e.fromId);
    const to = state.getEntity(e.toId);
    // Pays d'origine disparu : plus personne à qui rendre compte, l'escorte se disperse
    if (!isDiplomaticNation(from)) {
      dip.emissaries.splice(i, 1);
      continue;
    }
    if (!e.returning && isEmissaryObsolete(state, e, from, to)) {
      startEmissaryReturn(state, e, from);
      if (isDiplomaticNation(to)) {
        if (e.kind === 'spy') logFor(from, toast, `Espion chez ${to.name} rappelé : l’alliance le rend inutile`);
        else logFor(from, toast, `${e.kind === 'truce' ? 'Demande de trêve' : 'Demande d’alliance'} à ${to.name} annulée : l’émissaire rentre`);
      }
    }

    e.age += stepDt;
    const idx = tileIndex(state.map, e.x, e.y);
    const tid = terrain[idx];
    const water = isWaterTile(tid);
    e.sea = water;
    const ownerId = state.ownerGrid[idx];

    const speed = EMISSARY_SPEED * (water ? seaSpeedAt(state.map, e.x, e.y) : (0.55 + 0.45 * getMarchFactor(tid)) * seasonalMarchMult(state, idx));
    const step = speed * stepDt;
    const toGoal = Math.hypot(e.targetX - e.x, e.targetY - e.y);

    if (rollEmissaryPerils(state, e, from, to, idx, water, step, stepDt, toast)) {
      dip.emissaries.splice(i, 1);
      continue;
    }

    const stalled = isStalled(e, stepDt);
    if (e.returning) {
      // Retour : arrivé en terre natale, ou trajet trop long / bloqué (l'escorte rentre par ses propres moyens)
      if ((!water && ownerId === from.id) || toGoal <= step + 1.5 || e.age >= EMISSARY_MAX_AGE || stalled) {
        dip.emissaries.splice(i, 1);
        returnHome(state, e, from, to, toast);
        continue;
      }
    } else if (e.kind === 'spy') {
      // L'espion doit gagner le cœur du pays ; égaré ou bloqué, il rentre
      if (toGoal <= step + 1.5) {
        dip.emissaries.splice(i, 1);
        completeSpyMission(state, from, to, toast);
        continue;
      }
      if (e.age >= EMISSARY_MAX_AGE || stalled) startEmissaryReturn(state, e, from);
    } else if ((!water && ownerId === to.id) || toGoal <= step + 1.5 || e.age >= EMISSARY_MAX_AGE || stalled) {
      resolveArrival(state, e, from, to, toast);
      e.received = true;
      startEmissaryReturn(state, e, from);
      continue;
    }

    moveEmissary(state, e, from, to, step, stepDt);
  }
}

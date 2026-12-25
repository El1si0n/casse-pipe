/**
 * Rôle : Envoi des contingents alliés ; suivi de route A* pondérée et transit (terre/mer, usure des biomes, attrition diplomatique, tempêtes et naufrages) des contingents et des expéditions.
 * Exports : countActiveContingents, getContingentAt, inspectReinforceTarget, sendContingent, updateContingents.
 * Dépendances : config/diplomacy.js, config/terrain.js, core/format.js, french.js, state/diplomacy-store.js, contingent-endpoints.js, contingent-path.js, contingent-fate.js, expeditions.js, sea-hazards.js, seasons.js, ships.js, det-math.js.
 */

import {
  CONTINGENT_SPEED, MAX_CONTINGENTS_PER_ENTITY,
  MIN_REINFORCE_TROOPS, REINFORCE_COOLDOWN, REINFORCE_EFFICIENCY,
} from '../config/diplomacy.js';
import { getMarchFactor, getTerrainMeta } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { formatTroops, GAP } from '../core/format.js';
import { theName, toName } from '../core/french.js';
import { adjustRelation, areAllied, dirKey, isDiplomaticNation } from '../state/diplomacy-store.js';
import {
  classifyTileHostility,
  findAimedPocket,
  findContingentDestination,
  isWaterTile,
} from './contingent-endpoints.js';
import {
  deliverContingent, deliverHome, describeColumn, findHomeTile, openColumn, resolveContingentActors, startContingentReturn, trackContingentStall,
} from './contingent-fate.js';
import { findContingentOrigin, findContingentPath } from './contingent-path.js';
import { advanceSurvey, startSurvey } from './expeditions.js';
import { rollSeaPeril, seaSpeedAt, stormLossShare } from './sea-hazards.js';
import { seasonalAttrition, seasonalMarchMult } from './seasons.js';
import { computeShipSpeed } from './ships.js';

function computeContingentLandSpeed(troops) {
  const load = DMath.log10(Math.max(MIN_REINFORCE_TROOPS, troops || MIN_REINFORCE_TROOPS) / MIN_REINFORCE_TROOPS);
  return Math.max(5.2, CONTINGENT_SPEED * (1.22 - load * 0.22));
}

// Tempête ou naufrage d'un contingent embarqué ; renvoie true s'il est perdu
function applyContingentPeril(state, c, sender, receiver, peril, toast) {
  const lost = peril === 'wreck' ? c.troops : Math.max(1, Math.floor(c.troops * stormLossShare(state)));
  c.troops -= lost;
  const gone = peril === 'wreck' || c.troops < 20;
  if (toast && (sender.isPlayer || receiver.isPlayer)) {
    if (gone) toast(`${describeColumn(state, c, 'perdu')} en mer`, { icon: 'ship', tone: 'danger', important: true });
    else toast(`${describeColumn(state, c)} : une tempête emporte ${formatTroops(lost)} hommes`, { logOnly: true });
  }
  return gone;
}

function computeCoastPause(troops, isEmbark) {
  const load = DMath.log10(Math.max(MIN_REINFORCE_TROOPS, troops || MIN_REINFORCE_TROOPS) / MIN_REINFORCE_TROOPS);
  return isEmbark ? Math.min(1.45, 0.68 + load * 0.24) : Math.min(1.15, 0.52 + load * 0.2);
}

function sampleTerrain(state, x, y) {
  const { width, height, terrain } = state.map;
  return terrain[Math.max(0, Math.min(height - 1, Math.floor(y))) * width + Math.max(0, Math.min(width - 1, Math.floor(x)))];
}

function pathAheadThreatened(state, c, sender, receiver) {
  if (!c.path || c.path.length < 2) return false;
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const end = Math.min(c.path.length - 1, c.segIdx + 3);
  for (let i = c.segIdx + 1; i <= end; i++) {
    const pt = c.path[i];
    const idx = Math.max(0, Math.min(height - 1, Math.round(pt.y))) * width + Math.max(0, Math.min(width - 1, Math.round(pt.x)));
    if (isWaterTile(terrain[idx])) continue;
    if (classifyTileHostility(state, sender, receiver, owner[idx]).pathMult >= 8.0) return true;
  }
  return false;
}

export function countActiveContingents(dip, senderId) {
  let count = 0;
  for (let i = 0; i < dip.contingents.length; i++) {
    if (dip.contingents[i].fromId === senderId && !dip.contingents[i].scout) count++;
  }
  return count;
}

export function getContingentAt(state, wx, wy, maxDist = 3.2) {
  const list = state.diplomacy ? state.diplomacy.contingents : null;
  if (!list || list.length === 0) return null;
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const d2 = DMath.sq(c.x - wx) + DMath.sq(c.y - wy);
    if (d2 <= bestD2) { bestD2 = d2; best = c; }
  }
  return best;
}

export function inspectReinforceTarget(state, sender, target, ratio = state.attackRatio, aim = null) {
  if (!isDiplomaticNation(sender) || !isDiplomaticNation(target) || sender.id === target.id) {
    return { ok: false, shortReason: 'Indisponible' };
  }
  const dip = state.diplomacy;
  if (!areAllied(dip, sender.id, target.id)) return { ok: false, shortReason: 'Non allié' };
  const now = state.elapsedSeconds;
  const cdUntil = dip.aidCooldowns.get(dirKey(sender.id, target.id)) || 0;
  if (cdUntil > now) return { ok: false, shortReason: `Attente ${Math.ceil(cdUntil - now)}s` };
  if (countActiveContingents(dip, sender.id) >= MAX_CONTINGENTS_PER_ENTITY) {
    return { ok: false, shortReason: `Max ${MAX_CONTINGENTS_PER_ENTITY}` };
  }
  const garrison = findAimedPocket(state, target, aim) || target;
  if (garrison.maxTroops > 0 && garrison.troops >= garrison.maxTroops * 0.96) {
    return { ok: false, shortReason: 'Effectif plein' };
  }
  const budget = Math.floor(sender.troops * ratio);
  if (budget < MIN_REINFORCE_TROOPS) return { ok: false, shortReason: `${MIN_REINFORCE_TROOPS} min` };
  return { ok: true, budget, delivered: Math.floor(budget * REINFORCE_EFFICIENCY) };
}

/** aim : case { x, y } visée chez l'allié ; dans une poche encerclée, c'est elle qui reçoit les renforts. */
export function sendContingent(state, sender, target, ratio, toast = null, aim = null) {
  const check = inspectReinforceTarget(state, sender, target, ratio, aim);
  if (!check.ok) {
    if (sender && sender.isPlayer && toast && check.shortReason) {
      toast(`Contingent impossible${GAP}${check.shortReason}`, { tone: 'warning', feedback: true });
    }
    return check;
  }

  const dip = state.diplomacy;
  const budget = check.budget;
  sender.troops -= budget;
  dip.aidCooldowns.set(dirKey(sender.id, target.id), state.elapsedSeconds + REINFORCE_COOLDOWN);

  const roughDest = findContingentDestination(state, target, sender.labelX || sender.centerX, sender.labelY || sender.centerY, aim);
  const start = findContingentOrigin(state, sender, target, roughDest.x, roughDest.y);
  const dest = findContingentDestination(state, target, start.x, start.y, aim);
  const path = findContingentPath(state, sender, target, start.x, start.y, dest.x, dest.y);
  openColumn(state, { sender, toId: target.id, troops: budget, start, dest, path, aim });

  // Seul l'envoyeur est informé au départ : popup, relations et bilan n'arrivent qu'à la livraison.
  if (toast && sender.isPlayer) {
    toast(`Contingent envoyé ${toName(target)}${GAP}${formatTroops(budget)}`, { logOnly: true });
  }
  return { ok: true, budget };
}

/**
 * Un pas à terre : usure du terrain et tirs du pays traversé, s'il est hostile. Renvoie la vitesse de la colonne, ou 0 si elle est anéantie.
 * sender/receiver : paire utilisée pour l'hostilité du terrain.
 */
function crossLand(state, c, sender, receiver, stepDt, toast) {
  const { width, height } = state.map;
  const curTid = sampleTerrain(state, c.x, c.y);
  const tx = Math.max(0, Math.min(width - 1, Math.floor(c.x)));
  const ty = Math.max(0, Math.min(height - 1, Math.floor(c.y)));
  const tileIdx = ty * width + tx;
  let speed = computeContingentLandSpeed(c.troops) * getMarchFactor(curTid) * seasonalMarchMult(state, tileIdx);
  // Usure des biomes hostiles (désert, glacier, marais...) aggravée par l'hiver ou la saison sèche
  const wear = getTerrainMeta(curTid).attrition + seasonalAttrition(state, tileIdx);
  if (wear > 0) c.troops = Math.max(0, c.troops - c.troops * wear * stepDt);
  const tileOwnerId = state.ownerGrid[tileIdx];
  const host = classifyTileHostility(state, sender, receiver, tileOwnerId);
  speed *= host.speedMult;

  if (host.relPenalty && tileOwnerId && !c.violatedIds.has(tileOwnerId)) {
    c.violatedIds.add(tileOwnerId);
    adjustRelation(state.diplomacy, sender.id, tileOwnerId, -4);
    if (receiver.id !== sender.id) adjustRelation(state.diplomacy, receiver.id, tileOwnerId, -2);
  }

  const isWatched = toast && (sender.isPlayer || receiver.isPlayer);
  if (host.dpsRate > 0) {
    const sizeExposure = Math.max(0.75, Math.min(1.32, 0.78 + DMath.log10(Math.max(1, c.troops / MIN_REINFORCE_TROOPS)) * 0.24));
    c.troops = Math.max(0, c.troops - Math.max(host.flatDps, c.troops * host.dpsRate) * sizeExposure * stepDt);
    c.underFire = 0.45;
    if (host.pathMult >= 8.0 && c.replanTimer > 0.35) c.replanTimer = 0.25;
    if (c.scout && !c.scout.foes.has(tileOwnerId)) {
      c.scout.foes.add(tileOwnerId);
      if (isWatched) {
        toast(`${describeColumn(state, c, 'attaqué')} par ${theName(state.getEntity(tileOwnerId))}`, {
          icon: 'troops',
          tone: 'warning',
          focus: { entityId: tileOwnerId, x: c.x, y: c.y },
          logOnly: c.scout.foes.size > 1, // une seule dépêche par expédition, la suite au journal
        });
      }
    }
    if (c.troops < 20) {
      if (isWatched) toast(`${describeColumn(state, c, 'décimé')} en zone hostile`, { icon: 'troops', tone: 'danger', important: true });
      return 0;
    }
  }
  if (wear > 0 && c.troops < 20) {
    if (isWatched) toast(`${describeColumn(state, c, 'épuisé')} par le terrain`, { icon: 'troops', tone: 'danger', important: true });
    return 0;
  }
  return speed;
}

export function updateContingents(state, stepDt, toast = null) {
  const dip = state.diplomacy;
  if (!dip || dip.contingents.length === 0 || !state.map) return;
  const { width, height } = state.map;

  for (let i = dip.contingents.length - 1; i >= 0; i--) {
    const c = dip.contingents[i];
    const actors = resolveContingentActors(state, c, toast);
    if (!actors) {
      dip.contingents.splice(i, 1);
      continue;
    }
    // sender/receiver : paire utilisée pour l'hostilité du terrain ; dest : pays où le contingent se rend.
    const sender = actors.a;
    const receiver = actors.b;
    const dest = actors.dest;

    c.underFire = Math.max(0, c.underFire - stepDt);
    c.firePhase = (c.firePhase || 0) + stepDt;

    if (c.mode === 'embarking' || c.mode === 'disembarking') {
      c.pauseTimer -= stepDt;
      const progress = 1 - Math.max(0, c.pauseTimer) / Math.max(0.1, c.pauseTotal);
      c.gather = c.mode === 'embarking' ? Math.min(1, progress * 1.15) : Math.max(0, 1 - progress * 0.35);
      if (c.pauseTimer <= 0) {
        const nextMode = c.mode === 'embarking' ? 'sea' : 'land';
        c.mode = nextMode;
        c.gather = nextMode === 'land' ? 0.85 : 0;
        if (nextMode === 'sea') {
          const bx = c.x, by = c.y;
          for (let k = 1; k <= 3; k++) {
            c.x = Math.max(0, Math.min(width - 1, bx + c.dirX * (k * 0.85)));
            c.y = Math.max(0, Math.min(height - 1, by + c.dirY * (k * 0.85)));
            if (isWaterTile(sampleTerrain(state, c.x, c.y))) break;
          }
        }
      }
      continue;
    }

    if (c.mode === 'land' && c.gather > 0) c.gather = Math.max(0, c.gather - stepDt * 1.35);

    if (c.scout && c.scout.surveyLeft > 0) {
      // Halte au but : l'expédition reste exposée au pays où elle se trouve
      if (c.mode === 'land' && crossLand(state, c, sender, receiver, stepDt, toast) === 0) dip.contingents.splice(i, 1);
      else if (advanceSurvey(c, stepDt)) startContingentReturn(state, c, sender, toast, 'Expédition : relevé terminé, retour au pays');
      continue;
    }

    const stall = trackContingentStall(c, stepDt);
    if (stall === 'return' && !c.orphan) {
      startContingentReturn(state, c, sender, toast, `${describeColumn(state, c, 'bloqué')} : demi-tour`);
      continue;
    }
    if (stall !== 'ok') {
      dip.contingents.splice(i, 1);
      deliverHome(c, sender, toast);
      continue;
    }

    c.replanTimer -= stepDt;
    if (c.replanTimer <= 0) {
      c.replanTimer = 1.6;
      const nextDest = c.returning ? findHomeTile(state, dest, c.x, c.y)
        : c.scout ? c.scout.goal
          : findContingentDestination(state, dest, c.x, c.y, c.aim);
      const moved = DMath.hypot(nextDest.x - c.targetX, nextDest.y - c.targetY);
      if (moved > 14 || c.iceReplan || pathAheadThreatened(state, c, sender, receiver)) {
        c.iceReplan = false;
        c.targetX = nextDest.x; c.targetY = nextDest.y;
        c.path = findContingentPath(state, sender, receiver, c.x, c.y, c.targetX, c.targetY);
        c.segIdx = 0;
      }
    }

    const curTid = sampleTerrain(state, c.x, c.y);
    let speed;
    if (c.mode === 'sea') {
      speed = computeShipSpeed(c.troops) * seaSpeedAt(state.map, c.x, c.y);
    } else {
      speed = crossLand(state, c, sender, receiver, stepDt, toast);
      if (speed === 0) {
        dip.contingents.splice(i, 1);
        continue;
      }
    }

    const step = speed * stepDt;
    const finalDist = DMath.hypot(c.targetX - c.x, c.targetY - c.y);
    const atLastSeg = !c.path || c.segIdx >= c.path.length - 1;
    // Seuil serré : la colonne doit atteindre visuellement la ligne de front avant de disparaître
    if (c.scout && !c.returning && finalDist <= step + 0.9) {
      startSurvey(c);
      continue;
    }
    if ((finalDist <= step + 0.9 && (c.mode === 'land' || !isWaterTile(curTid))) || (atLastSeg && finalDist <= 1.6)) {
      dip.contingents.splice(i, 1);
      if (c.returning) {
        deliverHome(c, dest, toast);
        continue;
      }
      if (deliverContingent(state, c, dest, toast)) dip.contingents.splice(i, 0, c);
      continue;
    }

    while (c.path && c.segIdx < c.path.length - 2) {
      const wpCheck = c.path[c.segIdx + 1];
      if (DMath.hypot(wpCheck.x - c.x, wpCheck.y - c.y) <= Math.max(1.4, step)) c.segIdx++;
      else break;
    }
    const wp = (c.path && c.path[c.segIdx + 1]) || { x: c.targetX, y: c.targetY };
    const dx = wp.x - c.x, dy = wp.y - c.y;
    const dist = DMath.hypot(dx, dy);
    if (dist > 0.001) { c.dirX = dx / dist; c.dirY = dy / dist; }

    const nx = Math.max(0, Math.min(width - 1, c.x + c.dirX * step));
    const ny = Math.max(0, Math.min(height - 1, c.y + c.dirY * step));
    const nextWater = isWaterTile(sampleTerrain(state, nx, ny));

    if (c.mode === 'land' && nextWater) {
      c.mode = 'embarking';
      c.pauseTimer = c.pauseTotal = computeCoastPause(c.troops, true);
      continue;
    }
    if (c.mode === 'sea' && !nextWater) {
      const inX = Math.max(0, Math.min(width - 1, nx + c.dirX * 0.9));
      const inY = Math.max(0, Math.min(height - 1, ny + c.dirY * 0.9));
      const inland = !isWaterTile(sampleTerrain(state, inX, inY));
      c.x = inland ? inX : nx; c.y = inland ? inY : ny;
      c.mode = 'disembarking';
      c.pauseTimer = c.pauseTotal = computeCoastPause(c.troops, false);
      c.gather = 1;
      continue;
    }

    c.x = nx; c.y = ny; c.phase += step * 0.9;
    if (c.mode === 'sea') {
      const peril = rollSeaPeril(state, c.x, c.y, step);
      if (peril && applyContingentPeril(state, c, sender, receiver, peril, toast)) dip.contingents.splice(i, 1);
    }
  }
}

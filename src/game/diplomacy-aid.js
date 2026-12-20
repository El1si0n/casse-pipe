/**
 * Rôle : Envoi, suivi de route A* pondérée, transit (terre/mer, attrition diplomatique) et livraison des contingents alliés.
 * Exports : countActiveContingents, getContingentAt, inspectReinforceTarget, sendContingent, updateContingents.
 * Dépendances : config/diplomacy.js, config/terrain.js, core/format.js, state/diplomacy-store.js, contingent-endpoints.js, contingent-path.js, ships.js.
 */

import {
  AI_REINFORCE_COOLDOWN, CONTINGENT_SPEED, MAX_CONTINGENTS_PER_ENTITY,
  MIN_REINFORCE_TROOPS, REINFORCE_COOLDOWN, REINFORCE_EFFICIENCY,
} from '../config/diplomacy.js';
import { TERRAIN } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { adjustRelation, areAllied, dirKey, isDiplomaticNation } from '../state/diplomacy-store.js';
import {
  classifyTileHostility,
  findContingentDeparture,
  findContingentDestination,
  isWaterTile,
} from './contingent-endpoints.js';
import { findContingentPath } from './contingent-path.js';
import { computeShipSpeed } from './ships.js';

function getTerrainSpeedFactor(tid) {
  return tid === TERRAIN.VALLEY ? 0.82 : tid === TERRAIN.HIGHLANDS ? 0.62
    : tid === TERRAIN.RIVER ? 0.52 : tid === TERRAIN.MOUNTAIN ? 0.38
    : tid === TERRAIN.PEAK ? 0.26 : 1.0;
}

function computeContingentLandSpeed(troops) {
  const load = Math.log10(Math.max(MIN_REINFORCE_TROOPS, troops || MIN_REINFORCE_TROOPS) / MIN_REINFORCE_TROOPS);
  return Math.max(5.2, CONTINGENT_SPEED * (1.22 - load * 0.22));
}

function computeCoastPause(troops, isEmbark) {
  const load = Math.log10(Math.max(MIN_REINFORCE_TROOPS, troops || MIN_REINFORCE_TROOPS) / MIN_REINFORCE_TROOPS);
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
    if (dip.contingents[i].fromId === senderId) count++;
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
    const d2 = (c.x - wx) ** 2 + (c.y - wy) ** 2;
    if (d2 <= bestD2) { bestD2 = d2; best = c; }
  }
  return best;
}

export function inspectReinforceTarget(state, sender, target, ratio = state.attackRatio) {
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
  if (target.maxTroops > 0 && target.troops >= target.maxTroops * 0.96) {
    return { ok: false, shortReason: 'Effectif plein' };
  }
  const budget = Math.floor(sender.troops * ratio);
  if (budget < MIN_REINFORCE_TROOPS) return { ok: false, shortReason: `${MIN_REINFORCE_TROOPS} min` };
  return { ok: true, budget, delivered: Math.floor(budget * REINFORCE_EFFICIENCY) };
}

export function sendContingent(state, sender, target, ratio, toast = null) {
  const check = inspectReinforceTarget(state, sender, target, ratio);
  if (!check.ok) {
    if (sender && sender.isPlayer && toast && check.shortReason) {
      toast(`Contingent impossible · ${check.shortReason}`, { icon: 'warning', tone: 'warning' });
    }
    return check;
  }

  const dip = state.diplomacy;
  const budget = check.budget;
  sender.troops -= budget;
  dip.aidCooldowns.set(dirKey(sender.id, target.id), state.elapsedSeconds + (sender.isPlayer ? REINFORCE_COOLDOWN : AI_REINFORCE_COOLDOWN));

  const roughDest = findContingentDestination(state, target, sender.labelX || sender.centerX, sender.labelY || sender.centerY);
  const start = findContingentDeparture(state, sender, target, roughDest.x, roughDest.y);
  const dest = findContingentDestination(state, target, start.x, start.y);
  const path = findContingentPath(state, sender, target, start.x, start.y, dest.x, dest.y);
  const nextPt = path[1] || dest;
  const dist = Math.max(1, Math.hypot(nextPt.x - start.x, nextPt.y - start.y));

  dip.contingents.push({
    id: dip._nextContingentId++, fromId: sender.id, toId: target.id,
    fromName: sender.name, toName: target.name, palette: sender.palette,
    troops: budget, startX: start.x, startY: start.y, x: start.x, y: start.y,
    targetX: dest.x, targetY: dest.y, path, segIdx: 0,
    dirX: (nextPt.x - start.x) / dist, dirY: (nextPt.y - start.y) / dist,
    mode: isWaterTile(sampleTerrain(state, start.x, start.y)) ? 'sea' : 'land',
    pauseTimer: 0, pauseTotal: 1, gather: 0, phase: 0,
    replanTimer: 1.6, underFire: 0, firePhase: 0, violatedIds: new Set(),
  });

  if (toast) {
    if (sender.isPlayer) {
      toast(`Contingent envoyé à ${target.name} · ${formatTroops(budget)}`, { icon: 'troops', tone: 'neutral' });
    } else if (target.isPlayer) {
      toast(`${sender.name} vous envoie un contingent · ${formatTroops(budget)}`, { icon: 'troops', tone: 'success' });
    }
  }
  return { ok: true, budget };
}

export function updateContingents(state, stepDt, toast = null) {
  const dip = state.diplomacy;
  if (!dip || dip.contingents.length === 0 || !state.map) return;
  const { width, height } = state.map;

  for (let i = dip.contingents.length - 1; i >= 0; i--) {
    const c = dip.contingents[i];
    const sender = state.getEntity(c.fromId);
    const receiver = state.getEntity(c.toId);

    if (!isDiplomaticNation(receiver) || !isDiplomaticNation(sender) || !areAllied(dip, c.fromId, c.toId)) {
      if (sender && sender.alive) sender.troops = Math.min(sender.maxTroops, sender.troops + Math.floor(c.troops * 0.85));
      dip.contingents.splice(i, 1);
      continue;
    }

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

    c.replanTimer -= stepDt;
    if (c.replanTimer <= 0) {
      c.replanTimer = 1.6;
      const nextDest = findContingentDestination(state, receiver, c.x, c.y);
      const moved = Math.hypot(nextDest.x - c.targetX, nextDest.y - c.targetY);
      if (moved > 14 || pathAheadThreatened(state, c, sender, receiver)) {
        c.targetX = nextDest.x; c.targetY = nextDest.y;
        c.path = findContingentPath(state, sender, receiver, c.x, c.y, c.targetX, c.targetY);
        c.segIdx = 0;
      }
    }

    const curTid = sampleTerrain(state, c.x, c.y);
    let speed;
    if (c.mode === 'sea') {
      speed = computeShipSpeed(c.troops);
    } else {
      speed = computeContingentLandSpeed(c.troops) * getTerrainSpeedFactor(curTid);
      const tx = Math.max(0, Math.min(width - 1, Math.floor(c.x)));
      const ty = Math.max(0, Math.min(height - 1, Math.floor(c.y)));
      const tileOwnerId = state.ownerGrid[ty * width + tx];
      const host = classifyTileHostility(state, sender, receiver, tileOwnerId);
      speed *= host.speedMult;

      if (host.relPenalty && tileOwnerId && !c.violatedIds.has(tileOwnerId)) {
        c.violatedIds.add(tileOwnerId);
        adjustRelation(dip, sender.id, tileOwnerId, -4);
        adjustRelation(dip, receiver.id, tileOwnerId, -2);
      }

      if (host.dpsRate > 0) {
        const sizeExposure = Math.max(0.75, Math.min(1.32, 0.78 + Math.log10(Math.max(1, c.troops / MIN_REINFORCE_TROOPS)) * 0.24));
        c.troops = Math.max(0, c.troops - Math.max(host.flatDps, c.troops * host.dpsRate) * sizeExposure * stepDt);
        c.underFire = 0.45;
        if (host.pathMult >= 8.0 && c.replanTimer > 0.35) c.replanTimer = 0.25;
        if (c.troops < 20) {
          dip.contingents.splice(i, 1);
          if (toast && (sender.isPlayer || receiver.isPlayer)) {
            toast(`Contingent vers ${receiver.name} décimé en zone hostile`, { icon: 'troops', tone: 'danger' });
          }
          continue;
        }
      }
    }

    const step = speed * stepDt;
    const finalDist = Math.hypot(c.targetX - c.x, c.targetY - c.y);
    const atLastSeg = !c.path || c.segIdx >= c.path.length - 1;
    if ((finalDist <= step + 2.8 && (c.mode === 'land' || !isWaterTile(curTid))) || (atLastSeg && finalDist <= 4.2)) {
      dip.contingents.splice(i, 1);
      const net = Math.floor(c.troops * REINFORCE_EFFICIENCY);
      const delivered = Math.min(net, Math.max(0, receiver.maxTroops - receiver.troops));
      const excess = net - delivered;
      receiver.troops += delivered;
      if (excess > 10 && sender.alive) sender.troops = Math.min(sender.maxTroops, sender.troops + excess);
      if (delivered >= 40) {
        const rescueMult = receiver.incomingFrom.size > 0 ? 1.35 : 1.0;
        const relGain = Math.min(28, Math.max(4, (4 + (delivered / Math.max(300, receiver.maxTroops)) * 52) * rescueMult));
        adjustRelation(dip, sender.id, receiver.id, relGain);
        if (toast && receiver.isPlayer) {
          toast(`+${formatTroops(delivered)} renforts reçus de ${sender.name}`, { icon: 'troops', tone: 'success' });
        }
      }
      continue;
    }

    while (c.path && c.segIdx < c.path.length - 2) {
      const wpCheck = c.path[c.segIdx + 1];
      if (Math.hypot(wpCheck.x - c.x, wpCheck.y - c.y) <= Math.max(1.4, step)) c.segIdx++;
      else break;
    }
    const wp = (c.path && c.path[c.segIdx + 1]) || { x: c.targetX, y: c.targetY };
    const dx = wp.x - c.x, dy = wp.y - c.y;
    const dist = Math.hypot(dx, dy);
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
  }
}

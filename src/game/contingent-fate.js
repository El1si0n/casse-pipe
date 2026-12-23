/**
 * Rôle : Cycle de vie des contingents (livraison, demi-tour visible, nation disparue, alliance rompue, blocage, rappel).
 * Exports : resolveContingentActors, startContingentReturn, trackContingentStall, findHomeTile, toggleContingentCourse, deliverContingent, deliverHome.
 * Dépendances : config/diplomacy.js, core/format.js, state/diplomacy-store.js, contingent-endpoints.js, contingent-path.js, match-report.js, det-math.js.
 */

import { REINFORCE_EFFICIENCY } from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { formatTroops } from '../core/format.js';
import { adjustRelation, areAllied, isDiplomaticNation } from '../state/diplomacy-store.js';
import { findContingentDestination, isWaterTile } from './contingent-endpoints.js';
import { findContingentPath } from './contingent-path.js';
import { recordContingent } from './match-report.js';

const STALL_WINDOW = 4.0;
const STALL_MIN_MOVE = 2.0;
const STALL_MAX = 3;

function logFor(c, ent, toast, msg) {
  if (toast && ent && ent.isPlayer) toast(msg, { logOnly: true });
}

/** Case de terre possédée par ent la plus proche de (x, y) : point de retour au plus court. */
export function findHomeTile(state, ent, x, y) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
  for (let r = 0; r <= 24; r++) {
    let best = null;
    let bestD2 = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      const ty = cy + dy;
      if (ty < 0 || ty >= height) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = cx + dx;
        if (tx < 0 || tx >= width) continue;
        const idx = ty * width + tx;
        if (owner[idx] !== ent.id || isWaterTile(terrain[idx])) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = { x: tx, y: ty }; }
      }
    }
    if (best) return best;
  }

  const minX = Math.max(0, ent.minX), maxX = Math.min(width - 1, ent.maxX);
  const minY = Math.max(0, ent.minY), maxY = Math.min(height - 1, ent.maxY);
  const step = Math.max(1, Math.floor(Math.max(maxX - minX, maxY - minY) / 64));
  let best = null;
  let bestD2 = Infinity;
  for (let ty = minY; ty <= maxY; ty += step) {
    for (let tx = minX; tx <= maxX; tx += step) {
      const idx = ty * width + tx;
      if (owner[idx] !== ent.id || isWaterTile(terrain[idx])) continue;
      const d2 = DMath.sq(tx - x) + DMath.sq(ty - y);
      if (d2 < bestD2) { bestD2 = d2; best = { x: tx, y: ty }; }
    }
  }
  return best || { x: ent.labelX || ent.centerX, y: ent.labelY || ent.centerY };
}

/** Demi-tour : le contingent repart vers la terre de son pays la plus proche, sans perte d'efficacité. */
export function startContingentReturn(state, c, sender, toast, reason = null) {
  c.returning = true;
  c.recalled = false;
  c.orphan = false;
  const home = findHomeTile(state, sender, c.x, c.y);
  c.targetX = home.x;
  c.targetY = home.y;
  c.path = findContingentPath(state, sender, sender, c.x, c.y, home.x, home.y);
  c.segIdx = 0;
  c.replanTimer = 1.6;
  c.stallCount = 0;
  if (reason) logFor(c, sender, toast, reason);
}

/**
 * Détermine qui conduit le contingent ce tick : { a, b, dest } pour l'hostilité (a, b) et la destination,
 * ou null s'il doit disparaître. Gère alliance rompue, destinataire disparu et envoyeur éliminé.
 */
export function resolveContingentActors(state, c, toast) {
  const sender = state.getEntity(c.fromId);
  const receiver = state.getEntity(c.toId);
  const senderOk = isDiplomaticNation(sender);
  const receiverOk = isDiplomaticNation(receiver);

  if (c.returning) return senderOk ? { a: sender, b: sender, dest: sender } : null;

  if (c.orphan) return receiverOk ? { a: receiver, b: receiver, dest: receiver } : null;

  if (!senderOk) {
    // Dernière armée d'un pays disparu : elle poursuit sa route et rejoint l'allié.
    if (!receiverOk) return null;
    c.orphan = true;
    logFor(c, receiver, toast, `Le contingent de ${c.fromName} poursuit sa route vers vous`);
    return { a: receiver, b: receiver, dest: receiver };
  }

  if (!receiverOk) {
    startContingentReturn(state, c, sender, toast, `${c.toName} a disparu : le contingent fait demi-tour`);
    return { a: sender, b: sender, dest: sender };
  }

  if (!areAllied(state.diplomacy, c.fromId, c.toId)) {
    startContingentReturn(state, c, sender, toast, `Alliance rompue avec ${c.toName} : le contingent fait demi-tour`);
    return { a: sender, b: sender, dest: sender };
  }

  return { a: sender, b: receiver, dest: receiver };
}

/**
 * Détection de blocage (aucune progression notable sur STALL_WINDOW s) : replanification forcée,
 * puis demi-tour, puis en dernier recours arrivée immédiate. Retourne 'ok', 'return' ou 'force'.
 */
export function trackContingentStall(c, stepDt) {
  if (c.stallT === undefined) { c.stallT = 0; c.stallX = c.x; c.stallY = c.y; c.stallCount = 0; }
  c.stallT += stepDt;
  if (c.stallT < STALL_WINDOW) return 'ok';
  const moved = DMath.hypot(c.x - c.stallX, c.y - c.stallY);
  c.stallT = 0;
  c.stallX = c.x;
  c.stallY = c.y;
  if (moved >= STALL_MIN_MOVE) {
    c.stallCount = 0;
    return 'ok';
  }
  c.stallCount++;
  c.replanTimer = 0;
  if (c.stallCount < STALL_MAX) return 'ok';
  return c.returning ? 'force' : 'return';
}

/**
 * Clic de l'envoyeur sur son contingent : demi-tour, ou reprise de la route vers l'allié si le demi-tour
 * venait d'un clic précédent et que l'alliance tient toujours. Retourne 'return', 'resume' ou null (retour imposé).
 */
export function toggleContingentCourse(state, c, toast) {
  if (c.orphan) return null;
  const sender = state.getEntity(c.fromId);
  if (!isDiplomaticNation(sender)) return null;

  if (c.returning) {
    const receiver = state.getEntity(c.toId);
    if (!c.recalled || !isDiplomaticNation(receiver) || !areAllied(state.diplomacy, c.fromId, c.toId)) return null;
    const dest = findContingentDestination(state, receiver, c.x, c.y, c.aim);
    c.returning = false;
    c.recalled = false;
    c.targetX = dest.x;
    c.targetY = dest.y;
    c.path = findContingentPath(state, sender, receiver, c.x, c.y, dest.x, dest.y);
    c.segIdx = 0;
    c.replanTimer = 1.6;
    c.stallCount = 0;
    return 'resume';
  }

  startContingentReturn(state, c, sender, toast, null);
  c.recalled = true;
  return 'return';
}

export function deliverHome(c, sender, toast) {
  sender.troops = Math.min(sender.maxTroops, sender.troops + Math.floor(c.troops));
  logFor(c, sender, toast, `Contingent rentré · ${formatTroops(c.troops)}`);
}

// Livraison à destination : renforts, relations, popup et bilan n'interviennent qu'ici.
// Retourne true si un surplus (destinataire à effectif plein) repart visiblement chez l'envoyeur.
export function deliverContingent(state, c, receiver, toast) {
  const dip = state.diplomacy;
  const sender = state.getEntity(c.fromId);
  const senderOk = !c.orphan && isDiplomaticNation(sender);
  const net = Math.floor(c.troops * REINFORCE_EFFICIENCY);
  // Arrivés dans une poche encerclée, les renforts restent à sa garnison
  const garrison = state.pockets.garrisonAt(receiver, Math.round(c.targetY) * state.map.width + Math.round(c.targetX));
  const delivered = Math.min(net, Math.max(0, Math.floor(garrison.maxTroops - garrison.troops)));
  garrison.troops += delivered;
  if (senderOk && sender.isPlayer && delivered > 0) {
    recordContingent(state, Math.floor(delivered / REINFORCE_EFFICIENCY));
    if (toast) toast(`Contingent livré à ${receiver.name} · ${formatTroops(delivered)}`, { logOnly: true });
  }
  if (delivered >= 40) {
    if (senderOk) {
      const rescueMult = receiver.incomingFrom.size > 0 ? 1.35 : 1.0;
      const relGain = Math.min(28, Math.max(4, (4 + (delivered / Math.max(300, garrison.maxTroops)) * 52) * rescueMult));
      adjustRelation(dip, sender.id, receiver.id, relGain);
    }
    if (toast && receiver.isPlayer) {
      toast(`+${formatTroops(delivered)} renforts reçus de ${c.fromName}`, {
        icon: 'troops',
        tone: 'success',
        group: `aid:${c.fromId}`,
      });
    }
  }
  const surplus = c.troops - delivered / REINFORCE_EFFICIENCY;
  if (!senderOk || surplus < 20) return false;
  c.troops = surplus;
  startContingentReturn(state, c, sender, toast, delivered > 0 ? null : `${receiver.name} à effectif plein : le contingent fait demi-tour`);
  return true;
}

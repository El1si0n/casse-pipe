/**
 * Rôle : Absorption d'enclaves intérieures mal défendues, éliminations et fin de partie (part des terres, dernière faction, limite de temps).
 * Exports : handleElimination, captureAdjacentEnclaves, endMatch, checkMatchOutcome.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, match-report.js.
 */

import {
  CORE_SURRENDER_BASE, DX4, DY4, MAX_INLAND_ENCLAVE, POCKET_MIN_TILES, SIEGE_SURRENDER_PER_TILE,
} from '../config/constants.js';
import { isNavigableOcean, isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { canAttackEntity, clearEntityDiplomacy } from '../state/diplomacy-store.js';
import { assignTile } from '../state/entity-store.js';
import { recordElimination } from './match-report.js';

// Part des terres d'une faction à partir de laquelle la zone fermée est son cœur, défendu par toute son armée
const STRONGHOLD_SHARE = 0.5;

// Une garnison peut-elle tenir la zone fermée ? Le cœur d'une faction se prend alors case par case, un morceau coupé subit
// un siège (siege.js) ; les miettes et les zones presque vides tombent d'un coup
function sheltersGarrison(state, tiles, count, attackerId) {
  const held = new Map();
  const sample = new Map();
  for (let i = 0; i < count; i++) {
    const id = state.ownerGrid[tiles[i]];
    if (id === 0 || id === attackerId) continue;
    held.set(id, (held.get(id) || 0) + 1);
    sample.set(id, tiles[i]);
  }
  for (const [id, n] of held) {
    const def = state.getEntity(id);
    if (!def || !def.alive) continue;
    if (n >= def.tileCount * STRONGHOLD_SHARE) {
      if (def.troops > CORE_SURRENDER_BASE + def.tileCount * SIEGE_SURRENDER_PER_TILE) return true;
    } else if (n >= POCKET_MIN_TILES) {
      const garrison = state.pockets.garrisonAt(def, sample.get(id));
      const tileCount = garrison === def ? def.tileCount - def.cutTiles : garrison.tileCount;
      if (garrison.troops > tileCount * SIEGE_SURRENDER_PER_TILE) return true;
    }
  }
  return false;
}

export function handleElimination(state, defender, attacker, encircled = false, toast = null) {
  const defenderPeakCap = defender.peakMaxTroops || defender.maxTroops || 0;
  const defenderWasBot = defender.type === 'bot';
  defender.alive = false;
  defender.tileCount = 0;
  defender.weightedTiles = 0;
  defender.troops = 0;
  defender.waves = [];
  defender.compCounts.clear();
  defender.incomingFrom.clear();
  clearEntityDiplomacy(state.diplomacy, defender.id);
  recordElimination(state, defender, attacker);
  if (state.ships.length > 0) {
    state.ships = state.ships.filter((s) => s.ownerId !== defender.id);
  }

  if (attacker && attacker.alive) {
    const cap = attacker.maxTroops || 2000;
    const rawRally = defenderWasBot
      ? 220 + defenderPeakCap * 0.06
      : 420 + defenderPeakCap * 0.1;
    const rally = Math.round(Math.min(cap * (defenderWasBot ? 0.08 : 0.14), rawRally));
    if (rally > 0) {
      attacker.troops = Math.min(cap, attacker.troops + rally);
    }
  }

  if (!toast) return;
  if (attacker.isPlayer) {
    state.eliminatedByPlayer++;
    const e = defender.isHuman ? '' : 'e'; // un joueur, une nation ou une tribu
    const verb = encircled ? `encerclé${e} et annexé${e}` : defender.type === 'bot' ? 'annexée' : `vaincu${e}`;
    toast(`${defender.name} ${verb}`, { icon: 'conquest', tone: 'success' });
  } else if (defender.isPlayer) {
    toast(`Votre empire a été conquis par ${attacker.name}`, { icon: 'danger', tone: 'danger' });
  } else if (defender.type !== 'bot') {
    toast(`${attacker.name} a vaincu ${defender.name}`, { logOnly: true, scope: 'world' });
  }
}

export function captureAdjacentEnclaves(state, attacker, cx, cy, toast) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const visit = state._enclaveVisit;
  const queue = state._enclaveQueue;

  if (state._enclaveStamp >= 0xffffffe0) {
    visit.fill(0);
    state._enclaveStamp = 1;
  }
  const baseStamp = state._enclaveStamp;

  // Mémo des autorisations d'attaque (diplomatie figée pendant l'appel) : évite une allocation
  // d'objet et de clé texte à chaque tuile inspectée par le remplissage, sans changer le résultat.
  let okId = -1;
  let blockedId = -1;
  const attackable = (id) => {
    if (id === okId) return true;
    if (id === blockedId) return false;
    const ok = canAttackEntity(state, attacker.id, id).ok;
    if (ok) okId = id;
    else blockedId = id;
    return ok;
  };

  for (let d = 0; d < 4; d++) {
    const sx = cx + DX4[d];
    const sy = cy + DY4[d];
    if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
    const sIdx = sy * width + sx;
    const sOwner = owner[sIdx];
    if (sOwner === attacker.id || !isPassableTerrain(terrain[sIdx])) continue;
    if (sOwner !== 0 && !attackable(sOwner)) continue;
    if (terrain[sIdx] === TERRAIN.SEA_ICE) continue;
    if (visit[sIdx] > baseStamp) continue;

    state._enclaveStamp++;
    const stamp = state._enclaveStamp;

    let head = 0;
    let tail = 0;
    let escaped = false;
    visit[sIdx] = stamp;
    queue[tail++] = sIdx;

    while (head < tail) {
      const cur = queue[head++];
      const px = cur % width;
      const py = (cur / width) | 0;

      for (let k = 0; k < 4; k++) {
        const nx = px + DX4[k];
        const ny = py + DY4[k];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const nTid = terrain[nIdx];
        // Les têtes de pont côtières ouvertes sur l'océan, même gelé, ne sont jamais supprimées
        if (isNavigableOcean(nTid) || nTid === TERRAIN.SEA_ICE) {
          escaped = true;
          break;
        }
        if (owner[nIdx] === attacker.id || !isPassableTerrain(nTid)) {
          continue;
        }
        const nOwner = owner[nIdx];
        if (nOwner !== 0 && !attackable(nOwner)) {
          escaped = true;
          break;
        }
        const v = visit[nIdx];
        if (v === stamp) continue;
        if (v > baseStamp) {
          escaped = true;
          break;
        }
        if (tail >= MAX_INLAND_ENCLAVE) {
          escaped = true;
          break;
        }
        visit[nIdx] = stamp;
        queue[tail++] = nIdx;
      }
      if (escaped) break;
    }

    if (!escaped && tail > 0 && !sheltersGarrison(state, queue, tail, attacker.id)) {
      const affectedDefenders = new Set();
      for (let i = 0; i < tail; i++) {
        const pIdx = queue[i];
        const prevId = owner[pIdx];
        if (prevId !== 0 && prevId !== attacker.id) {
          affectedDefenders.add(prevId);
        }
        assignTile(state, pIdx, pIdx % width, (pIdx / width) | 0, attacker);
        state.clashGrid[pIdx] = 0;
        state.heat.setFront(pIdx, 220);
      }

      for (const defId of affectedDefenders) {
        const def = state.getEntity(defId);
        if (def && def.alive && def.tileCount <= 0) {
          handleElimination(state, def, attacker, true, toast);
        }
      }
    }
  }
}

/** Verdict du joueur de cet écran. reason : 'time' (temps écoulé), 'rival' (seuil atteint par une autre faction), 'surrender' (abandon) ou null. */
export function endMatch(state, outcome, onOutcome, reason = null) {
  state.matchOutcome = outcome;
  state.endReason = reason;
  if (onOutcome) onOutcome(outcome);
}

// Verdict pour le joueur de cet écran seulement : la simulation n'en tient pas compte et continue pour les autres humains.
// Part des terres et dernière faction ne changent qu'avec les tuiles (tilesChanged) ; le chrono se lit à chaque tick
export function checkMatchOutcome(state, tilesChanged, onOutcome) {
  if (state.matchOutcome !== null || state.outcomeDismissed) return;
  const { victoryShare, timeLimit } = state.rules;
  const timeUp = timeLimit !== 'none' && state.elapsedSeconds >= timeLimit * 60;
  if (!tilesChanged && !timeUp) return;

  if (!state.player.alive) {
    endMatch(state, 'defeat', onOutcome);
    return;
  }

  const land = state.map.totalPassableLand;
  const holdsShare = (ent) => victoryShare !== 'last' && land > 0 && ent.tileCount / land >= victoryShare;
  const leader = state.getEntity(state.leaderId);
  const aliveOthers = state.entities.filter((e) => e.alive && !e.isPlayer).length;

  if (holdsShare(state.player) || aliveOthers === 0) {
    endMatch(state, 'victory', onOutcome);
  } else if (leader && holdsShare(leader)) {
    endMatch(state, 'defeat', onOutcome, 'rival');
  } else if (timeUp) {
    endMatch(state, state.leaderId === state.player.id ? 'victory' : 'defeat', onOutcome, 'time');
  }
}

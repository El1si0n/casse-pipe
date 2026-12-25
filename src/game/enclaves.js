/**
 * Rôle : Absorption d'enclaves intérieures mal défendues et éliminations (dont pays réduits à quelques cases).
 * Exports : handleElimination, dissolveRemnants, captureAdjacentEnclaves.
 * Dépendances : constants.js, terrain.js, diplomacy-store.js, entity-store.js, camps.js, match-report.js, core/french.js.
 */

import {
  CORE_SURRENDER_BASE, DX4, DY4, MAX_INLAND_ENCLAVE, MIN_ATTACK_TROOPS, MIN_STATE_TILES, POCKET_MIN_TILES, SIEGE_SURRENDER_PER_TILE,
} from '../config/constants.js';
import { isIceSheet, isMeltingGround, isNavigableOcean, isPassableTerrain } from '../config/terrain.js';
import { agree, TheName, theName } from '../core/french.js';
import { canAttackEntity, clearEntityDiplomacy } from '../state/diplomacy-store.js';
import { assignTile, releaseTile } from '../state/entity-store.js';
import { isSideAlive } from './camps.js';
import { recordElimination } from './match-report.js';

// Part des terres d'une faction à partir de laquelle la zone fermée est son cœur, défendu par toute son armée
const STRONGHOLD_SHARE = 0.5;

// Cases examinées en tête de file d'une offensive pour savoir d'où elle part
const WAVE_SAMPLE = 48;

// Hommes de def à l'assaut depuis la zone fermée (cases marquées stamp) : l'encerclement vient de se refermer sur eux
function countSallies(state, def, stamp) {
  const { width } = state.map;
  const visit = state._enclaveVisit;
  let troops = 0;
  for (const wave of def.waves) {
    if (wave.targetOwnerId === 0) continue;
    let inside = 0;
    let outside = 0;
    const { items } = wave.heap;
    for (let i = 0; i < items.length && i < WAVE_SAMPLE; i++) {
      for (let d = 0; d < 4; d++) {
        const nIdx = items[i].idx + DX4[d] + DY4[d] * width;
        if (state.ownerGrid[nIdx] !== def.id) continue;
        if (visit[nIdx] === stamp) inside++;
        else outside++;
      }
    }
    if (inside > outside) troops += wave.remainingTroops;
  }
  return troops;
}

// Une garnison peut-elle tenir la zone fermée ? Le cœur d'une faction se prend alors case par case, un morceau coupé subit
// un siège (siege.js) ; les miettes et les zones presque vides tombent d'un coup, sauf si une armée s'y bat encore
function sheltersGarrison(state, tiles, count, attackerId, stamp) {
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
    const sallies = def.waves.length > 0 ? countSallies(state, def, stamp) : 0;
    if (sallies > n * SIEGE_SURRENDER_PER_TILE && sallies >= MIN_ATTACK_TROOPS) return true;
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
    const verb = encircled ? `${agree(defender, 'encerclé')} et ${agree(defender, 'annexé')}` : agree(defender, defender.type === 'bot' ? 'annexé' : 'vaincu');
    toast(`${TheName(defender)} est ${verb}`, { icon: 'conquest', tone: 'success', important: defender.type !== 'bot' });
  } else if (defender.isPlayer) {
    const isCampFighting = defender.camp > 0 && isSideAlive(state, defender);
    toast(`Votre pays a été conquis par ${theName(attacker)}${isCampFighting ? ', votre camp se bat encore' : ''}`, { icon: 'danger', tone: 'danger', important: true });
  } else if (defender.type !== 'bot') {
    toast(`${TheName(attacker)} a vaincu ${theName(defender)}`, { logOnly: true, scope: 'world', about: [attacker, defender] });
  }
}

// Dernières cases d'un pays trop petit : annexées par taker, ou rendues à la nature s'il n'y a personne
function yieldLastTiles(state, ent, taker) {
  const { width, height, terrain } = state.map;
  const maxX = Math.min(width - 1, ent.maxX);
  const maxY = Math.min(height - 1, ent.maxY);
  for (let y = Math.max(0, ent.minY); y <= maxY && ent.tileCount > 0; y++) {
    for (let x = Math.max(0, ent.minX); x <= maxX; x++) {
      const idx = y * width + x;
      if (state.ownerGrid[idx] !== ent.id) continue;
      if (taker) {
        assignTile(state, idx, x, y, taker);
        state.clashGrid[idx] = 0;
        state.heat.setFront(idx, 255);
      } else {
        releaseTile(state, idx, x, y);
        // Seule la glace occupée compte dans les parts de terres
        if (isMeltingGround(terrain[idx])) state.map.totalPassableLand--;
      }
    }
  }
}

/** Fait disparaître les pays réduits à moins de MIN_STATE_TILES cases ; true si l'un d'eux est tombé. */
export function dissolveRemnants(state, toast) {
  let dissolved = false;
  for (const ent of state.entities) {
    if (!ent.alive || ent.tileCount >= MIN_STATE_TILES) continue;
    dissolved = true;
    const thawed = ent.lostToId === 0;
    const lastTaker = state.getEntity(ent.lostToId);
    const taker = lastTaker && lastTaker.alive ? lastTaker : null;
    yieldLastTiles(state, ent, taker);
    handleElimination(state, ent, taker, false, taker ? toast : null);
    if (taker || !toast) continue;
    if (ent.isPlayer) {
      toast(thawed ? 'Vos dernières terres ont sombré avec la glace' : 'Votre pays a disparu', { icon: 'danger', tone: 'danger', important: true });
    } else if (ent.type !== 'bot') {
      toast(`${TheName(ent)} a disparu${thawed ? ' avec la glace' : ''}`, { logOnly: true, scope: 'world', about: [ent] });
    }
  }
  return dissolved;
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
    if (isIceSheet(terrain[sIdx])) continue;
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
        // Les têtes de pont côtières ouvertes sur l'océan ou un lac, même gelés, ne sont jamais supprimées
        if (isNavigableOcean(nTid) || isIceSheet(nTid)) {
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

    if (!escaped && tail > 0 && !sheltersGarrison(state, queue, tail, attacker.id, stamp)) {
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

/**
 * Rôle : Encerclement d'une partie d'un pays : garnison autonome coupée du reste, puis reddition de la poche ou jonction avec le pays.
 * Exports : updateSieges.
 * Dépendances : constants.js, terrain.js, format.js, diplomacy-store.js, entity-store.js, pocket-store.js, core/french.js.
 */

import {
  DX4, DY4, MAX_INLAND_ENCLAVE, MIN_ATTACK_TROOPS, POCKET_MAX_SHARE, POCKET_MIN_TILES, SIEGE_CHECK_TICKS, SIEGE_SURRENDER_PER_TILE,
} from '../config/constants.js';
import { isIceSheet, isNavigableOcean, isPassableTerrain } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { ofName, TheName, toName } from '../core/french.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { assignTile, getAIProfile, getTileCapWeight } from '../state/entity-store.js';

// Secondes au plus avant qu'un pays de l'IA ne réfléchisse à une coupure (à moduler selon le niveau)
const ALARM_SECONDS = 0.8;
// Cases examinées en tête de file d'une offensive pour savoir d'où elle part
const WAVE_SAMPLE = 48;

// Range les cases de ent par morceaux d'un seul tenant dans la file partagée ; rend les bornes de chacun
function splitIntoParts(state, ent) {
  const { width, height } = state.map;
  const owner = state.ownerGrid;
  const visit = state._enclaveVisit;
  const queue = state.pockets.queue;
  if (state._enclaveStamp >= 0xffffffe0) {
    visit.fill(0);
    state._enclaveStamp = 1;
  }
  const stamp = ++state._enclaveStamp;
  const parts = [];
  let tail = 0;
  for (let y = Math.max(0, ent.minY); y <= Math.min(height - 1, ent.maxY); y++) {
    for (let x = Math.max(0, ent.minX); x <= Math.min(width - 1, ent.maxX); x++) {
      const first = y * width + x;
      if (owner[first] !== ent.id || visit[first] === stamp) continue;
      const start = tail;
      let head = tail;
      visit[first] = stamp;
      queue[tail++] = first;
      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % width;
        if (cx + 1 < width && owner[cur + 1] === ent.id && visit[cur + 1] !== stamp) {
          visit[cur + 1] = stamp;
          queue[tail++] = cur + 1;
        }
        if (cx > 0 && owner[cur - 1] === ent.id && visit[cur - 1] !== stamp) {
          visit[cur - 1] = stamp;
          queue[tail++] = cur - 1;
        }
        const below = cur + width;
        if (below < owner.length && owner[below] === ent.id && visit[below] !== stamp) {
          visit[below] = stamp;
          queue[tail++] = below;
        }
        const above = cur - width;
        if (above >= 0 && owner[above] === ent.id && visit[above] !== stamp) {
          visit[above] = stamp;
          queue[tail++] = above;
        }
      }
      parts.push({ start, end: tail, carried: 0, cutBefore: false, announced: false, besiegers: null, pocket: null });
    }
  }
  return parts;
}

// Voisins qui enferment un morceau, ou null s'il garde une issue : terre libre, eau navigable (même gelée), allié ou trêve
function findRim(state, ent, part) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const queue = state.pockets.queue;
  const rim = new Set();
  for (let i = part.start; i < part.end; i++) {
    const x = queue[i] % width;
    const y = (queue[i] / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      const nOwner = owner[nIdx];
      if (nOwner === ent.id) continue;
      const tid = terrain[nIdx];
      if (isNavigableOcean(tid) || isIceSheet(tid)) return null;
      if (!isPassableTerrain(tid) || rim.has(nOwner)) continue;
      if (nOwner === 0 || !canAttackEntity(state, nOwner, ent.id).ok) return null;
      rim.add(nOwner);
    }
  }
  return rim.size > 0 ? rim : null;
}

// Défait les anciennes poches et répartit leurs garnisons sur les morceaux où se trouvent leurs cases aujourd'hui ;
// rend, pour chaque poche, le morceau qui en garde le plus de cases
function collectGarrisons(state, parts) {
  const heirs = new Map();
  const { grid, byId, queue } = state.pockets;
  for (const part of parts) {
    const held = new Map();
    for (let i = part.start; i < part.end; i++) {
      const id = grid[queue[i]];
      if (id !== 0) held.set(id, (held.get(id) || 0) + 1);
    }
    for (const [id, tiles] of held) {
      const pocket = byId.get(id);
      part.carried += (pocket.troops * tiles) / pocket.tileCount;
      part.cutBefore = true;
      const heir = heirs.get(pocket);
      if (!heir || tiles > heir.tiles) heirs.set(pocket, { part, tiles });
      part.announced = part.announced || pocket.announced;
      part.besiegers = new Set([...(part.besiegers || []), ...pocket.besiegers]);
    }
  }
  // Seconde passe : les comptes des poches servent à toutes les parts avant d'être défaits
  for (const part of parts) {
    if (!part.cutBefore) continue;
    for (let i = part.start; i < part.end; i++) {
      if (grid[queue[i]] === 0) continue;
      state.pockets.dropTile(queue[i], getTileCapWeight(state.map, queue[i]) || 1.0);
      state.markDirtyIndex(queue[i]);
    }
  }
  return heirs;
}

// Poche d'où avance une offensive, ou null : elle est au contact de la file d'assaut
function findWavePocket(state, ent, wave) {
  const { width } = state.map;
  const { grid, byId } = state.pockets;
  const votes = new Map();
  const { items } = wave.heap;
  for (let i = 0; i < items.length && i < WAVE_SAMPLE; i++) {
    const { idx } = items[i];
    for (let d = 0; d < 4; d++) {
      const nIdx = idx + DX4[d] + DY4[d] * width;
      if (state.ownerGrid[nIdx] === ent.id) votes.set(grid[nIdx], (votes.get(grid[nIdx]) || 0) + 1);
    }
  }
  let best = 0;
  for (const [id, n] of votes) if (n > (votes.get(best) || 0)) best = id;
  return byId.get(best) || null;
}

// Rattache les offensives aux poches refaites
function rebaseWaves(state, ent, heirs, hasNewPocket) {
  for (const wave of ent.waves) {
    const heir = wave.pocket ? heirs.get(wave.pocket) : null;
    if (heir) wave.pocket = heir.part.pocket;
    else if (!wave.pocket && hasNewPocket && wave.targetOwnerId !== 0) wave.pocket = findWavePocket(state, ent, wave);
  }
}

// Une poche tient par sa garnison et par ses hommes à l'assaut ; tant que l'une de ses offensives a l'avantage, elle ne se rend pas
function holdsOut(ent, pocket) {
  let strength = pocket.troops;
  for (const wave of ent.waves) {
    if (wave.pocket !== pocket) continue;
    strength += wave.remainingTroops;
    const foe = wave.inClash && wave.clashOpponent ? wave.clashOpponent.remainingTroops : 0;
    if (wave.remainingTroops >= MIN_ATTACK_TROOPS && wave.remainingTroops > foe) return true;
  }
  return strength > pocket.tileCount * SIEGE_SURRENDER_PER_TILE;
}

function announce(state, toast, ent, part, kind, count, taker) {
  const tiles = part.end - part.start;
  const mid = state.pockets.queue[part.start];
  const focus = { entityId: ent.id, x: mid % state.map.width, y: (mid / state.map.width) | 0 };
  if (ent.isPlayer) {
    const group = 'siege';
    if (kind === 'open') {
      toast(`Une partie de votre pays est encerclée : ${formatTroops(count)} troupes y sont coupées du reste`, { icon: 'danger', tone: 'danger', group, focus, important: true });
    } else if (kind === 'fallen') {
      toast(`Votre poche encerclée s’est rendue ${toName(taker)} : ${tiles} cases perdues`, { icon: 'danger', tone: 'danger', group, focus, important: true });
    } else toast(`Encerclement rompu : ${formatTroops(count)} troupes rejoignent le pays`, { icon: 'troops', tone: 'success', group, important: true });
  } else if (part.besiegers.has(state.player.id)) {
    const text = {
      open: `Une partie du territoire ${ofName(ent)} est encerclée`,
      fallen: `Une poche ${ofName(ent)} s’est rendue`,
      relieved: `${TheName(ent)} a rompu votre encerclement`,
    };
    toast(text[kind], { logOnly: true });
  }
}

// Assiégeant qui borde la poche sur la plus grande longueur (à égalité, le plus petit identifiant)
function findMainBesieger(state, part) {
  const { width, height } = state.map;
  const { queue } = state.pockets;
  const contact = new Map();
  for (let i = part.start; i < part.end; i++) {
    const x = queue[i] % width;
    const y = (queue[i] / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const id = state.ownerGrid[ny * width + nx];
      if (part.besiegers.has(id)) contact.set(id, (contact.get(id) || 0) + 1);
    }
  }
  let bestId = 0;
  for (const [id, n] of contact) {
    const best = contact.get(bestId) || 0;
    if (n > best || (n === best && id < bestId)) bestId = id;
  }
  return state.getEntity(bestId);
}

// Reddition : toute la poche passe à l'assiégeant qui l'entoure le plus
function surrender(state, part, taker) {
  const { width } = state.map;
  for (let i = part.start; i < part.end; i++) {
    const idx = state.pockets.queue[i];
    assignTile(state, idx, idx % width, (idx / width) | 0, taker);
    state.clashGrid[idx] = 0;
    state.heat.setFront(idx, 255);
  }
}

// Refait les poches d'un pays ; true si l'une s'est rendue
function reviewPockets(state, ent, notify) {
  const parts = splitIntoParts(state, ent);
  if (parts.length < 2 && ent.cutTiles === 0) return false;
  const { pockets } = state;
  const size = (part) => part.end - part.start;
  let main = parts[0];
  for (const part of parts) if (size(part) > size(main)) main = part;

  // Densité de l'armée libre avant toute coupure de ce contrôle : une poche neuve emporte sa part
  const density = ent.troops / Math.max(1, ent.tileCount - ent.cutTiles);
  const heirs = ent.cutTiles > 0 ? collectGarrisons(state, parts) : new Map();
  let hasNewPocket = false;
  const maxTiles = Math.max(MAX_INLAND_ENCLAVE, ent.tileCount * POCKET_MAX_SHARE);

  const besieged = [];
  for (const part of parts) {
    const tiles = size(part);
    const rim = part !== main && tiles <= maxTiles ? findRim(state, ent, part) : null;
    // Assiégeants : voisins de la poche qui l'attaquent ou l'ont attaquée depuis l'encerclement
    const besiegers = new Set();
    if (rim) {
      for (const id of rim) if (ent.incomingFrom.has(id) || part.besiegers?.has(id)) besiegers.add(id);
    }
    if (besiegers.size === 0) {
      if (!part.cutBefore) continue;
      ent.troops += part.carried;
      if (part.announced && notify) notify(ent, part, 'relieved', part.carried);
      continue;
    }

    part.besiegers = besiegers;
    let troops = part.carried;
    if (!part.cutBefore) {
      troops = density * tiles;
      ent.troops = Math.max(0, ent.troops - troops);
      part.announced = tiles >= POCKET_MIN_TILES;
    }
    if (!part.cutBefore) {
      hasNewPocket = true;
      if (part.announced) ent.aiTimer = Math.min(ent.aiTimer, ALARM_SECONDS * getAIProfile(state, ent).reactDelayMult);
    }
    besieged.push(part);
    const pocket = pockets.open(ent, troops, besiegers, part.announced);
    part.pocket = pocket;
    for (let i = part.start; i < part.end; i++) {
      pockets.addTile(pocket, pockets.queue[i], getTileCapWeight(state.map, pockets.queue[i]) || 1.0);
      state.markDirtyIndex(pockets.queue[i]);
    }
    // Plafond provisoire, exact dès le pas suivant (growPockets)
    pocket.maxTroops = Math.max(troops, (ent.maxTroops * tiles) / ent.tileCount);
  }
  rebaseWaves(state, ent, heirs, hasNewPocket);
  // Les offensives sont rattachées : on sait maintenant ce que chaque poche a pour tenir
  const fallen = besieged.filter((part) => !holdsOut(ent, part.pocket));
  for (const part of besieged) {
    if (!part.cutBefore && part.announced && notify && !fallen.includes(part)) notify(ent, part, 'open', part.pocket.troops);
  }
  for (const part of fallen) {
    ent.waves = ent.waves.filter((wave) => wave.pocket !== part.pocket);
    const taker = findMainBesieger(state, part);
    if (part.announced && notify && size(part) >= POCKET_MIN_TILES) notify(ent, part, 'fallen', 0, taker);
    surrender(state, part, taker);
  }
  return fallen.length > 0;
}

/** Ouvre, lève ou conclut les encerclements, un contrôle par seconde et par pays ; true si des cases ont changé de mains. */
export function updateSieges(state, toast) {
  const notify = toast ? (...facts) => announce(state, toast, ...facts) : null;
  let tilesChanged = false;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive || (ent.cutTiles === 0 && ent.incomingFrom.size === 0)) continue;
    if ((state._simTick + ent.id) % SIEGE_CHECK_TICKS !== 0) continue;
    if (reviewPockets(state, ent, notify)) tilesChanged = true;
  }
  return tilesChanged;
}

/**
 * Rôle : Peuplement initial des nations/tribus sur la carte et validation/pose de la capitale du joueur.
 * Exports : seedCluster, populateWorldFactions, isValidSpawnTile, spawnPlayerAt, spawnPlayerAtRandom.
 * Dépendances : src/config/constants.js, faction-names, factions, terrain, src/core/min-heap.js, noise, src/state/entity-store.js, ai-profiles.js, seasons.js, start-sites.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import { BOT_NAMES, NATION_NAMES } from '../config/faction-names.js';
import {
  BOT_PALETTES,
  computeFactionCounts,
  EXTRA_NATION_PALETTES,
  NATION_PALETTES,
  PLAYER_PALETTE,
  START_SPACING,
} from '../config/factions.js';
import { getTerrainMeta, isPassableTerrain } from '../config/terrain.js';
import { MinHeap } from '../core/min-heap.js';
import { createRng } from '../core/noise.js';
import { pickMixedLevel, pickTruceTemper } from './ai-profiles.js';
import { openSeason } from './seasons.js';
import {
  collectStartSites, createFarthestPicker, findGroupSite, isClearOf, pickPlayerSite, spacingBase,
} from './start-sites.js';
import {
  assignTile,
  createEntityRecord,
  recomputeEntityStats,
  resetEntityState,
  wipeEntityTiles,
} from '../state/entity-store.js';

export function seedCluster(state, ent, startX, startY, targetCluster) {
  const { width, height, terrain } = state.map;
  const startIdx = startY * width + startX;
  if (!isPassableTerrain(terrain[startIdx]) || state.ownerGrid[startIdx] !== 0) return 0;

  // Quelques centaines de cases au plus : un ensemble évite un tampon pleine carte par faction
  const visited = new Set();
  const heap = new MinHeap();
  heap.push({ idx: startIdx, score: 0 });
  visited.add(startIdx);

  while (heap.length > 0 && ent.tileCount < targetCluster) {
    const node = heap.pop();
    const idx = node.idx;
    if (state.ownerGrid[idx] !== 0) continue;

    const x = idx % width;
    const y = (idx / width) | 0;
    assignTile(state, idx, x, y, ent);

    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visited.has(nIdx) || state.ownerGrid[nIdx] !== 0) continue;
      visited.add(nIdx);

      const tid = terrain[nIdx];
      if (!isPassableTerrain(tid)) continue;

      const meta = getTerrainMeta(tid);
      const dist = Math.hypot(nx - startX, ny - startY);
      const score = dist + meta.moveCost * 0.72 + ((nIdx * 2654435761) % 100) * 0.004;
      heap.push({ idx: nIdx, score });
    }
  }

  ent.labelX = startX;
  ent.labelY = startY;
  return ent.tileCount;
}

// Écart minimal entre factions, resserré à chaque passe (part de la surface d'exclusion) ; un nombre choisi
// par le joueur va jusqu'aux passes les plus serrées pour être atteint tant que la place le permet
const NATION_PASSES = { auto: [1, 0.52], chosen: [1, 0.52, 0.3, 0.16] };
const TRIBE_PASSES = { auto: [1, 0.58], chosen: [1, 0.58, 0.34, 0.2] };

function makeShuffle(state) {
  return (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(state.rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  };
}

export function populateWorldFactions(state) {
  if (!state.map) return;
  openSeason(state);

  const freshSeed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  state.rng = createRng(freshSeed);

  state.ownerGrid.fill(0);
  state.heat.clear();
  state.ships = [];
  state.entities = [state.player];
  state.entityById.clear();
  state.entityById.set(1, state.player);
  resetEntityState(state.player, state.map.width, state.map.height);

  const { width, height } = state.map;
  const { nations: targetNations, bots: targetBots } = computeFactionCounts(
    state.sizeKey,
    state.rules
  );

  const shuffle = makeShuffle(state);
  const candidates = collectStartSites(state, shuffle);

  const placed = [];
  const nationNames = [...NATION_NAMES];
  const botNames = [...BOT_NAMES];
  const pFill = state.player.palette.fill;
  const distSqRgb = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const nationPalettes = NATION_PALETTES.filter((p) => distSqRgb(p.fill, pFill) > 4900);
  if (distSqRgb(PLAYER_PALETTE.fill, pFill) > 4900) nationPalettes.push(PLAYER_PALETTE);
  const botPalettes = [...BOT_PALETTES];
  shuffle(nationNames);
  shuffle(botNames);
  shuffle(nationPalettes);
  if (targetNations > nationPalettes.length) {
    nationPalettes.push(...EXTRA_NATION_PALETTES.filter((p) => distSqRgb(p.fill, pFill) > 4900));
  }
  shuffle(botPalettes);

  let nextId = 2;

  const spacing = START_SPACING[state.rules.spacing];
  const nationBase = spacingBase(state.map, state.rng());
  const nationMinDistSq = nationBase * nationBase;

  let nationsPlaced = 0;
  const placeNation = (site) => {
    const ent = createEntityRecord(state, {
      id: nextId++,
      name: nationNames[nationsPlaced % nationNames.length],
      type: 'nation',
      palette: nationPalettes[nationsPlaced % nationPalettes.length],
      aiLevel: state.rules.mixedLevels ? pickMixedLevel(state.rng, state.difficulty) : null,
    });
    const claimed = seedCluster(state, ent, site.x, site.y, 135);
    if (claimed < 35) {
      wipeEntityTiles(state, ent);
      state.entities.pop();
      state.entityById.delete(ent.id);
      return false;
    }
    ent.alive = true;
    ent.troops = state.rules.startTroops;
    ent.truceTemper = pickTruceTemper(state.rng);
    recomputeEntityStats(state, ent);
    placed.push({ x: site.x, y: site.y, isNation: true });
    nationsPlaced++;
    return true;
  };

  if (spacing.farthest) {
    const nextSite = createFarthestPicker(state, candidates, placed);
    for (let site = nextSite(); site && nationsPlaced < targetNations; site = nextSite()) placeNation(site);
  }

  const nationPasses = state.rules.nations === 'auto' ? NATION_PASSES.auto : NATION_PASSES.chosen;
  for (let pass = 0; pass < nationPasses.length && nationsPlaced < targetNations; pass++) {
    const distSq = nationMinDistSq * nationPasses[pass];
    for (let i = 0; i < candidates.length && nationsPlaced < targetNations; i++) {
      const c = candidates[i];
      if (state.ownerGrid[c.y * width + c.x] !== 0 || !isClearOf(c, placed, distSq)) continue;
      if (!placeNation(c) || !spacing.group) continue;
      // Départs serrés : la nation posée reçoit aussitôt ses voisines
      for (let g = 1; g < spacing.group.size && nationsPlaced < targetNations; g++) {
        const neighbor = findGroupSite(state, candidates, placed, c, nationBase);
        if (!neighbor || !placeNation(neighbor)) break;
      }
    }
  }

  const botMinDist = Math.max(14, Math.min(width, height) * (0.048 + state.rng() * 0.016));
  const botMinDistSq = botMinDist * botMinDist;
  let botsPlaced = 0;

  const tribePasses = state.rules.tribes === 'auto' ? TRIBE_PASSES.auto : TRIBE_PASSES.chosen;
  for (let pass = 0; pass < tribePasses.length && botsPlaced < targetBots; pass++) {
    const distSq = botMinDistSq * tribePasses[pass];
    for (let i = 0; i < candidates.length && botsPlaced < targetBots; i++) {
      const c = candidates[i];
      if (state.ownerGrid[c.y * width + c.x] !== 0) continue;

      if (!isClearOf(c, placed, distSq, 1.22)) continue;

      const bot = createEntityRecord(state, {
        id: nextId++,
        name: botNames[botsPlaced % botNames.length],
        type: 'bot',
        palette: botPalettes[botsPlaced % botPalettes.length],
      });

      const claimed = seedCluster(state, bot, c.x, c.y, 68);
      if (claimed >= 18) {
        bot.alive = true;
        bot.troops = 620 + Math.floor(state.rng() * 180);
        recomputeEntityStats(state, bot);
        placed.push({ x: c.x, y: c.y, isNation: false });
        botsPlaced++;
      } else {
        wipeEntityTiles(state, bot);
        state.entities.pop();
        state.entityById.delete(bot.id);
      }
    }
  }

  state.updateLeader();
  state.territoryDirty = true;
}

function hasMinimumSpawnArea(state, tx, ty, minTiles = 16) {
  const { width, height, terrain } = state.map;
  const seen = [ty * width + tx];
  for (let head = 0; head < seen.length; head++) {
    const idx = seen[head];
    const x = idx % width;
    const y = (idx / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (state.ownerGrid[nIdx] !== 0 || !isPassableTerrain(terrain[nIdx])) continue;
      if (seen.indexOf(nIdx) !== -1) continue;
      seen.push(nIdx);
      if (seen.length >= minTiles) return true;
    }
  }
  return seen.length >= minTiles;
}

export function isValidSpawnTile(state, tx, ty) {
  if (!state.map) return false;
  const { width, height, terrain } = state.map;
  if (tx < 0 || tx >= width || ty < 0 || ty >= height) return false;
  const idx = ty * width + tx;
  if (!isPassableTerrain(terrain[idx]) || state.ownerGrid[idx] !== 0) return false;
  return hasMinimumSpawnArea(state, tx, ty, 16);
}

export function spawnPlayerAt(state, tx, ty, toast) {
  if (!state.map || state.state !== 'SPAWN') return false;
  const { width, height, terrain } = state.map;
  if (tx < 0 || tx >= width || ty < 0 || ty >= height) return false;

  const startIdx = ty * width + tx;
  if (!isPassableTerrain(terrain[startIdx])) {
    toast('Choisissez une terre praticable pour établir votre capitale', { tone: 'warning', feedback: true });
    return false;
  }
  if (state.ownerGrid[startIdx] !== 0) {
    const occupant = state.getEntity(state.ownerGrid[startIdx]);
    toast(`Territoire déjà occupé par ${occupant ? occupant.name : 'une faction'}`, { tone: 'warning', feedback: true });
    return false;
  }

  const claimed = seedCluster(state, state.player, tx, ty, 135);
  if (claimed < 16) {
    wipeEntityTiles(state, state.player);
    toast('Zone trop étroite, choisissez un espace plus dégagé', { tone: 'warning', feedback: true });
    return false;
  }

  state.player.alive = true;
  state.player.troops = state.rules.startTroops;
  recomputeEntityStats(state, state.player);
  state.state = 'PLAYING';
  state.elapsedSeconds = 0;
  state.matchOutcome = null;
  state.endReason = null;
  state.outcomeDismissed = false;
  state.updateLeader();
  state.territoryDirty = true;
  if (toast) toast('Capitale fondée', { logOnly: true });
  return true;
}

/** Capitale au hasard : pose le joueur sur un site viable ; false si la carte n'en offre aucun. */
export function spawnPlayerAtRandom(state, toast) {
  if (!state.map || state.state !== 'SPAWN') return false;
  const site = pickPlayerSite(state, makeShuffle(state), (x, y) => isValidSpawnTile(state, x, y));
  return Boolean(site) && spawnPlayerAt(state, site.x, site.y, toast);
}

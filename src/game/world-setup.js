/**
 * Rôle : Peuplement initial de la carte : humains assis à la table (sans terre encore), nations et tribus posées sur leurs sites.
 * Exports : makeShuffle, seedCluster, populateWorldFactions.
 * Dépendances : src/config/constants.js, faction-names, factions, terrain, src/core/min-heap.js, noise, src/state/entity-store.js, ai-profiles.js, camps.js, seasons.js, start-sites.js, vision.js, det-math.js.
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
import * as DMath from '../core/det-math.js';
import { MinHeap } from '../core/min-heap.js';
import { createRng } from '../core/noise.js';
import { pickMixedLevel, pickTruceTemper } from './ai-profiles.js';
import { formCamps } from './camps.js';
import { openSeason } from './seasons.js';
import { openVision } from './vision.js';
import {
  collectStartSites, createFarthestPicker, findGroupSite, isClearOf, pickPlayerSite, spacingBase,
} from './start-sites.js';
import {
  assignTile,
  createEntityRecord,
  recomputeEntityStats,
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
      const dist = DMath.hypot(nx - startX, ny - startY);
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

export function makeShuffle(state) {
  return (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(state.rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  };
}

// Hasard d'une nouvelle partie : le seul tirage non reproductible, à partager entre machines pour jouer la même partie
function drawMatchSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

export function populateWorldFactions(state, matchSeed = drawMatchSeed()) {
  if (!state.map) return;
  state.seatHumans();
  state.matchSeed = matchSeed;
  state.rng = createRng(matchSeed);
  state.resetCounters();
  openSeason(state);

  state.ownerGrid.fill(0);
  state.heat.clear();
  state.pockets.clear();
  state.ships = [];

  const { width, height } = state.map;
  const { nations, bots: targetBots } = computeFactionCounts(state.sizeKey, state.rules);
  // En nombre automatique, ou sur demande, chaque humain de plus prend la place d'une nation : la carte garde la même densité
  const yieldsSeats = state.rules.nations === 'auto' || state.rules.extraHumans === 'replace';
  const targetNations = yieldsSeats ? Math.max(0, nations - (state.humans.length - 1)) : nations;

  const shuffle = makeShuffle(state);
  const candidates = collectStartSites(state, shuffle);

  const placed = [];
  let nationNames = [...NATION_NAMES];
  let botNames = [...BOT_NAMES];
  const distSqRgb = (a, b) => DMath.sq(a[0] - b[0]) + DMath.sq(a[1] - b[1]) + DMath.sq(a[2] - b[2]);
  // Aucune nation ne porte une couleur proche de celle d'un humain
  const isFree = (p) => state.humans.every((h) => distSqRgb(p.fill, h.palette.fill) > 4900);
  const nationPalettes = NATION_PALETTES.filter(isFree);
  if (isFree(PLAYER_PALETTE)) nationPalettes.push(PLAYER_PALETTE);
  const botPalettes = [...BOT_PALETTES];
  shuffle(nationNames);
  shuffle(botNames);
  if (state.table) {
    // Une faction ne porte jamais le nom d'un joueur (retiré après le tirage, qui reste le même qu'en solo)
    const isUnused = (name) => state.table.seats.every((seat) => seat.name !== name);
    nationNames = nationNames.filter(isUnused);
    botNames = botNames.filter(isUnused);
  }
  shuffle(nationPalettes);
  if (targetNations > nationPalettes.length) {
    nationPalettes.push(...EXTRA_NATION_PALETTES.filter(isFree));
  }
  shuffle(botPalettes);

  let nextId = state.humans.length + 1;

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

  formCamps(state, shuffle);
  openVision(state);
  state.updateLeader();
  state.territoryDirty = true;
}

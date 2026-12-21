/**
 * Rôle : Peuplement initial des nations/tribus sur la carte et validation/pose de la capitale du joueur.
 * Exports : seedCluster, populateWorldFactions, isValidSpawnTile, spawnPlayerAt.
 * Dépendances : src/config/constants.js, factions, terrain, src/core/min-heap.js, noise, src/state/entity-store.js.
 */

import { DX4, DY4 } from '../config/constants.js';
import {
  BOT_NAMES,
  BOT_PALETTES,
  computeFactionCounts,
  NATION_NAMES,
  NATION_PALETTES,
  PLAYER_PALETTE,
} from '../config/factions.js';
import { getTerrainMeta, isPassableTerrain } from '../config/terrain.js';
import { MinHeap } from '../core/min-heap.js';
import { createRng } from '../core/noise.js';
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

  const visited = new Uint8Array(width * height);
  const heap = new MinHeap();
  heap.push({ idx: startIdx, score: 0 });
  visited[startIdx] = 1;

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
      if (visited[nIdx] || state.ownerGrid[nIdx] !== 0) continue;
      visited[nIdx] = 1;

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

export function populateWorldFactions(state) {
  if (!state.map) return;

  const freshSeed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  state.rng = createRng(freshSeed);

  state.ownerGrid.fill(0);
  state.frontHeat.fill(0);
  state.clashGrid.fill(0);
  state.ships = [];
  state.entities = [state.player];
  state.entityById.clear();
  state.entityById.set(1, state.player);
  resetEntityState(state.player, state.map.width, state.map.height);

  const { width, height, terrain } = state.map;
  const { nations: targetNations, bots: targetBots } = computeFactionCounts(
    state.sizeKey,
    state.difficulty
  );

  const goodSites = [];
  const fallbackSites = [];
  const step = 7;
  for (let y = 14; y < height - 14; y += step) {
    for (let x = 14; x < width - 14; x += step) {
      const jx = Math.max(10, Math.min(width - 11, x + Math.floor((state.rng() - 0.5) * step)));
      const jy = Math.max(10, Math.min(height - 11, y + Math.floor((state.rng() - 0.5) * step)));
      // Sites fertiles et praticables d'abord (plaine, forêt, littoral), puis biomes rudes mais vivables
      const meta = getTerrainMeta(terrain[jy * width + jx]);
      if (!meta.passable) continue;
      if (meta.capWeight >= 1.0 && meta.moveCost <= 1.3) {
        goodSites.push({ x: jx, y: jy });
      } else if (meta.capWeight >= 0.65 && meta.moveCost < 3) {
        fallbackSites.push({ x: jx, y: jy });
      }
    }
  }

  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(state.rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  };
  shuffle(goodSites);
  shuffle(fallbackSites);
  const candidates = goodSites.concat(fallbackSites);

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
  shuffle(botPalettes);

  let nextId = 2;

  const nationMinDist = Math.max(30, Math.min(width, height) * (0.135 + state.rng() * 0.032));
  const nationMinDistSq = nationMinDist * nationMinDist;

  let nationsPlaced = 0;
  for (let pass = 0; pass < 2 && nationsPlaced < targetNations; pass++) {
    const distSq = pass === 0 ? nationMinDistSq : nationMinDistSq * 0.52;
    for (let i = 0; i < candidates.length && nationsPlaced < targetNations; i++) {
      const c = candidates[i];
      if (state.ownerGrid[c.y * width + c.x] !== 0) continue;

      let tooClose = false;
      for (let p = 0; p < placed.length; p++) {
        const dx = c.x - placed[p].x;
        const dy = c.y - placed[p].y;
        if (dx * dx + dy * dy < distSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const ent = createEntityRecord(state, {
        id: nextId++,
        name: nationNames[nationsPlaced % nationNames.length],
        type: 'nation',
        palette: nationPalettes[nationsPlaced % nationPalettes.length],
      });

      const claimed = seedCluster(state, ent, c.x, c.y, 135);
      if (claimed >= 35) {
        ent.alive = true;
        ent.troops = 1000;
        recomputeEntityStats(state, ent);
        placed.push({ x: c.x, y: c.y, isNation: true });
        nationsPlaced++;
      } else {
        wipeEntityTiles(state, ent);
        state.entities.pop();
        state.entityById.delete(ent.id);
      }
    }
  }

  const botMinDist = Math.max(14, Math.min(width, height) * (0.048 + state.rng() * 0.016));
  const botMinDistSq = botMinDist * botMinDist;
  let botsPlaced = 0;

  for (let pass = 0; pass < 2 && botsPlaced < targetBots; pass++) {
    const distSq = pass === 0 ? botMinDistSq : botMinDistSq * 0.58;
    for (let i = 0; i < candidates.length && botsPlaced < targetBots; i++) {
      const c = candidates[i];
      if (state.ownerGrid[c.y * width + c.x] !== 0) continue;

      let tooClose = false;
      for (let p = 0; p < placed.length; p++) {
        const dx = c.x - placed[p].x;
        const dy = c.y - placed[p].y;
        const limit = placed[p].isNation ? distSq * 1.22 : distSq;
        if (dx * dx + dy * dy < limit) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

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
  state.player.troops = 1000;
  recomputeEntityStats(state, state.player);
  state.state = 'PLAYING';
  state.elapsedSeconds = 0;
  state.matchOutcome = null;
  state.outcomeDismissed = false;
  state.updateLeader();
  state.territoryDirty = true;
  if (toast) toast('Capitale fondée', { logOnly: true });
  return true;
}

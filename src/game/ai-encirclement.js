/**
 * Rôle : Réactions de l'IA à l'encerclement : tenir un passage étroit avant d'être coupée, puis percer de part et d'autre du couloir qui sépare la poche du pays.
 * Exports : findNeck, rescuePockets.
 * Dépendances : constants.js, terrain.js, det-math.js, diplomacy-store.js, ai-profiles.js, intel.js, orders.js.
 */

import { DX4, DY4, POCKET_MIN_TILES } from '../config/constants.js';
import { isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { canAttackEntity } from '../state/diplomacy-store.js';
import { snapAttackRatio } from './ai-profiles.js';
import { knownForce } from './intel.js';
import { cancelEntityWave, launchEntityAttack } from './orders.js';

// Passage étroit : largeur (cases) sous laquelle il inquiète, terres qu'il faut derrière lui, distance où l'on regarde
const NECK_WIDTH = 7;
const NECK_MIN_AHEAD = 60;
const NECK_SIGHT = 45;
const NECK_START = 5;
// Couloir ennemi entre une poche et son pays : cases explorées au plus, longueur au-delà de laquelle la poche est abandonnée
const CORRIDOR_CELLS = 9000;
const CORRIDOR_MAX = 45;
// Une offensive à moins de cette distance du couloir travaille déjà à le percer
const CORRIDOR_REACH = 26;
// Distance où une offensive ennemie barre le couloir, et troupes que coûte à peu près chaque case de sa longueur
const BLOCKADE_REACH = 40;
const COST_PER_CELL = 22;
// Effectif sous lequel une garnison tient ses murs au lieu de sortir, part qui tente la sortie
const SALLY_MIN = 150;
const SALLY_SHARE = 0.65;
// Troupes par case à partir desquelles des murs peuvent tenir : en dessous, la garnison condamnée préfère tenter la sortie
const WALLS_DENSITY = 3;
// Couloir assez court pour que la sortie et le secours se rejoignent vite
const JUNCTION_LENGTH = 12;
// Offensive ennemie déjà aux prises avec une des nôtres : elle ne barre plus le couloir qu'à moitié
const BUSY_WEIGHT = 0.5;
// Armée de secours : part du pays engagée au plus, et part du besoin estimé sous laquelle elle ne part pas
const RELIEF_MAX = 0.5;
const RELIEF_NERVE = 0.35;
// Région qui vaut qu'on abandonne les autres conquêtes : part du pays, ou de son armée enfermée avec elle
const VITAL_SHARE = 0.08;
const VITAL_ARMY = 0.3;

function nearestOwnTile(state, ent, x, y) {
  const { width, height } = state.map;
  let best = -1;
  let bestD2 = Infinity;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const nx = Math.round(x) + dx;
      const ny = Math.round(y) + dy;
      const d2 = dx * dx + dy * dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height || d2 >= bestD2) continue;
      if (state.ownerGrid[ny * width + nx] !== ent.id) continue;
      bestD2 = d2;
      best = ny * width + nx;
    }
  }
  return best;
}

/**
 * Passage le plus étroit entre la pointe d'une avancée (x, y) et le reste du pays : milieu { x, y } du goulet, ou null.
 * On remonte ses propres terres rang par rang depuis la pointe : un rang court entre deux zones larges est un goulet.
 */
export function findNeck(state, ent, x, y) {
  const { width } = state.map;
  const start = nearestOwnTile(state, ent, x, y);
  if (start < 0) return null;
  const seen = new Set([start]);
  let rank = [start];
  let ahead = 0;
  let neck = null;
  for (let depth = 0; depth < NECK_SIGHT && rank.length > 0; depth++) {
    if (depth >= NECK_START && ahead >= NECK_MIN_AHEAD && rank.length <= NECK_WIDTH && (!neck || rank.length < neck.width)) {
      const mid = rank[rank.length >> 1];
      neck = { x: mid % width, y: (mid / width) | 0, width: rank.length, before: ahead };
    }
    ahead += rank.length;
    const next = [];
    for (const idx of rank) {
      const cx = idx % width;
      for (let d = 0; d < 4; d++) {
        const nIdx = idx + DX4[d] + DY4[d] * width;
        if ((cx === 0 && DX4[d] < 0) || (cx === width - 1 && DX4[d] > 0) || state.ownerGrid[nIdx] !== ent.id || seen.has(nIdx)) continue;
        seen.add(nIdx);
        next.push(nIdx);
      }
    }
    rank = next;
  }
  // Un cul-de-sac n'est pas un goulet : il faut du pays de l'autre côté
  return neck && ahead - neck.before >= NECK_MIN_AHEAD ? neck : null;
}

// Plus court chemin de la poche au reste du pays, par les terres d'ennemis qu'on peut attaquer ; ses deux bouts et leurs maîtres
function findCorridor(state, ent, pocket) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  const { grid } = state.pockets;
  const allowed = new Map();
  const canCross = (id) => {
    if (!allowed.has(id)) allowed.set(id, canAttackEntity(state, ent.id, id).ok);
    return allowed.get(id);
  };
  const from = new Map();
  const queue = [];
  const visit = (idx, prev) => {
    if (from.has(idx) || !isPassableTerrain(terrain[idx])) return;
    const id = owner[idx];
    if (id === 0 || id === ent.id || !canCross(id)) return;
    from.set(idx, prev);
    queue.push(idx);
  };
  for (let y = Math.max(0, ent.minY); y <= Math.min(height - 1, ent.maxY); y++) {
    for (let x = Math.max(0, ent.minX); x <= Math.min(width - 1, ent.maxX); x++) {
      const idx = y * width + x;
      if (grid[idx] !== pocket.id || owner[idx] !== ent.id) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX4[d];
        const ny = y + DY4[d];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) visit(ny * width + nx, -1);
      }
    }
  }
  for (let head = 0; head < queue.length && head < CORRIDOR_CELLS; head++) {
    const idx = queue[head];
    const x = idx % width;
    const y = (idx / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (owner[nIdx] !== ent.id) {
        visit(nIdx, idx);
        continue;
      }
      if (grid[nIdx] !== 0) continue;
      let exit = idx;
      let length = 1;
      while (from.get(exit) !== -1) {
        exit = from.get(exit);
        length++;
      }
      return {
        length,
        exit: { x: exit % width, y: (exit / width) | 0, ownerId: owner[exit] },
        entry: { x, y, ownerId: owner[idx] },
      };
    }
  }
  return null;
}

const isNear = (wave, point, reach = CORRIDOR_REACH) => DMath.sq(wave.frontX - point.x) + DMath.sq(wave.frontY - point.y) < reach * reach;

// Troupes à battre pour ouvrir le couloir, telles que la faction les juge : les offensives des assiégeants à proximité
function judgeBlockade(state, ent, pocket, { exit, entry, length }) {
  let force = length * COST_PER_CELL;
  for (const id of pocket.besiegers) {
    const foe = state.getEntity(id);
    if (!foe || !foe.alive) continue;
    for (const wave of foe.waves) {
      if (wave.targetOwnerId !== ent.id || !(isNear(wave, exit, BLOCKADE_REACH) || isNear(wave, entry, BLOCKADE_REACH))) continue;
      force += knownForce(state, ent, foe, wave.remainingTroops) * (wave.inClash ? BUSY_WEIGHT : 1);
    }
  }
  return force;
}

// Attaque un bout du couloir, le regard tourné vers l'autre bout
function drill(state, ent, end, goal, share, toast) {
  const res = launchEntityAttack(state, ent, end.ownerId, end.x, end.y, snapAttackRatio(share), 0, toast);
  if (!res.ok) return false;
  const wave = ent.waves.find((w) => w.targetOwnerId === end.ownerId && w.focusX === end.x && w.focusY === end.y);
  if (wave) {
    wave.focusX = goal.x;
    wave.focusY = goal.y;
  }
  return true;
}

// Rappelle des offensives, sauf celles qui sont en train de gagner nettement
function recall(state, ent, waves) {
  for (const wave of waves) {
    if (wave.inClash && wave.remainingTroops > wave.clashOpponent.remainingTroops * 1.5) continue;
    cancelEntityWave(state, ent, ent.waves.indexOf(wave));
  }
}

const countTroops = (waves) => waves.reduce((sum, w) => sum + w.remainingTroops, 0);

/**
 * Une faction coupée de l'une de ses régions tente la jonction par le chemin le plus court : l'armée du pays vient au secours si
 * elle s'en croit capable ; la garnison sort si elle en a la force, si le secours est proche ou si ses murs ne tiendraient pas.
 * wits.rescue : chance d'y penser à chaque réflexion.
 */
export function rescuePockets(state, ent, wits, toast = null) {
  if (ent.cutTiles === 0) return false;
  let hasActed = false;
  for (const pocket of state.pockets.byId.values()) {
    if (pocket.owner !== ent || state.rng() >= wits.rescue) continue;
    const sallies = ent.waves.filter((w) => w.pocket === pocket);
    const armed = pocket.troops + countTroops(sallies);
    if (pocket.tileCount < POCKET_MIN_TILES && armed < SALLY_MIN) continue;
    const corridor = findCorridor(state, ent, pocket);
    if (!corridor || corridor.length > CORRIDOR_MAX) continue;
    const { exit, entry } = corridor;
    const blockade = judgeBlockade(state, ent, pocket, corridor);

    const isVital = pocket.tileCount > ent.tileCount * VITAL_SHARE || armed > ent.troops * VITAL_ARMY;
    const relief = countTroops(ent.waves.filter((w) => w.pocket !== pocket && w.targetOwnerId === entry.ownerId && isNear(w, entry)));
    let isHelpComing = relief > 0;
    // Une région importante mérite qu'on soutienne le secours tant qu'il piétine ; pour les autres, une tentative suffit
    if (!isHelpComing || (isVital && relief < blockade)) {
      const missing = blockade - relief;
      const canRelieve = (troops) => relief + troops * RELIEF_MAX >= blockade * RELIEF_NERVE;
      const others = ent.waves.filter((w) => !w.pocket && !isNear(w, entry));
      if (isVital && !canRelieve(ent.troops) && canRelieve(ent.troops + countTroops(others) * 0.6)) recall(state, ent, others);
      if (canRelieve(ent.troops) && drill(state, ent, entry, exit, Math.min(RELIEF_MAX, Math.max(0.15, missing / Math.max(1, ent.troops))), toast)) {
        isHelpComing = true;
        hasActed = true;
      }
    }
    const canHold = armed >= pocket.tileCount * WALLS_DENSITY;
    const isJunctionNear = isHelpComing && corridor.length <= JUNCTION_LENGTH;
    const willSally = armed >= SALLY_MIN && (isJunctionNear || !canHold || armed * SALLY_SHARE >= blockade * RELIEF_NERVE);
    if (!willSally || sallies.some((w) => w.targetOwnerId === exit.ownerId && isNear(w, exit))) continue;
    recall(state, ent, sallies);
    if (drill(state, ent, exit, entry, SALLY_SHARE, toast)) hasActed = true;
  }
  return hasActed;
}

/**
 * Rôle : Lecture imparfaite du terrain par l'IA : secteur d'attaque praticable, terres riches, bouclier des barrières, erreurs humaines rares.
 * Exports : terrainJudgment, isTerrainMisread, pickAttackSector, scoreExpansionTile, findLandAcrossIce, terrainShield, terrainFactorFor.
 * Dépendances : src/config/terrain.js, src/state/entity-store.js, seasons.js, front-sectors.js, det-math.js.
 */

import { getTerrainMeta, isIceSheet, isPassableTerrain } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { getTileCapWeight } from '../state/entity-store.js';
import { seasonalMoveMult } from './seasons.js';
import { getCanonicalSectors } from './front-sectors.js';

// Défense lue pour une tuile infranchissable ou aquatique sur la route d'une vague : un mur, pas un passage
const WALL_DEFENSE = 3.2;
const LOOK_STEPS = [3, 6, 10];
// Portée du regard de l'IA par-delà un bras de mer gelé
const ICE_SIGHT = 36;
// Jugement des tribus : peu organisées, elles se trompent plus souvent qu'une nation
const TRIBE_JUDGMENT = { misread: 0.12, noise: 0.3 };

// Qualité de lecture du terrain d'une nation : erreur rare (difficulté × tempérament) et flou permanent d'appréciation
export function terrainJudgment(profile, arch) {
  if (!profile) return TRIBE_JUDGMENT;
  const misread = (profile.terrainMisread ?? 0.07) * (arch?.misreadMult ?? 1);
  return { misread: Math.min(0.3, misread), noise: profile.terrainNoise ?? 0.224 };
}

// Tirage d'une erreur de lecture (rng de la simulation : parties rejouables)
export function isTerrainMisread(state, judgment) {
  return judgment.misread > 0 && state.rng() < judgment.misread;
}

function tileDefense(state, x, y) {
  const { width, height, terrain } = state.map;
  if (x < 0 || x >= width || y < 0 || y >= height) return WALL_DEFENSE;
  const tid = terrain[y * width + x];
  return isPassableTerrain(tid) ? getTerrainMeta(tid).defense : WALL_DEFENSE;
}

function tileRichness(state, x, y) {
  const { width, height, terrain } = state.map;
  if (x < 0 || x >= width || y < 0 || y >= height) return 0;
  const idx = y * width + x;
  return isPassableTerrain(terrain[idx]) ? getTileCapWeight(state.map, idx) : 0;
}

// Même barème que l'ancienne lecture moyenne du front : terrain facile 1.05, accidenté 0.8, forteresse 0.54
export function terrainFactorFor(avgDef, isStagnant) {
  if (avgDef > 2.3) return isStagnant ? 0.72 : 0.54;
  if (avgDef > 1.55) return isStagnant ? 0.88 : 0.8;
  return 1.05;
}

// Choisit, parmi les secteurs du front commun, celui où le terrain ennemi (ligne de front et arrière immédiat)
// résiste le moins et cache les terres les plus riches : l'IA contourne montagnes et grands fleuves.
export function pickAttackSector(state, attacker, target, judgment = TRIBE_JUDGMENT) {
  const { sectors, aIsSideA } = getCanonicalSectors(state, attacker, target);
  if (sectors.length === 0) return null;
  // Bévue : l'IA fonce sur le front principal en sous-estimant le relief, comme un général trop sûr de lui
  const blunder = isTerrainMisread(state, judgment);
  let best = null;
  for (let s = 0; s < sectors.length; s++) {
    const sec = sectors[s];
    const enemyPts = aIsSideA ? sec.enemyPoints : sec.points;
    const ownPts = aIsSideA ? sec.points : sec.enemyPoints;
    if (!enemyPts || enemyPts.length === 0) continue;

    const stride = Math.max(1, Math.floor(enemyPts.length / 32));
    let defSum = 0;
    let n = 0;
    let ex = 0;
    let ey = 0;
    for (let i = 0; i < enemyPts.length; i += stride) {
      defSum += tileDefense(state, enemyPts[i].x, enemyPts[i].y);
      ex += enemyPts[i].x;
      ey += enemyPts[i].y;
      n++;
    }
    ex /= n;
    ey /= n;

    // Direction de poussée : de notre côté du front vers le leur
    let ox = attacker.labelX;
    let oy = attacker.labelY;
    if (ownPts && ownPts.length > 0) {
      ox = 0;
      oy = 0;
      for (let i = 0; i < ownPts.length; i++) {
        ox += ownPts[i].x;
        oy += ownPts[i].y;
      }
      ox /= ownPts.length;
      oy /= ownPts.length;
    }
    let dx = ex - ox;
    let dy = ey - oy;
    const len = DMath.hypot(dx, dy);
    if (len < 0.5) {
      dx = ex - attacker.labelX;
      dy = ey - attacker.labelY;
    }
    const norm = DMath.hypot(dx, dy) || 1;
    dx /= norm;
    dy /= norm;

    // Regard au-delà de la ligne : un fleuve ou une crête juste derrière arrêterait la vague
    let aheadMax = 0;
    let rich = 0;
    for (let k = 0; k < LOOK_STEPS.length; k++) {
      const px = Math.round(ex + dx * LOOK_STEPS[k]);
      const py = Math.round(ey + dy * LOOK_STEPS[k]);
      aheadMax = Math.max(aheadMax, tileDefense(state, px, py));
      rich += tileRichness(state, px, py);
    }
    rich /= LOOK_STEPS.length;

    const frontDef = defSum / n;
    const avgDef = frontDef * 0.65 + aheadMax * 0.35;
    // Appréciation humaine : deux secteurs proches peuvent être confondus
    const noise = judgment.noise > 0 ? (state.rng() - 0.5) * 2 * judgment.noise : 0;
    const score = blunder
      ? sec.count
      : -avgDef * 1.6 + rich * 0.8 + DMath.log(1 + sec.count) * 0.35 + noise;
    if (!best || score > best.score) {
      const anchor = enemyPts[Math.floor(enemyPts.length / 2)];
      // Une bévue fait croire le terrain praticable : l'attaque part quand même
      const readDef = blunder ? Math.min(avgDef, 1.2) : avgDef;
      best = { x: anchor.x, y: anchor.y, avgDef: readDef, richness: rich, count: sec.count, score, blunder };
    }
  }
  return best;
}

// Attrait d'une terre libre en bordure : richesse de la tuile et de ce qui s'étend derrière, moins la lenteur du terrain
export function scoreExpansionTile(state, x, y, dx, dy) {
  const { width, terrain } = state.map;
  const meta = getTerrainMeta(terrain[y * width + x]);
  let rich = getTileCapWeight(state.map, y * width + x);
  for (let k = 0; k < LOOK_STEPS.length; k++) {
    rich += tileRichness(state, x + dx * LOOK_STEPS[k], y + dy * LOOK_STEPS[k]);
  }
  // Une terre enneigée ou embourbée cette saison attire moins : l'IA attend le dégel pour s'y étendre
  return rich / (LOOK_STEPS.length + 1) - meta.moveCost * seasonalMoveMult(state, y * width + x) * 0.18;
}

// Terre libre en vue de l'autre côté de la glace, droit devant : seule raison pour l'IA de s'aventurer sur la banquise ou un lac gelé
export function findLandAcrossIce(state, x, y, dx, dy) {
  const { width, height, terrain } = state.map;
  for (let k = 3; k <= ICE_SIGHT; k += 3) {
    const nx = x + dx * k;
    const ny = y + dy * k;
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return null;
    const idx = ny * width + nx;
    if (isIceSheet(terrain[idx])) continue;
    if (!isPassableTerrain(terrain[idx]) || state.ownerGrid[idx] !== 0) return null;
    return { x: nx, y: ny, dist: k };
  }
  return null;
}

// Protection naturelle de nos tuiles autour d'un point menacé : 1 en plaine, jusqu'à ~2.2 derrière un fleuve ou une crête
export function terrainShield(state, ownerId, cx, cy, judgment = null) {
  const { width, height, terrain } = state.map;
  const owner = state.ownerGrid;
  let sum = 0;
  let n = 0;
  for (let oy = -4; oy <= 4; oy += 2) {
    for (let ox = -4; ox <= 4; ox += 2) {
      const x = Math.round(cx) + ox;
      const y = Math.round(cy) + oy;
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      const idx = y * width + x;
      if (owner[idx] !== ownerId || !isPassableTerrain(terrain[idx])) continue;
      sum += getTerrainMeta(terrain[idx]).defense;
      n++;
    }
  }
  if (n === 0) return 1;
  const shield = Math.max(1, Math.min(2.2, sum / n));
  // Erreur de jugement : tantôt une confiance aveugle dans le fleuve, tantôt une panique qui l'ignore
  if (judgment && isTerrainMisread(state, judgment)) {
    return state.rng() < 0.5 ? Math.min(2.6, shield * 1.45) : 1;
  }
  return shield;
}

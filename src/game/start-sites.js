/**
 * Rôle : Sites de départ : recensement des terres vivables, écarts entre factions selon l'espacement choisi, capitale du joueur tirée au hasard.
 * Exports : collectStartSites, spacingBase, isClearOf, findGroupSite, createFarthestPicker, pickPlayerSite.
 * Dépendances : src/config/factions.js (START_SPACING), src/config/terrain.js, src/state/entity-store.js, det-math.js.
 */

import { START_SPACING } from '../config/factions.js';
import { getTerrainMeta } from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { getTileCapWeight } from '../state/entity-store.js';

const SITE_STEP = 7;
// Capitale au hasard : taille de la masse terrestre et part de l'écart habituel aux voisins, relâchées à chaque passe
const PLAYER_PASSES = [
  { land: 2500, gap: 1 },
  { land: 1200, gap: 0.75 },
  { land: 500, gap: 0.5 },
  { land: 135, gap: 0.3 },
];

/** Sites fertiles et praticables d'abord (plaine, forêt, littoral, vallée de steppe), puis terres rudes mais vivables, chacun mélangé. */
export function collectStartSites(state, shuffle) {
  const { width, height, terrain } = state.map;
  const goodSites = [];
  const fallbackSites = [];
  for (let y = 14; y < height - 14; y += SITE_STEP) {
    for (let x = 14; x < width - 14; x += SITE_STEP) {
      const jx = Math.max(10, Math.min(width - 11, x + Math.floor((state.rng() - 0.5) * SITE_STEP)));
      const jy = Math.max(10, Math.min(height - 11, y + Math.floor((state.rng() - 0.5) * SITE_STEP)));
      const meta = getTerrainMeta(terrain[jy * width + jx]);
      if (!meta.passable) continue;
      const yields = getTileCapWeight(state.map, jy * width + jx);
      if (yields >= 1.0 && meta.moveCost <= 1.3) {
        goodSites.push({ x: jx, y: jy });
      } else if (yields >= 0.65 && meta.moveCost < 3) {
        fallbackSites.push({ x: jx, y: jy, rough: true });
      }
    }
  }
  shuffle(goodSites);
  shuffle(fallbackSites);
  return goodSites.concat(fallbackSites);
}

/** Écart de référence entre nations sur cette carte ; roll (0 à 1) le fait varier d'une partie à l'autre. */
export function spacingBase(map, roll) {
  return Math.max(30, Math.min(map.width, map.height) * (0.135 + roll * 0.032));
}

/** Vrai si le site respecte la distance (au carré) avec toutes les factions posées ; nationGain l'augmente face aux nations. */
export function isClearOf(site, placed, distSq, nationGain = 1) {
  for (let p = 0; p < placed.length; p++) {
    const dx = site.x - placed[p].x;
    const dy = site.y - placed[p].y;
    if (dx * dx + dy * dy < (placed[p].isNation ? distSq * nationGain : distSq)) return false;
  }
  return true;
}

/** Départs serrés : premier site libre voisin de `seed`, sur la même terre, sans coller aux autres factions. */
export function findGroupSite(state, sites, placed, seed, base) {
  const { group } = START_SPACING.tight;
  const { width, landComponent } = state.map;
  const reach = base * group.far;
  const near = base * group.near;
  const comp = landComponent[seed.y * width + seed.x];
  return sites.find((c) => {
    const idx = c.y * width + c.x;
    return (
      state.ownerGrid[idx] === 0 &&
      landComponent[idx] === comp &&
      DMath.hypot(c.x - seed.x, c.y - seed.y) <= reach &&
      isClearOf(c, placed, near * near)
    );
  }) || null;
}

// Surface de chaque masse terrestre, rangée par numéro
function measureLands(landComponent) {
  const sizes = new Int32Array(65536);
  for (let i = 0; i < landComponent.length; i++) sizes[landComponent[i]]++;
  sizes[0] = 0;
  return sizes;
}

/** Départs larges : renvoie un tirage donnant à chaque appel le site le plus éloigné des nations posées, une seule fois chacun. */
export function createFarthestPicker(state, sites, placed) {
  const { rough, islet, isletTiles } = START_SPACING.wide.farthest;
  const { width, landComponent } = state.map;
  const lands = measureLands(landComponent);
  const pool = sites.map((site) => {
    const land = lands[landComponent[site.y * width + site.x]];
    return { site, weight: (site.rough ? rough : 1) * (land < isletTiles ? islet : 1), used: false };
  });
  return () => {
    let best = null;
    let bestScore = -1;
    for (const entry of pool) {
      const { site } = entry;
      if (entry.used || state.ownerGrid[site.y * width + site.x] !== 0) continue;
      let nearest = width;
      for (const p of placed) nearest = Math.min(nearest, DMath.hypot(site.x - p.x, site.y - p.y));
      const score = nearest * entry.weight;
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    if (!best) return null;
    best.used = true;
    return best.site;
  };
}

/** Capitale au hasard : terre assez vaste, à distance des voisins (mais près d'une nation si les départs sont serrés). */
export function pickPlayerSite(state, human, shuffle, isUsable) {
  const { map, rules } = state;
  const { width } = map;
  // Une île que la glace relie au continent cet hiver reste une petite terre
  const landComponent = map.ice ? map.ice.baseComponent : map.landComponent;
  const sites = collectStartSites(state, shuffle);
  const others = state.entities
    .filter((e) => e.alive && e !== human)
    .map((e) => ({ x: e.labelX, y: e.labelY, isNation: e.type !== 'bot' }));
  const nations = others.filter((o) => o.isNation);

  const lands = measureLands(landComponent);

  const base = spacingBase(map, 0.5);
  const tight = rules.spacing === 'tight' && nations.length > 0;
  const nationGap = base * (tight ? START_SPACING.tight.group.near : START_SPACING[rules.spacing].dist);
  const tribeGap = Math.min(map.width, map.height) * 0.05;
  const reach = tight ? base * START_SPACING.tight.group.far : Infinity;

  // Deux tours : la proximité d'une nation n'est qu'une préférence
  for (const maxDist of tight ? [reach, Infinity] : [Infinity]) {
    for (const pass of PLAYER_PASSES) {
      const nationSq = DMath.sq(nationGap * pass.gap);
      const tribeSq = DMath.sq(tribeGap * pass.gap);
      const site = sites.find(
        (c) =>
          lands[landComponent[c.y * width + c.x]] >= pass.land &&
          isClearOf(c, nations, nationSq) &&
          isClearOf(c, others, tribeSq) &&
          (maxDist === Infinity || !isClearOf(c, nations, maxDist * maxDist)) &&
          isUsable(c.x, c.y)
      );
      if (site) return site;
    }
  }
  return null;
}

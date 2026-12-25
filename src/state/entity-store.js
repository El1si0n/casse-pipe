/**
 * Rôle : Gestion élémentaire des entités (création, reset, possession de tuiles, stats, alertes).
 * Exports : getAIProfile, createEntityRecord, resetEntityState, wipeEntityTiles, getTileCapWeight, assignTile, releaseTile, recomputeEntityStats, growPockets, recordIncomingAttack, cleanStaleAlerts.
 * Dépendances : src/config/diplomacy.js, src/config/factions.js, src/config/terrain.js, match-record.js, noise.js, det-math.js.
 */

import { WAR_FATIGUE_GROWTH } from '../config/diplomacy.js';
import { brightenRGB, DIFFICULTY_PRESETS, TRIBE_VIGOR } from '../config/factions.js';
import {
  AVERAGE_CAP_WEIGHT, FERTILITY_CAP_BONUS, getTerrainMeta, HARSH_CLIMATE, isMeltingGround, RECRUITS_BY_LAND,
} from '../config/terrain.js';
import * as DMath from '../core/det-math.js';
import { smoothstep } from '../core/noise.js';
import { noteTileTransfer } from './match-record.js';

/** Profil de difficulté d'une faction : son niveau propre (niveaux mélangés), sinon celui de la partie. */
export function getAIProfile(state, ent) {
  return DIFFICULTY_PRESETS[(ent && ent.aiLevel) || state.difficulty] || DIFFICULTY_PRESETS.normal;
}

export function createEntityRecord(state, { id, name, type, isPlayer = false, palette, aiLevel = null }) {
  const w = state.map.width;
  const h = state.map.height;
  const profile = getAIProfile(state, { aiLevel });
  const [openMin, openMax] = profile.openingDelay || [1.2, 2.6];
  const ent = {
    id,
    name, // nom complet du moment, titre compris : « Duché de Valmorne »
    baseName: name, // nom sans titre, donné une fois pour toutes (vide : pays d'un joueur sans nom)
    title: '', // titre du moment, vide avant la capitale ; réglé par game/titles.js avec rank et isFeminine
    rank: 0,
    isFeminine: false,
    branch: null, // culture du pays (config/faction-names.js), donnée avec son nom ; règle l'écriture de ce nom sur la carte
    ladder: null, // échelle de titres (config/titles.js), choisie selon le lieu de naissance par game/identities.js
    type,
    // Deux notions à ne pas confondre : tenue par un humain (même valeur sur toutes les machines, seule admise dans une
    // règle du jeu) et tenue par le joueur de cet écran (change d'une machine à l'autre, réservée aux messages et au bilan)
    isHuman: type === 'player',
    isPlayer,
    camp: 0, // camp d'une partie en coalition (0 : aucun), réglé par game/camps.js
    hasLeft: false, // humain qui a quitté la partie (son pays, s'il en a un, passe à l'IA)
    hasResigned: false, // humain qui a abandonné : l'IA garde son pays, même s'il se reconnecte
    alive: false,
    palette: {
      fill: palette.fill,
      border: palette.border,
      wave: palette.wave || brightenRGB(palette.border, 42),
      hex: palette.hex,
    },
    tileCount: 0,
    weightedTiles: 0,
    troops: 0,
    maxTroops: 3000,
    peakMaxTroops: 0,
    growthPerSec: 0,
    growthEfficiency: 0,
    sumX: 0,
    sumY: 0,
    centerX: 0,
    centerY: 0,
    labelX: 0,
    labelY: 0,
    labelDirty: true,
    minX: w,
    maxX: 0,
    minY: h,
    maxY: 0,
    waves: [],
    compCounts: new Map(),
    aiTimer: openMin + state.rng() * (openMax - openMin),
    incomingFrom: new Map(),
    regroup: new Map(), // ennemis face auxquels l'IA s'est repliée -> seconde où elle pourra ressortir
    warFatigue: 0, // lassitude de guerre (0 à 1), nations seulement
    cutTiles: 0, // cases prises dans des poches encerclées, que troops et maxTroops ne comptent pas (state/pocket-store.js)
    cutWeight: 0, // poids de ces cases dans le plafond de troupes
    landYield: 0, // recrues par seconde et par unité de recruitingLand, à plein rendement
    lostToId: 0, // faction qui lui a pris sa dernière case perdue (0 : aucune, ou case rendue à la nature)
    landRev: 0, // change à chaque case gagnée ou perdue : dit si une recherche mémorisée tient toujours
    announcedAttacks: new Map(),
    breath: 760 + Math.floor(state.rng() * 680), // souffle d'une tribu : cases tenues avant que ses expansions ne s'espacent
    tribeTemper: null, // caractère d'une tribu (config/factions.js), donné avec son nom par game/identities.js
    personality: 0.78 + state.rng() * 0.44,
    aiLevel,
    archetype: null,
    truceTemper: null,
    restlessness: 0,
  };
  state.entities.push(ent);
  state.entityById.set(id, ent);
  return ent;
}

export function resetEntityState(ent, mapWidth, mapHeight) {
  ent.alive = false;
  ent.tileCount = 0;
  ent.weightedTiles = 0;
  ent.troops = 0;
  ent.peakMaxTroops = 0;
  ent.sumX = 0;
  ent.sumY = 0;
  ent.centerX = 0;
  ent.centerY = 0;
  ent.labelX = 0;
  ent.labelY = 0;
  ent.labelDirty = false;
  ent.minX = mapWidth;
  ent.maxX = 0;
  ent.minY = mapHeight;
  ent.maxY = 0;
  ent.waves = [];
  ent.compCounts.clear();
  ent.incomingFrom.clear();
  ent.regroup.clear();
  ent.cutTiles = 0;
  ent.cutWeight = 0;
  ent.warFatigue = 0;
  ent.lostToId = 0;
  ent.landRev++;
  ent.announcedAttacks.clear();
}

export function wipeEntityTiles(state, ent) {
  if (ent.tileCount === 0) return;
  const w = state.map.width;
  for (let y = ent.minY; y <= ent.maxY; y++) {
    const row = y * w;
    for (let x = ent.minX; x <= ent.maxX; x++) {
      if (state.ownerGrid[row + x] === ent.id) {
        state.ownerGrid[row + x] = 0;
      }
    }
  }
  resetEntityState(ent, w, state.map.height);
}

// Part de sa capacité que garde une terre sous un climat glacé ou aride (1 : climat clément) ; grip, sa sensibilité
function climateYield(map, idx, grip) {
  if (!grip || !map.temperature) return 1;
  const { cold, dry, both } = HARSH_CLIMATE;
  const t = map.temperature[idx];
  const m = map.moisture[idx];
  if (t >= cold.from && m >= dry.from) return 1;
  const frost = cold.loss * smoothstep(cold.from, cold.to, t);
  const thirst = dry.loss * smoothstep(dry.from, dry.to, m);
  return 1 - grip * (Math.max(frost, thirst) + both * Math.min(frost, thirst));
}

/** Poids d'une tuile dans le plafond de troupes : ce que nourrit son terrain sous ce climat, plus la fertilité de son sol. Il ne change pas de la partie. */
export function getTileCapWeight(map, idx) {
  const { capWeight, climateGrip } = getTerrainMeta(map.terrain[idx]);
  const fert = map.fertility ? map.fertility[idx] / 255 : 0;
  return capWeight * climateYield(map, idx, climateGrip) + FERTILITY_CAP_BONUS * fert;
}

// Retire une tuile des comptes de son propriétaire
function detachTile(prevOwner, x, y, capW, compId, takerId) {
  prevOwner.lostToId = takerId;
  prevOwner.tileCount = Math.max(0, prevOwner.tileCount - 1);
  prevOwner.weightedTiles = Math.max(0, prevOwner.weightedTiles - capW);
  prevOwner.sumX -= x;
  prevOwner.sumY -= y;
  prevOwner.labelDirty = true;
  prevOwner.landRev++;
  if (compId > 0) {
    const prevC = prevOwner.compCounts.get(compId) || 0;
    if (prevC <= 1) prevOwner.compCounts.delete(compId);
    else prevOwner.compCounts.set(compId, prevC - 1);
  }
  if (prevOwner.tileCount > 0) {
    prevOwner.centerX = prevOwner.sumX / prevOwner.tileCount;
    prevOwner.centerY = prevOwner.sumY / prevOwner.tileCount;
  }
}

// Rend une tuile à la nature (dégel de la banquise) : à appeler tant que son terrain est encore celui de la possession
export function releaseTile(state, idx, x, y) {
  const prevOwner = state.entityById.get(state.ownerGrid[idx]);
  if (!prevOwner) return;
  const compId = state.map.landComponent ? state.map.landComponent[idx] : 0;
  detachTile(prevOwner, x, y, getTileCapWeight(state.map, idx) || 1.0, compId, 0);
  state.ownerGrid[idx] = 0;
  if (state.pockets.grid[idx] !== 0) state.pockets.dropTile(idx, getTileCapWeight(state.map, idx) || 1.0);
  state.frontHeat[idx] = 0;
  state.clashGrid[idx] = 0;
  state.markDirtyTile(x, y);
}

export function assignTile(state, idx, x, y, newOwner) {
  const prevId = state.ownerGrid[idx];
  if (prevId === newOwner.id) return;
  if (state.state === 'PLAYING') noteTileTransfer(state.record, prevId, newOwner, state.player.id);

  const capW = getTileCapWeight(state.map, idx) || 1.0;
  const compId = state.map.landComponent ? state.map.landComponent[idx] : 0;

  if (prevId !== 0) {
    const prevOwner = state.entityById.get(prevId);
    if (prevOwner) detachTile(prevOwner, x, y, capW, compId, newOwner.id);
  } else if (isMeltingGround(state.map.terrain[idx])) {
    // Seule la glace occupée compte dans les parts de terres : la glace déserte ne dilue pas les conquêtes
    state.map.totalPassableLand++;
  }

  if (state.pockets.grid[idx] !== 0) state.pockets.dropTile(idx, getTileCapWeight(state.map, idx) || 1.0);
  state.ownerGrid[idx] = newOwner.id;
  state.heldSince[idx] = state._simTick;
  newOwner.tileCount++;
  newOwner.weightedTiles += capW;
  if (compId > 0) {
    newOwner.compCounts.set(compId, (newOwner.compCounts.get(compId) || 0) + 1);
  }
  newOwner.sumX += x;
  newOwner.sumY += y;
  newOwner.centerX = newOwner.sumX / newOwner.tileCount;
  newOwner.centerY = newOwner.sumY / newOwner.tileCount;
  newOwner.labelDirty = true;
  newOwner.landRev++;
  if (x < newOwner.minX) newOwner.minX = x;
  if (x > newOwner.maxX) newOwner.maxX = x;
  if (y < newOwner.minY) newOwner.minY = y;
  if (y > newOwner.maxY) newOwner.maxY = y;

  state.markDirtyTile(x, y);
}

// Pic d'efficacité de croissance autour de 40-50% de capacité + rebond doux sous 22% pour tous
function growthEfficiency({ troops, maxTroops }) {
  const ratio = maxTroops > 0 ? Math.min(1, troops / maxTroops) : 0;
  const bell = Math.max(0.12, 4 * ratio * (1 - ratio));
  const lowBoost = ratio < 0.22 ? 0.3 * (1 - ratio / 0.22) + 0.08 : 0;
  return Math.min(1, bell + lowBoost);
}

// Étendue qui compte pour le recrutement : le nombre de cases, corrigé pour moitié par ce qu'elles nourrissent
function recruitingLand(tiles, weight) {
  return (1 - RECRUITS_BY_LAND) * tiles + (RECRUITS_BY_LAND * weight) / AVERAGE_CAP_WEIGHT;
}

export function recomputeEntityStats(state, ent) {
  if (!ent.alive) {
    ent.growthPerSec = 0;
    ent.growthEfficiency = 0;
    return;
  }

  const isBot = ent.type === 'bot';

  const effectiveArea = Math.max(0, ent.weightedTiles);
  ent.maxTroops = isBot
    ? Math.round(1280 + effectiveArea * 7.2)
    : Math.round(2000 + effectiveArea * 10);
  if (ent.maxTroops > (ent.peakMaxTroops || 0)) {
    ent.peakMaxTroops = ent.maxTroops;
  }

  // Chaque poche encerclée a son propre plafond, pris sur celui du pays
  if (ent.cutTiles > 0) ent.maxTroops = Math.round(ent.maxTroops * (1 - ent.cutWeight / Math.max(1, ent.weightedTiles)));

  ent.growthEfficiency = growthEfficiency(ent);

  // Symétrie stricte : joueur et toutes les nations IA partagent exactement le même multiplicateur
  const mult = (isBot ? TRIBE_VIGOR[state.rules.tribeVigor].growth : 1.0) * state.rules.growth;

  let effectiveFronts = 0;
  for (let i = 0; i < ent.waves.length; i++) {
    const tid = ent.waves[i].targetOwnerId;
    if (tid === 0) continue;
    effectiveFronts += ent.incomingFrom.has(tid) ? 0.35 : 1.0;
  }
  const extraFronts = Math.max(0, effectiveFronts - 1);
  const warLoad = (effectiveFronts > 0 ? 0.06 : 0) + extraFronts * 0.11;
  const overextensionDrag = 1 / (1 + warLoad);

  const land = recruitingLand(ent.tileCount, effectiveArea);
  let baseRate = isBot
    ? (10.6 + DMath.pow(land, 0.67) * 1.08) * mult
    : (15.5 + DMath.pow(land, 0.68) * 1.58) * mult;
  // Les terres encerclées gardent leurs recrues (growPockets) : se faire couper ne crée ni ne détruit de troupes
  if (ent.cutTiles > 0) {
    ent.landYield = (baseRate * (1 - WAR_FATIGUE_GROWTH * ent.warFatigue)) / land;
    baseRate *= 1 - recruitingLand(ent.cutTiles, ent.cutWeight) / land;
  }

  ent.growthPerSec =
    ent.troops >= ent.maxTroops
      ? 0
      : baseRate * (0.24 + 0.88 * ent.growthEfficiency) * overextensionDrag * (1 - WAR_FATIGUE_GROWTH * ent.warFatigue);
}

/** Un pas de croissance des poches encerclées : chacune recrute sur ses seules terres, jusqu'à son propre plafond. */
export function growPockets(state, stepDt) {
  for (const pocket of state.pockets.byId.values()) {
    const { owner } = pocket;
    // owner.maxTroops est déjà amputé des poches : la part de celle-ci se lit sur le reste du pays
    pocket.maxTroops = (owner.maxTroops * pocket.weight) / Math.max(1, owner.weightedTiles - owner.cutWeight);
    if (pocket.troops >= pocket.maxTroops) continue;
    const gain = owner.landYield * recruitingLand(pocket.tileCount, pocket.weight) * (0.24 + 0.88 * growthEfficiency(pocket)) * stepDt;
    pocket.troops = Math.min(pocket.maxTroops, pocket.troops + gain);
  }
}

export function recordIncomingAttack(state, defender, attacker, fx, fy) {
  if (!defender || !attacker) return;
  const existing = defender.incomingFrom.get(attacker.id);
  if (existing) {
    existing.lastTick = state._simTick;
    existing.x = fx;
    existing.y = fy;
    return;
  }

  let reactDelayTicks;
  if (defender.type === 'bot') {
    reactDelayTicks = 24 + Math.floor(state.rng() * 30);
  } else {
    const profile = getAIProfile(state, defender);
    const distracted = defender.waves.some(
      (w) => w.targetOwnerId !== 0 && w.targetOwnerId !== attacker.id
    );
    const rawTicks = 24 + Math.floor(state.rng() * 44) + (distracted ? 34 : 0);
    reactDelayTicks = Math.max(12, Math.round(rawTicks * (profile.reactDelayMult || 1)));
  }

  defender.incomingFrom.set(attacker.id, {
    firstTick: state._simTick,
    lastTick: state._simTick,
    reactDelayTicks,
    x: fx,
    y: fy,
  });
}

export function cleanStaleAlerts(state) {
  if (state._simTick % 10 !== 0) return;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive || ent.incomingFrom.size === 0) continue;
    for (const [attId, alert] of ent.incomingFrom.entries()) {
      if (state._simTick - alert.lastTick > 75) {
        ent.incomingFrom.delete(attId);
      }
    }
  }
}

/**
 * Rôle : Seconde ligne de l'inspecteur selon la vue active : Paysage (effets chiffrés, zone de navigation en mer), Politique (nation, guerres, voisinage), Géographie (lecture active), précédée de l'état d'une poche encerclée.
 * Exports : describeOwnedTile, describeFreeTile.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/state/entity-store.js, src/game/camps.js, src/game/diplomacy.js, src/game/sea-hazards.js, src/game/seasons.js, src/ui/atlas-readout.js.
 */

import { getTerrainMeta, isNavigableOcean, TERRAIN } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { campName, isCampAlly } from '../game/camps.js';
import { isActivelyAtWar } from '../game/diplomacy.js';
import { seaZoneAt } from '../game/sea-hazards.js';
import { seasonalAttrition, seasonalMarchMult } from '../game/seasons.js';
import { getTileCapWeight } from '../state/entity-store.js';
import { describeAtlasTile } from './atlas-readout.js';

const DX4 = [1, -1, 0, 0];
const DY4 = [0, 0, 1, -1];
const borderCache = { key: '', value: false };

function factor(v) {
  return `×${Number(v.toFixed(2))}`;
}

// Effets chiffrés de la tuile, saison en cours comprise : défense, vitesse des colonnes à pied, usure par seconde
function terrainNumbers(world, idx, meta) {
  const march = meta.march * (world ? seasonalMarchMult(world, idx) : 1);
  const wear = (meta.attrition + (world ? seasonalAttrition(world, idx) : 0)) * 100;
  const parts = [`Déf ${factor(meta.defense)}`, `Marche ${factor(march)}`];
  if (wear > 0.05) parts.push(`Usure ${wear.toFixed(1)} %/s`);
  return parts;
}

// Repères utiles au joueur autour de la tuile : départ naval, fleuve ou lac voisin
function terrainTags(map, idx) {
  const { width, height, terrain } = map;
  const x = idx % width;
  const y = (idx / width) | 0;
  let sea = false;
  let river = false;
  let lake = false;
  for (let d = 0; d < 4; d++) {
    const nx = x + DX4[d];
    const ny = y + DY4[d];
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const t = terrain[ny * width + nx];
    if (isNavigableOcean(t)) sea = true;
    else if (t === TERRAIN.FLEUVE || t === TERRAIN.RIVER) river = true;
    else if (t === TERRAIN.LAKE) lake = true;
  }
  const tags = [];
  if (sea) tags.push("Côte d'embarquement");
  if (river && terrain[idx] !== TERRAIN.RIVER) tags.push('Rive de fleuve');
  if (lake) tags.push('Bord de lac');
  return tags;
}

function describeLandscape(engine, idx, meta, owned) {
  const map = engine.map;
  if (!meta.passable) {
    if (isNavigableOcean(map.terrain[idx])) {
      const zone = seaZoneAt(map, idx);
      return zone ? [zone.name, `Navigation ${factor(zone.speed)}`] : ['Navigable'];
    }
    return ['Infranchissable'];
  }
  const parts = terrainNumbers(engine.world, idx, meta);
  if (!owned) parts.push(`Capacité ${factor(getTileCapWeight(map, idx))}`);
  const tags = terrainTags(map, idx);
  parts.push(...(owned ? tags.slice(0, 1) : tags));
  return parts;
}

function namesList(names, max = 2) {
  if (names.length > max) return `${names.slice(0, max).join(', ')} +${names.length - max}`;
  return names.join(' et ');
}

// Voisinage terrestre avec le joueur, recalculé au plus une fois par seconde de partie
function sharesBorderWithPlayer(engine, ent) {
  const p = engine.player;
  if (!p || !p.alive || p.id === ent.id || !engine.shownGrid) return false;
  const key = `${ent.id}|${p.id}|${Math.floor(engine.elapsedSeconds)}`;
  if (borderCache.key === key) return borderCache.value;
  const grid = engine.shownGrid;
  const { width, height } = engine.map;
  let found = false;
  for (let y = 0; y < height && !found; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const o = grid[row + x];
      if (o !== ent.id && o !== p.id) continue;
      const other = o === ent.id ? p.id : ent.id;
      if ((x + 1 < width && grid[row + x + 1] === other) || (y + 1 < height && grid[row + width + x] === other)) {
        found = true;
        break;
      }
    }
  }
  borderCache.key = key;
  borderCache.value = found;
  return found;
}

// Vue Politique : nature de la faction, part des terres, alliances publiques, guerres en cours et voisinage
function describePolitics(engine, ent) {
  const human = ent.isHuman && !ent.isPlayer;
  const out = [ent.type === 'bot' ? 'Tribu' : human ? 'Joueur' : 'Nation'];
  const land = engine.map.totalPassableLand;
  // Dans le brouillard, l'étendue d'un pays étranger et ses affaires lointaines ne se devinent pas
  if (land > 0 && (!engine.fog || ent.isPlayer)) out.push(`${((ent.tileCount / land) * 100).toFixed(1)} % des terres`);
  if (engine.state !== 'PLAYING') return out;
  // Un camp adverse se nomme : la liste de ses membres serait trop longue. « Allié » dit déjà le nôtre
  if (ent.camp > 0) {
    if (!ent.isPlayer && !isCampAlly(ent, engine.player)) out.push(campName(ent.camp));
  } else if (ent.type !== 'bot') {
    const allies = [];
    for (const id of engine.getEntityAllyIds(ent.id)) {
      const ally = engine.getEntity(id);
      if (ally && ally.alive && engine.hasMetPlayer(ally)) allies.push(ally.isPlayer ? 'vous' : ally.name);
    }
    if (allies.length > 0) out.push(`Allié de ${namesList(allies)}`);
  }
  const enemies = [];
  for (const other of engine.entities) {
    if (other.alive && other.id !== ent.id && engine.hasMetPlayer(other) && isActivelyAtWar(ent, other)) enemies.push(other.isPlayer ? 'vous' : other.name);
  }
  if (enemies.length > 0) out.push(`En guerre contre ${namesList(enemies)}`);
  if (!ent.isPlayer && sharesBorderWithPlayer(engine, ent)) out.push('Frontière commune avec vous');
  return out;
}

function atlasLine(engine, idx, meta) {
  return describeAtlasTile(engine.climateLens, { map: engine.map, idx, meta, season: engine.season });
}

// Partie de pays encerclée : la garnison n'est chiffrée que pour son propre pays
function describePocket(engine, ent, idx) {
  if (ent.cutTiles === 0) return [];
  const garrison = engine.pockets.garrisonAt(ent, idx);
  if (garrison === ent) return [];
  return [ent.isPlayer ? `Encerclée, ${formatTroops(garrison.troops)} troupes` : 'Encerclée'];
}

// Suite de la ligne d'un territoire, après l'en-tête commun (effectif, statut diplomatique)
export function describeOwnedTile(engine, ent, idx, meta) {
  const pocket = describePocket(engine, ent, idx);
  if (engine.viewMode === 'political') return [...pocket, ...describePolitics(engine, ent)];
  const line = engine.viewMode === 'climate' ? atlasLine(engine, idx, meta) : describeLandscape(engine, idx, meta, true);
  return [...pocket, meta.name, ...line];
}

// Infos d'une tuile sans maître (terres libres, mer, sommets), une entrée par bloc affiché
export function describeFreeTile(engine, idx, meta = getTerrainMeta(engine.map.terrain[idx])) {
  if (engine.viewMode === 'climate') return atlasLine(engine, idx, meta);
  if (engine.viewMode === 'political') return meta.passable ? [meta.name] : [];
  return describeLandscape(engine, idx, meta, false);
}

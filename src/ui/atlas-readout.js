/**
 * Rôle : Contenu de l'inspecteur propre à chaque lecture de la vue Géographie (biomes, altitude, température, humidité, vents, plaques) : la valeur lue en titre, puis ce qui l'explique.
 * Exports : describeAtlasTile, describeTerrain.
 * Dépendances : src/config/constants.js, src/config/ocean.js, src/config/terrain.js, src/game/sea-hazards.js, src/game/seasons.js, src/map/climate.js, src/map/climate-lenses.js, src/map/plate-layer.js, src/state/entity-store.js (capacité).
 */

import { SEA_LEVEL } from '../config/constants.js';
import { ABYSS_DEPTH, SEA_FEATURE, SEA_FEATURE_NAMES, SHELF_BREAK_DEPTH, TRENCH_DEPTH } from '../config/ocean.js';
import { isNavigableOcean, TERRAIN } from '../config/terrain.js';
import { seaZoneAt } from '../game/sea-hazards.js';
import { seasonalAttrition, seasonalMarchMult, tileSeasonExposure } from '../game/seasons.js';
import { coastalCurrentAt, latitudeOf, prevailingWind } from '../map/climate.js';
import { landHeightRatio } from '../map/climate-lenses.js';
import { classifyPlateBoundary } from '../map/plate-layer.js';
import { getTileCapWeight } from '../state/entity-store.js';

const COMPASS = ['est', 'nord-est', 'nord', 'nord-ouest', 'ouest', 'sud-ouest', 'sud', 'sud-est'];
// Températures moyennes annuelles indicatives : pôle vers -25 °C, 60° vers 0 °C, 45° vers 12 °C, équateur vers 27 °C
const CELSIUS_POINTS = [[0, -25], [0.42, 0], [0.61, 12], [0.78, 20], [1, 27]];
const CURRENT_PROBE = 6;
const SHADOW_REACH = 150;
const SHADOW_BARRIER = 0.18;
const BOUNDARY_REACH = 8;

// Direction d'un vecteur écran (y vers le bas) sur la rose des 8 vents
function compassName(dx, dy) {
  const a = Math.atan2(-dy, dx);
  return COMPASS[(((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8)];
}

const isElided = (name) => name === 'est' || name === 'ouest';
const fromCompass = (name) => (isElided(name) ? `de l'${name}` : `du ${name}`);
const toCompass = (name) => (isElided(name) ? `vers l'${name}` : `vers le ${name}`);

function factor(v) {
  return `×${Number(v.toFixed(2))}`;
}

function bump(x, center, half) {
  const t = (x - center) / half;
  return t * t >= 1 ? 0 : (1 - t * t) * (1 - t * t);
}

// Terrain sans la glace du moment : le climat et les fonds restent ceux de l'eau gelée
function groundAt(map, idx) {
  return (map.ground || map.terrain)[idx];
}

function isOpenSea(map, idx) {
  const t = groundAt(map, idx);
  return t === TERRAIN.DEEP_OCEAN || t === TERRAIN.SHALLOW_WATER;
}

function isInlandWater(map, idx) {
  const t = groundAt(map, idx);
  return t === TERRAIN.LAKE || t === TERRAIN.FLEUVE;
}

function formatNumber(v, step) {
  return (Math.round(v / step) * step).toLocaleString('fr-FR');
}

// Altitude affichée : échelle brute (sommets vers 6 000 m) abaissée de 500 m, retrait amorti sous 1 000 m pour garder le rivage à 0 m
function altitudeMeters(e) {
  const raw = landHeightRatio(e) * 6000;
  return raw - 500 * Math.min(1, raw / 1000);
}

// Nom du fond : relief remarquable d'abord, puis étage selon la profondeur
function seaFloorName(m, feature) {
  if (feature === SEA_FEATURE.SEAMOUNT && m <= SHELF_BREAK_DEPTH) return 'Haut-fond';
  if (feature !== SEA_FEATURE.NONE) return SEA_FEATURE_NAMES[feature];
  if (m <= SHELF_BREAK_DEPTH) return 'Plateau continental';
  if (m <= ABYSS_DEPTH) return 'Talus continental';
  if (m > TRENCH_DEPTH) return 'Fosse océanique';
  return 'Plaine abyssale';
}

function toCelsius(t) {
  const pts = CELSIUS_POINTS;
  let i = 1;
  while (i < pts.length - 1 && t > pts[i][0]) i++;
  const [x0, y0] = pts[i - 1];
  const [x1, y1] = pts[i];
  return y0 + ((t - x0) / (x1 - x0)) * (y1 - y0);
}

function wetWord(m) {
  return m < 0.15 ? 'Aride' : m < 0.35 ? 'Sec' : m < 0.65 ? 'Modéré' : m < 0.85 ? 'Humide' : 'Détrempé';
}

// Distance à la mer ouverte la plus proche sur 8 directions, plafonnée à maxDist
function seaDistance(map, x, y, maxDist) {
  const { width, height } = map;
  for (let d = 1; d <= maxDist; d++) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const nx = x + Math.round(Math.cos(a) * d);
      const ny = y + Math.round(Math.sin(a) * d);
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (isOpenSea(map, ny * width + nx)) return d;
    }
  }
  return maxDist + 1;
}

// Distance à la mer vers l'ouest sur la ligne (façade océanique, comme le calcul du climat)
function westSeaDistance(map, x, y) {
  const row = y * map.width;
  for (let d = 1; d <= 14 && x - d >= 0; d++) {
    if (map.elevation[row + x - d] <= SEA_LEVEL) return d;
  }
  return 99;
}

function hasTerrainNear(map, x, y, radius, ids) {
  const { width, height } = map;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < width && ny < height && ids.includes(groundAt(map, ny * width + nx))) return true;
    }
  }
  return false;
}

// Exposition au vent dominant : barrière de relief en amont (abri) ou pente qui monte face au vent
function windExposure(map, x, y, wind) {
  const { width, elevation } = map;
  const row = y * width;
  const e = elevation[row + x];
  const step = wind.dx > 0 ? -1 : 1;
  let maxE = e;
  for (let k = 1; k <= SHADOW_REACH; k++) {
    const nx = x + step * k;
    if (nx < 0 || nx >= width) break;
    const e2 = elevation[row + nx];
    if (e2 <= SEA_LEVEL) break;
    if (e2 > maxE) maxE = e2;
  }
  if ((maxE - e) / (1 - SEA_LEVEL) > SHADOW_BARRIER) return 'lee';
  const ux = x + step * 4;
  if (ux >= 0 && ux < width && landHeightRatio(e) > 0.2 && (e - elevation[row + ux]) / (1 - SEA_LEVEL) > 0.04) return 'windward';
  return null;
}

function seasonEffect(map, idx, season) {
  const ex = season ? tileSeasonExposure(map, idx) : null;
  if (!ex) return '';
  if (season.winter * ex.cold > 0.25) return 'Gel hivernal';
  if (season.monsoon * ex.wetTropic > 0.25) return 'Pluies de mousson';
  if (season.drought * ex.aridTropic > 0.25) return 'Saison sèche';
  return '';
}

/** Lecture Biomes : nom du terrain, puis ce qu'il change (combat, marche, effectif nourri, usure), saison en cours comprise. */
export function describeTerrain({ map, idx, meta, world }) {
  if (isNavigableOcean(map.terrain[idx])) {
    const zone = seaZoneAt(map, idx);
    return [meta.name, zone ? `Navigation ${factor(zone.speed)}` : 'Navigable'];
  }
  if (!meta.passable) return [meta.name, 'Infranchissable'];
  const march = meta.march * (world ? seasonalMarchMult(world, idx) : 1);
  const wear = (meta.attrition + (world ? seasonalAttrition(world, idx) : 0)) * 100;
  // Capacité : ce que la case nourrit vraiment, terrain, climat et fertilité réunis
  const parts = [meta.name, `Déf ${factor(meta.defense)}`, `Marche ${factor(march)}`, `Capacité ${factor(getTileCapWeight(map, idx))}`];
  if (wear > 0.05) parts.push(`Usure ${wear.toFixed(1)} %/s`);
  if (map.fertility && map.fertility[idx] / 255 > 0.2) parts.push('Terres fertiles');
  return parts;
}

function describeAltitude({ map, idx, x, y }) {
  const e = map.elevation[idx];
  if (e <= SEA_LEVEL || isOpenSea(map, idx)) {
    const meters = map.seaDepth ? map.seaDepth[idx] : 0;
    return [`${formatNumber(meters, meters < 1000 ? 10 : 50)} m de fond`, seaFloorName(meters, map.seaFeature ? map.seaFeature[idx] : 0)];
  }
  const alt = `${formatNumber(altitudeMeters(e), 50)} m`;
  if (isInlandWater(map, idx)) return [alt, "Plan d'eau"];
  // Relief local : dénivelé dans un rayon de 2 tuiles, crête ou fond de vallée si la tuile en est l'extrême
  const { width, height, elevation } = map;
  let lo = e;
  let hi = e;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const v = Math.max(SEA_LEVEL, elevation[ny * width + nx]);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const range = landHeightRatio(hi) * 6000 - landHeightRatio(lo) * 6000;
  let relief = range < 350 ? 'Plat' : range < 900 ? 'Vallonné' : range < 1800 ? 'Versant' : 'Escarpé';
  if (range >= 900 && e >= hi) relief = 'Crête';
  else if (range >= 900 && e <= lo) relief = 'Fond de vallée';
  return [alt, relief];
}

function temperatureCause(map, idx, x, y, lat) {
  if (isOpenSea(map, idx)) {
    const current = coastalCurrentAt(map, idx, CURRENT_PROBE);
    if (current === 'cold') return 'Courant froid';
    if (current === 'warm') return 'Courant chaud';
  } else {
    const altCool = landHeightRatio(map.elevation[idx]) * 0.75;
    if (altCool > 0.25) return "Rafraîchi par l'altitude";
    const west = Math.max(0, 1 - westSeaDistance(map, x, y) / 14);
    if (west * bump(lat, 0.55, 0.14) > 0.35) return 'Adouci par un courant chaud';
    if (west * bump(lat, 0.27, 0.14) > 0.35) return 'Rafraîchi par un courant froid';
    if (altCool > 0.15) return "Rafraîchi par l'altitude";
  }
  return lat < 0.12 ? 'Chaleur équatoriale' : lat < 1 / 3 ? 'Latitudes tropicales' : lat < 2 / 3 ? 'Latitudes moyennes' : 'Hautes latitudes';
}

// Écart saisonnier indicatif : nul à l'équateur, fort aux hautes latitudes et au cœur des continents, amorti en mer
function seasonalSwing(map, x, y, lat, season, sea) {
  if (!season) return 0;
  const inland = sea ? 0 : Math.min(1, seaDistance(map, x, y, 40) / 40);
  const amp = (2 + 16 * lat) * (sea ? 0.45 : 0.6 + 0.4 * inland);
  const phase = (season.index + season.progress) / 4;
  return -amp * Math.cos(2 * Math.PI * (phase - 0.875));
}

function describeTemperature({ map, idx, x, y, season }) {
  const band = map.latitudeBand;
  const t = map.temperature ? map.temperature[idx] : 0.5;
  const sea = isOpenSea(map, idx) || isInlandWater(map, idx);
  const lat = band ? latitudeOf(y / map.height, band) : 0.5;
  const floor = sea ? -2 : -60;
  const mean = Math.max(floor, toCelsius(t));
  const parts = [`${Math.round(mean)} °C en moyenne`];
  if (season) parts.push(`${season.name} ${Math.round(Math.max(floor, mean + seasonalSwing(map, x, y, lat, season, sea)))} °C`);
  if (band) parts.push(temperatureCause(map, idx, x, y, lat));
  const effect = sea ? '' : seasonEffect(map, idx, season);
  if (effect === 'Gel hivernal') parts.push(effect);
  return parts;
}

function moistureCause(map, idx, x, y, lat, m) {
  const band = map.latitudeBand;
  if (band) {
    const exposure = windExposure(map, x, y, prevailingWind(y, map.height, band));
    if (exposure === 'lee' && m < 0.45) return 'Ombre pluviométrique';
    if (exposure === 'windward' && m > 0.55) return 'Versant au vent, pluies de relief';
    if (m < 0.4 && westSeaDistance(map, x, y) < 14 && bump(lat, 0.27, 0.14) > 0.4) return 'Côte longée par un courant froid';
  }
  if (hasTerrainNear(map, x, y, 4, [TERRAIN.RIVER, TERRAIN.FLEUVE, TERRAIN.LAKE])) return 'Eau douce proche';
  const toSea = seaDistance(map, x, y, 40);
  if (toSea <= 6) return 'Air marin';
  if (band) {
    if (lat < 0.12 && m > 0.5) return 'Pluies équatoriales';
    if (Math.abs(lat - 0.27) < 0.08 && m < 0.4) return 'Ceinture subtropicale sèche';
    if (Math.abs(lat - 0.66) < 0.08 && m > 0.5) return 'Front polaire pluvieux';
  }
  return toSea > 40 ? 'Cœur continental' : '';
}

function describeMoisture({ map, idx, x, y, season }) {
  const t = map.temperature ? map.temperature[idx] : 0.5;
  if (isOpenSea(map, idx)) return ['Air marin', `Évaporation ${t < 0.3 ? 'faible' : t < 0.65 ? 'modérée' : 'forte'}`];
  if (isInlandWater(map, idx)) return 'Eau douce';
  const m = map.moisture ? map.moisture[idx] : 0.5;
  const band = map.latitudeBand;
  const lat = band ? latitudeOf(y / map.height, band) : 0.5;
  const parts = [`${formatNumber(100 + 3900 * m * m, 50)} mm/an`, wetWord(m)];
  const cause = moistureCause(map, idx, x, y, lat, m);
  if (cause) parts.push(cause);
  const effect = seasonEffect(map, idx, season);
  if (effect === 'Pluies de mousson') parts.push('Mousson en cours');
  else if (effect === 'Saison sèche') parts.push('Saison sèche en cours');
  return parts;
}

function describeWinds({ map, idx, x, y }) {
  const band = map.latitudeBand;
  if (!band) return '';
  const wind = prevailingWind(y, map.height, band);
  const parts = [];
  if (wind.strength < 0.15) {
    parts.push(wind.lat < 0.08 ? 'Pot-au-noir, calmes équatoriaux' : wind.lat < 0.5 ? 'Calmes subtropicaux' : 'Front polaire, vents variables');
  } else {
    const name = wind.cell === 0 ? 'Alizés' : wind.cell === 1 ? "Vents d'ouest" : 'Vents polaires';
    const force = wind.strength < 0.45 ? 'Faibles' : wind.strength < 0.8 ? 'Modérés' : 'Soutenus';
    parts.push(`${name} ${fromCompass(compassName(-wind.dx, -wind.dy))}`, force);
  }
  if (isOpenSea(map, idx)) {
    const current = coastalCurrentAt(map, idx, CURRENT_PROBE);
    if (current === 'cold') parts.push("Courant froid vers l'équateur");
    else if (current === 'warm') parts.push('Courant chaud vers le pôle');
  } else if (!isInlandWater(map, idx) && wind.strength >= 0.15) {
    const exposure = windExposure(map, x, y, wind);
    if (exposure === 'lee') parts.push("À l'abri du relief");
    else if (exposure === 'windward') parts.push('Versant exposé');
  }
  return parts;
}

function boundaryName(kind, P, Q) {
  if (kind === 'convergent') {
    if (P.continental && Q.continental) return 'Collision continentale';
    return P.continental || Q.continental ? 'Subduction, cordillère' : 'Arc insulaire';
  }
  if (kind === 'divergent') return P.continental && Q.continental ? 'Rift continental' : 'Dorsale océanique';
  return 'Faille transformante';
}

function describePlates({ map, x, y }) {
  const field = map.plateField;
  if (!field) return '';
  const { hw, hh, ids, plates } = field;
  const hx = Math.min(hw - 1, x >> 1);
  const hy = Math.min(hh - 1, y >> 1);
  const id = ids[hy * hw + hx];
  const P = plates[id];
  const speed = Math.hypot(P.vx, P.vy);
  const pace = speed < 0.55 ? 'lente' : speed < 0.8 ? 'modérée' : 'rapide';
  const parts = [P.continental ? 'Plaque continentale' : 'Plaque océanique', `Dérive ${toCompass(compassName(P.vx, P.vy))}, ${pace}`];
  // Frontière la plus proche dans un rayon de quelques cases demi-résolution
  let best = Infinity;
  let other = -1;
  for (let dy = -BOUNDARY_REACH; dy <= BOUNDARY_REACH; dy++) {
    for (let dx = -BOUNDARY_REACH; dx <= BOUNDARY_REACH; dx++) {
      const nx = hx + dx;
      const ny = hy + dy;
      if (nx < 0 || ny < 0 || nx >= hw || ny >= hh) continue;
      const q = ids[ny * hw + nx];
      const d = dx * dx + dy * dy;
      if (q !== id && d < best) {
        best = d;
        other = q;
      }
    }
  }
  if (other >= 0) {
    const Q = plates[other];
    const name = boundaryName(classifyPlateBoundary(P, Q), P, Q);
    parts.push(best <= 2 ? `Sur la frontière : ${name}` : `Frontière proche : ${name}`);
  }
  return parts;
}

const LENS_READERS = {
  biomes: describeTerrain,
  altitude: describeAltitude,
  temperature: describeTemperature,
  moisture: describeMoisture,
  winds: describeWinds,
  plates: describePlates,
};

// Infos de la lecture active pour la tuile idx (ctx : map, idx, meta, season, world), le titre d'abord, une entrée par bloc affiché
export function describeAtlasTile(lens, ctx) {
  const reader = LENS_READERS[lens] || describeTerrain;
  const x = ctx.idx % ctx.map.width;
  const y = (ctx.idx / ctx.map.width) | 0;
  const out = reader({ ...ctx, x, y });
  if (Array.isArray(out)) return out;
  return out ? [out] : [];
}

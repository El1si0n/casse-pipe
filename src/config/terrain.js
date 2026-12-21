/**
 * Rôle : Source unique de vérité des terrains et biomes : modificateurs de combat, coûts de route, marche, usure et palettes (paysage, politique, climat).
 * Exports : TERRAIN (dont FLEUVE), TERRAIN_META, FERTILITY_CAP_BONUS, isPassableTerrain, getTerrainMeta, getClimateColor, getMarchFactor, isNavigableOcean.
 * Dépendances : aucune.
 */

// Les identifiants <= FLEUVE sont aquatiques, ceux >= RIVER sont terrestres : tout nouveau biome terrestre se place après PEAK.
export const TERRAIN = {
  DEEP_OCEAN: 0,
  SHALLOW_WATER: 1,
  LAKE: 2,
  FLEUVE: 3,
  RIVER: 4,
  BEACH: 5,
  PLAINS: 6,
  FOREST: 7,
  HIGHLANDS: 8,
  MOUNTAIN: 9,
  PEAK: 10,
  MARSH: 11,
  STEPPE: 12,
  DESERT: 13,
  JUNGLE: 14,
  TAIGA: 15,
  TUNDRA: 16,
  GLACIER: 17,
  // Mer gelée : posée et retirée en cours de partie (game/sea-ice.js), jamais par la génération
  SEA_ICE: 18,
};

// moveCost : coût et lenteur des vagues d'assaut ; defense : résistance du défenseur ; capWeight : poids dans le plafond d'effectifs.
// routeCost : coût A* des contingents ; march : vitesse des colonnes et émissaires ; attrition : part des troupes perdue par seconde en transit.
const WATER = { passable: false, moveCost: Infinity, defense: 0, capWeight: 0, march: 1.0, attrition: 0 };

export const TERRAIN_META = {
  [TERRAIN.DEEP_OCEAN]: {
    ...WATER, id: TERRAIN.DEEP_OCEAN, name: 'Océan profond', routeCost: 1.35,
    desc: 'Infranchissable à pied',
    landscape: [23, 41, 64], political: [18, 32, 50], climate: [14, 28, 46], swatch: '#172940',
    inLegend: false, legendOrder: 0,
  },
  [TERRAIN.SHALLOW_WATER]: {
    ...WATER, id: TERRAIN.SHALLOW_WATER, name: 'Eaux côtières', routeCost: 1.35,
    desc: 'Accès maritime & débarquements',
    landscape: [33, 68, 104], political: [27, 54, 84], climate: [24, 52, 82], swatch: '#244b73',
    inLegend: true, legendOrder: 1,
  },
  [TERRAIN.LAKE]: {
    ...WATER, id: TERRAIN.LAKE, name: 'Lac', routeCost: 4.5,
    desc: 'Navigable · Barrière naturelle',
    landscape: [42, 102, 160], political: [36, 86, 134], climate: [46, 110, 170], swatch: '#2a66a0',
    inLegend: true, legendOrder: 2,
  },
  [TERRAIN.FLEUVE]: {
    ...WATER, id: TERRAIN.FLEUVE, name: 'Fleuve', routeCost: 4.5,
    desc: 'Navigable · Barrière naturelle',
    landscape: [49, 115, 176], political: [43, 102, 156], climate: [54, 124, 188], swatch: '#2e73b0',
    inLegend: true, legendOrder: 2.5,
  },
  [TERRAIN.RIVER]: {
    id: TERRAIN.RIVER, name: 'Rivière', passable: true,
    moveCost: 2.6, defense: 1.8, capWeight: 1.1, routeCost: 1.6, march: 0.52, attrition: 0,
    desc: 'Déf ×1.8 · Cap ×1.1 · Lent',
    landscape: [56, 128, 192], political: [50, 118, 178], climate: [64, 140, 206], swatch: '#3880c0',
    inLegend: true, legendOrder: 3,
  },
  [TERRAIN.BEACH]: {
    id: TERRAIN.BEACH, name: 'Littoral', passable: true,
    moveCost: 1.0, defense: 0.9, capWeight: 1.05, routeCost: 1.0, march: 1.0, attrition: 0,
    desc: 'Déf ×0.9 · Cap ×1.05 · Accès naval',
    landscape: [112, 118, 92], political: [86, 92, 76], climate: [186, 172, 128], swatch: '#70765c',
    inLegend: true, legendOrder: 4,
  },
  [TERRAIN.PLAINS]: {
    id: TERRAIN.PLAINS, name: 'Plaine', passable: true,
    moveCost: 1.0, defense: 1.0, capWeight: 1.15, routeCost: 1.0, march: 1.0, attrition: 0,
    desc: 'Déf ×1.0 · Cap ×1.15 · Rapide',
    landscape: [94, 126, 82], political: [68, 92, 64], climate: [152, 184, 98], swatch: '#5e7e52',
    inLegend: true, legendOrder: 5,
  },
  [TERRAIN.STEPPE]: {
    id: TERRAIN.STEPPE, name: 'Steppe', passable: true,
    moveCost: 0.85, defense: 0.85, capWeight: 0.9, routeCost: 0.95, march: 1.1, attrition: 0,
    desc: 'Déf ×0.85 · Cap ×0.9 · Très rapide',
    landscape: [134, 136, 88], political: [98, 100, 68], climate: [202, 186, 108], swatch: '#868858',
    inLegend: true, legendOrder: 6,
  },
  [TERRAIN.FOREST]: {
    id: TERRAIN.FOREST, name: 'Forêt', passable: true,
    moveCost: 1.2, defense: 1.25, capWeight: 1.0, routeCost: 1.18, march: 0.82, attrition: 0,
    desc: 'Déf ×1.25 · Cap ×1.0',
    landscape: [52, 84, 58], political: [42, 66, 48], climate: [60, 124, 68], swatch: '#34543a',
    inLegend: true, legendOrder: 7,
  },
  [TERRAIN.JUNGLE]: {
    id: TERRAIN.JUNGLE, name: 'Jungle', passable: true,
    moveCost: 2.2, defense: 1.6, capWeight: 0.75, routeCost: 2.0, march: 0.5, attrition: 0.008,
    desc: 'Déf ×1.6 · Cap ×0.75 · Lent · Usure',
    landscape: [32, 82, 50], political: [26, 62, 40], climate: [22, 98, 60], swatch: '#205232',
    inLegend: true, legendOrder: 8,
  },
  [TERRAIN.MARSH]: {
    id: TERRAIN.MARSH, name: 'Marais', passable: true,
    moveCost: 2.4, defense: 1.4, capWeight: 0.65, routeCost: 2.2, march: 0.46, attrition: 0.012,
    desc: 'Déf ×1.4 · Cap ×0.65 · Enlisant · Usure',
    landscape: [72, 96, 80], political: [54, 72, 62], climate: [72, 132, 124], swatch: '#486050',
    inLegend: true, legendOrder: 9,
  },
  [TERRAIN.DESERT]: {
    id: TERRAIN.DESERT, name: 'Désert', passable: true,
    moveCost: 1.5, defense: 0.8, capWeight: 0.4, routeCost: 1.8, march: 0.78, attrition: 0.02,
    desc: 'Déf ×0.8 · Cap ×0.4 · Usure forte',
    landscape: [192, 166, 116], political: [138, 122, 90], climate: [226, 186, 106], swatch: '#c0a674',
    inLegend: true, legendOrder: 10,
  },
  [TERRAIN.TAIGA]: {
    id: TERRAIN.TAIGA, name: 'Taïga', passable: true,
    moveCost: 1.45, defense: 1.35, capWeight: 0.7, routeCost: 1.35, march: 0.72, attrition: 0.004,
    desc: 'Déf ×1.35 · Cap ×0.7 · Lent',
    landscape: [46, 74, 70], political: [38, 58, 58], climate: [52, 100, 100], swatch: '#2e4a46',
    inLegend: true, legendOrder: 11,
  },
  [TERRAIN.TUNDRA]: {
    id: TERRAIN.TUNDRA, name: 'Toundra', passable: true,
    moveCost: 1.3, defense: 0.95, capWeight: 0.45, routeCost: 1.3, march: 0.8, attrition: 0.01,
    desc: 'Déf ×0.95 · Cap ×0.45 · Usure',
    landscape: [126, 132, 120], political: [96, 100, 94], climate: [152, 156, 172], swatch: '#7e8478',
    inLegend: true, legendOrder: 12,
  },
  [TERRAIN.HIGHLANDS]: {
    id: TERRAIN.HIGHLANDS, name: 'Collines', passable: true,
    moveCost: 1.85, defense: 1.7, capWeight: 0.85, routeCost: 1.45, march: 0.62, attrition: 0,
    desc: 'Déf ×1.7 · Cap ×0.85 · Lent',
    landscape: [128, 116, 88], political: [94, 86, 68], climate: [164, 142, 100], swatch: '#807458',
    inLegend: true, legendOrder: 13,
  },
  [TERRAIN.MOUNTAIN]: {
    id: TERRAIN.MOUNTAIN, name: 'Montagne', passable: true,
    moveCost: 4.0, defense: 3.0, capWeight: 0.55, routeCost: 2.6, march: 0.38, attrition: 0,
    desc: 'Déf ×3.0 · Cap ×0.55 · Très lent',
    landscape: [142, 138, 130], political: [108, 108, 112], climate: [132, 118, 106], swatch: '#8e8a82',
    inLegend: true, legendOrder: 14,
  },
  [TERRAIN.GLACIER]: {
    id: TERRAIN.GLACIER, name: 'Glacier', passable: true,
    moveCost: 3.4, defense: 1.3, capWeight: 0.2, routeCost: 4.0, march: 0.4, attrition: 0.03,
    desc: 'Déf ×1.3 · Cap ×0.2 · Très lent · Usure forte',
    landscape: [198, 216, 232], political: [146, 166, 188], climate: [236, 242, 250], swatch: '#b4cce2',
    inLegend: true, legendOrder: 15,
  },
  [TERRAIN.SEA_ICE]: {
    id: TERRAIN.SEA_ICE, name: 'Banquise', passable: true,
    moveCost: 1.1, defense: 0.7, capWeight: 0.05, routeCost: 2.4, march: 0.75, attrition: 0.006,
    desc: 'Mer gelée en hiver · Déf ×0.7 · Bloque les navires · Usure',
    landscape: [112, 140, 162], political: [84, 104, 120], climate: [112, 140, 162], swatch: '#708ca2',
    inLegend: true, legendOrder: 15.5,
  },
  [TERRAIN.PEAK]: {
    id: TERRAIN.PEAK, name: 'Sommet alpin', passable: false,
    moveCost: Infinity, defense: 5.0, capWeight: 0, routeCost: 24.0, march: 0.26, attrition: 0,
    desc: 'Infranchissable · Barrière naturelle',
    landscape: [212, 218, 226], political: [170, 176, 186], climate: [204, 204, 212], swatch: '#d4dae2',
    inLegend: true, legendOrder: 16,
  },
};

// Bonus maximal de capacité d'une tuile parfaitement fertile (fertilité 255) : plaine alluviale, delta, oasis
export const FERTILITY_CAP_BONUS = 0.7;

export function isPassableTerrain(id) {
  return Boolean(TERRAIN_META[id]?.passable);
}

export function getTerrainMeta(id) {
  return TERRAIN_META[id] || TERRAIN_META[TERRAIN.DEEP_OCEAN];
}

// Facteur de vitesse au sol des colonnes de contingents et des émissaires (1 = plaine)
// Couleur de la vue Atlas, avec repli sur le relief pour un terrain qui n'en définit pas
export function getClimateColor(id) {
  const meta = getTerrainMeta(id);
  return meta.climate || meta.landscape;
}

export function getMarchFactor(id) {
  return getTerrainMeta(id).march;
}

export function isNavigableOcean(tid) {
  return tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER || tid === TERRAIN.LAKE || tid === TERRAIN.FLEUVE;
}

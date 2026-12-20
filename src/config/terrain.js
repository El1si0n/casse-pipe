/**
 * Rôle : Source unique de vérité pour les types de terrains, modificateurs et palettes cartographiques.
 * Exports : TERRAIN, TERRAIN_META, isPassableTerrain, getTerrainMeta, isNavigableOcean.
 * Dépendances : aucune.
 */

export const TERRAIN = {
  DEEP_OCEAN: 0,
  SHALLOW_WATER: 1,
  LAKE: 2,
  RIVER: 3,
  BEACH: 4,
  PLAINS: 5,
  VALLEY: 6,
  HIGHLANDS: 7,
  MOUNTAIN: 8,
  PEAK: 9,
};

export const TERRAIN_META = {
  [TERRAIN.DEEP_OCEAN]: {
    id: TERRAIN.DEEP_OCEAN,
    name: 'Océan profond',
    passable: false,
    moveCost: Infinity,
    defense: 0,
    capWeight: 0,
    desc: 'Infranchissable à pied',
    relief: [23, 41, 64],
    tactical: [18, 32, 50],
    swatch: '#172940',
    inLegend: false,
  },
  [TERRAIN.SHALLOW_WATER]: {
    id: TERRAIN.SHALLOW_WATER,
    name: 'Eaux côtières',
    passable: false,
    moveCost: Infinity,
    defense: 0,
    capWeight: 0,
    desc: 'Accès maritime & débarquements',
    relief: [33, 68, 104],
    tactical: [27, 54, 84],
    swatch: '#244b73',
    inLegend: true,
  },
  [TERRAIN.LAKE]: {
    id: TERRAIN.LAKE,
    name: 'Lac',
    passable: false,
    moveCost: Infinity,
    defense: 0,
    capWeight: 0,
    desc: 'Barrière naturelle intérieure',
    relief: [42, 102, 160],
    tactical: [36, 86, 134],
    swatch: '#2a66a0',
    inLegend: true,
  },
  [TERRAIN.RIVER]: {
    id: TERRAIN.RIVER,
    name: 'Rivière',
    passable: true,
    moveCost: 2.6,
    defense: 1.8,
    capWeight: 1.1,
    desc: 'Déf ×1.8 · Cap ×1.1 · Lent',
    relief: [56, 128, 192],
    tactical: [50, 118, 178],
    swatch: '#3880c0',
    inLegend: true,
  },
  [TERRAIN.BEACH]: {
    id: TERRAIN.BEACH,
    name: 'Littoral',
    passable: true,
    moveCost: 1.0,
    defense: 0.9,
    capWeight: 1.05,
    desc: 'Déf ×0.9 · Cap ×1.05 · Accès naval',
    relief: [112, 118, 92],
    tactical: [86, 92, 76],
    swatch: '#70765c',
    inLegend: true,
  },
  [TERRAIN.PLAINS]: {
    id: TERRAIN.PLAINS,
    name: 'Plaine',
    passable: true,
    moveCost: 1.0,
    defense: 1.0,
    capWeight: 1.15,
    desc: 'Déf ×1.0 · Cap ×1.15 · Rapide',
    relief: [94, 126, 82],
    tactical: [68, 92, 64],
    swatch: '#5e7e52',
    inLegend: true,
  },
  [TERRAIN.VALLEY]: {
    id: TERRAIN.VALLEY,
    name: 'Forêt',
    passable: true,
    moveCost: 1.2,
    defense: 1.25,
    capWeight: 1.0,
    desc: 'Déf ×1.25 · Cap ×1.0',
    relief: [52, 84, 58],
    tactical: [42, 66, 48],
    swatch: '#34543a',
    inLegend: true,
  },
  [TERRAIN.HIGHLANDS]: {
    id: TERRAIN.HIGHLANDS,
    name: 'Collines',
    passable: true,
    moveCost: 1.85,
    defense: 1.7,
    capWeight: 0.85,
    desc: 'Déf ×1.7 · Cap ×0.85 · Lent',
    relief: [128, 116, 88],
    tactical: [94, 86, 68],
    swatch: '#807458',
    inLegend: true,
  },
  [TERRAIN.MOUNTAIN]: {
    id: TERRAIN.MOUNTAIN,
    name: 'Montagne',
    passable: true,
    moveCost: 4.0,
    defense: 3.0,
    capWeight: 0.55,
    desc: 'Déf ×3.0 · Cap ×0.55 · Très lent',
    relief: [142, 138, 130],
    tactical: [108, 108, 112],
    swatch: '#8e8a82',
    inLegend: true,
  },
  [TERRAIN.PEAK]: {
    id: TERRAIN.PEAK,
    name: 'Sommet alpin',
    passable: false,
    moveCost: Infinity,
    defense: 5.0,
    capWeight: 0,
    desc: 'Infranchissable · Barrière naturelle',
    relief: [212, 218, 226],
    tactical: [170, 176, 186],
    swatch: '#d4dae2',
    inLegend: true,
  },
};

export function isPassableTerrain(id) {
  return Boolean(TERRAIN_META[id]?.passable);
}

export function getTerrainMeta(id) {
  return TERRAIN_META[id] || TERRAIN_META[TERRAIN.DEEP_OCEAN];
}

export function isNavigableOcean(tid) {
  return tid === TERRAIN.DEEP_OCEAN || tid === TERRAIN.SHALLOW_WATER;
}

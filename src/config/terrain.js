/**
 * Rôle : Source unique de vérité des terrains et biomes : modificateurs de combat, capacité et ce qu'en retire un climat rude, coûts de route, marche, usure et palettes (paysage, politique, climat).
 * Exports : TERRAIN (dont FLEUVE et les eaux gelées), TERRAIN_META, FERTILITY_CAP_BONUS, HARSH_CLIMATE, AVERAGE_CAP_WEIGHT, RECRUITS_BY_LAND, isPassableTerrain, getTerrainMeta, getClimateColor, getMarchFactor, isNavigableOcean, isIceSheet, isMeltingGround.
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
  // Eaux gelées : posées et retirées en cours de partie (game/sea-ice.js), jamais par la génération ; map.ground garde le terrain sans glace
  SEA_ICE: 18,
  FROZEN_LAKE: 19,
  FROZEN_FLEUVE: 20,
  FROZEN_RIVER: 21,
};

// desc : infos de la légende, une par élément. Chaque chiffre dit une seule chose. moveCost : effort d'avancer pour une vague ; defense : abri du défenseur (relief, couvert) ;
// capWeight : ce que la terre nourrit, hors fertilité ; climateGrip : part de HARSH_CLIMATE qu'elle subit, absente quand le biome
// dit déjà son climat (désert, toundra, taïga, steppe, jungle, forêt).
// routeCost : coût A* des contingents ; march : vitesse des colonnes et émissaires ; attrition : part des troupes perdue par seconde en transit.
const WATER = { passable: false, moveCost: Infinity, defense: 0, capWeight: 0, march: 1.0, attrition: 0 };

export const TERRAIN_META = {
  [TERRAIN.DEEP_OCEAN]: {
    ...WATER, id: TERRAIN.DEEP_OCEAN, name: 'Océan profond', routeCost: 1.35,
    desc: ['Infranchissable à pied'],
    landscape: [23, 41, 64], political: [18, 32, 50], climate: [14, 28, 46], swatch: '#172940',
    inLegend: false, legendOrder: 0,
  },
  [TERRAIN.SHALLOW_WATER]: {
    ...WATER, id: TERRAIN.SHALLOW_WATER, name: 'Eaux côtières', routeCost: 1.35,
    desc: ['Accès maritime & débarquements'],
    landscape: [33, 68, 104], political: [27, 54, 84], climate: [24, 52, 82], swatch: '#244b73',
    inLegend: true, legendOrder: 1,
  },
  [TERRAIN.LAKE]: {
    ...WATER, id: TERRAIN.LAKE, name: 'Lac', routeCost: 4.5,
    desc: ['Navigable', 'Barrière naturelle'],
    landscape: [42, 102, 160], political: [36, 86, 134], climate: [46, 110, 170], swatch: '#2a66a0',
    inLegend: true, legendOrder: 2,
  },
  [TERRAIN.FLEUVE]: {
    ...WATER, id: TERRAIN.FLEUVE, name: 'Fleuve', routeCost: 4.5,
    desc: ['Navigable', 'Barrière naturelle'],
    landscape: [49, 115, 176], political: [43, 102, 156], climate: [54, 124, 188], swatch: '#2e73b0',
    inLegend: true, legendOrder: 2.5,
  },
  [TERRAIN.RIVER]: {
    id: TERRAIN.RIVER, name: 'Rivière', passable: true,
    moveCost: 2.6, defense: 1.8, capWeight: 1.0, climateGrip: 0.7, routeCost: 1.6, march: 0.52, attrition: 0,
    desc: ['Déf ×1.8', 'Cap ×1.0', 'Lent'],
    landscape: [56, 128, 192], political: [50, 118, 178], climate: [64, 140, 206], swatch: '#3880c0',
    inLegend: true, legendOrder: 3,
  },
  [TERRAIN.BEACH]: {
    id: TERRAIN.BEACH, name: 'Littoral', passable: true,
    moveCost: 1.0, defense: 0.9, capWeight: 1.05, climateGrip: 0.5, routeCost: 1.0, march: 1.0, attrition: 0,
    desc: ['Déf ×0.9', 'Cap ×1.05', 'Accès naval'],
    landscape: [112, 118, 92], political: [86, 92, 76], climate: [186, 172, 128], swatch: '#70765c',
    inLegend: true, legendOrder: 4,
  },
  [TERRAIN.PLAINS]: {
    id: TERRAIN.PLAINS, name: 'Plaine', passable: true,
    moveCost: 1.0, defense: 1.0, capWeight: 1.2, climateGrip: 1, routeCost: 1.0, march: 1.0, attrition: 0,
    desc: ['Déf ×1.0', 'Cap ×1.2', 'Rapide'],
    landscape: [94, 126, 82], political: [68, 92, 64], climate: [152, 184, 98], swatch: '#5e7e52',
    inLegend: true, legendOrder: 5,
  },
  [TERRAIN.STEPPE]: {
    id: TERRAIN.STEPPE, name: 'Steppe', passable: true,
    moveCost: 0.85, defense: 0.85, capWeight: 0.8, routeCost: 0.95, march: 1.1, attrition: 0,
    desc: ['Déf ×0.85', 'Cap ×0.8', 'Très rapide'],
    landscape: [134, 136, 88], political: [98, 100, 68], climate: [202, 186, 108], swatch: '#868858',
    inLegend: true, legendOrder: 6,
  },
  [TERRAIN.FOREST]: {
    id: TERRAIN.FOREST, name: 'Forêt', passable: true,
    moveCost: 1.2, defense: 1.25, capWeight: 1.0, routeCost: 1.18, march: 0.82, attrition: 0,
    desc: ['Déf ×1.25', 'Cap ×1.0'],
    landscape: [52, 84, 58], political: [42, 66, 48], climate: [60, 124, 68], swatch: '#34543a',
    inLegend: true, legendOrder: 7,
  },
  [TERRAIN.JUNGLE]: {
    id: TERRAIN.JUNGLE, name: 'Jungle', passable: true,
    moveCost: 2.2, defense: 1.6, capWeight: 0.7, routeCost: 2.1, march: 0.5, attrition: 0.012,
    desc: ['Déf ×1.6', 'Cap ×0.7', 'Lent', 'Usure'],
    landscape: [32, 82, 50], political: [26, 62, 40], climate: [22, 98, 60], swatch: '#205232',
    inLegend: true, legendOrder: 8,
  },
  [TERRAIN.MARSH]: {
    id: TERRAIN.MARSH, name: 'Marais', passable: true,
    moveCost: 2.4, defense: 1.4, capWeight: 0.5, climateGrip: 1, routeCost: 2.2, march: 0.46, attrition: 0.012,
    desc: ['Déf ×1.4', 'Cap ×0.5', 'Enlisant, sauf gelé', 'Usure'],
    landscape: [72, 96, 80], political: [54, 72, 62], climate: [72, 132, 124], swatch: '#486050',
    inLegend: true, legendOrder: 9,
  },
  [TERRAIN.DESERT]: {
    id: TERRAIN.DESERT, name: 'Désert', passable: true,
    moveCost: 2.2, defense: 0.95, capWeight: 0.2, routeCost: 2.6, march: 0.6, attrition: 0.03,
    desc: ['Déf ×0.95', 'Cap ×0.2', 'Lent', 'Usure forte'],
    landscape: [192, 166, 116], political: [138, 122, 90], climate: [226, 186, 106], swatch: '#c0a674',
    inLegend: true, legendOrder: 10,
  },
  [TERRAIN.TAIGA]: {
    id: TERRAIN.TAIGA, name: 'Taïga', passable: true,
    moveCost: 1.6, defense: 1.35, capWeight: 0.65, routeCost: 1.6, march: 0.65, attrition: 0.006,
    desc: ['Déf ×1.35', 'Cap ×0.65', 'Lent', 'Usure'],
    landscape: [46, 74, 70], political: [38, 58, 58], climate: [52, 100, 100], swatch: '#2e4a46',
    inLegend: true, legendOrder: 11,
  },
  [TERRAIN.TUNDRA]: {
    id: TERRAIN.TUNDRA, name: 'Toundra', passable: true,
    moveCost: 1.8, defense: 0.95, capWeight: 0.3, routeCost: 1.9, march: 0.65, attrition: 0.015,
    desc: ['Déf ×0.95', 'Cap ×0.3', 'Lent', 'Usure'],
    landscape: [126, 132, 120], political: [96, 100, 94], climate: [152, 156, 172], swatch: '#7e8478',
    inLegend: true, legendOrder: 12,
  },
  [TERRAIN.HIGHLANDS]: {
    id: TERRAIN.HIGHLANDS, name: 'Collines', passable: true,
    moveCost: 1.85, defense: 1.7, capWeight: 0.85, climateGrip: 1, routeCost: 1.45, march: 0.62, attrition: 0,
    desc: ['Déf ×1.7', 'Cap ×0.85 ou moins', 'Lent'],
    landscape: [128, 116, 88], political: [94, 86, 68], climate: [164, 142, 100], swatch: '#807458',
    inLegend: true, legendOrder: 13,
  },
  [TERRAIN.MOUNTAIN]: {
    id: TERRAIN.MOUNTAIN, name: 'Montagne', passable: true,
    moveCost: 4.0, defense: 3.0, capWeight: 0.4, climateGrip: 1, routeCost: 2.8, march: 0.38, attrition: 0.006,
    desc: ['Déf ×3.0', 'Cap ×0.4 ou moins', 'Très lent', 'Usure'],
    landscape: [142, 138, 130], political: [108, 108, 112], climate: [132, 118, 106], swatch: '#8e8a82',
    inLegend: true, legendOrder: 14,
  },
  [TERRAIN.GLACIER]: {
    id: TERRAIN.GLACIER, name: 'Glacier', passable: true,
    moveCost: 4.5, defense: 1.3, capWeight: 0.05, routeCost: 6.0, march: 0.3, attrition: 0.04,
    desc: ['Déf ×1.3', 'Cap ×0.05', 'Très lent', 'Usure forte'],
    landscape: [198, 216, 232], political: [146, 166, 188], climate: [236, 242, 250], swatch: '#b4cce2',
    inLegend: true, legendOrder: 15,
  },
  [TERRAIN.SEA_ICE]: {
    id: TERRAIN.SEA_ICE, name: 'Banquise', passable: true,
    moveCost: 1.1, defense: 0.7, capWeight: 0.05, routeCost: 2.4, march: 0.75, attrition: 0.006,
    desc: ['Mer gelée en hiver', 'Déf ×0.7', 'Bloque les navires', 'Usure'],
    landscape: [112, 140, 162], political: [84, 104, 120], climate: [112, 140, 162], swatch: '#708ca2',
    inLegend: true, legendOrder: 15.5,
  },
  [TERRAIN.FROZEN_LAKE]: {
    id: TERRAIN.FROZEN_LAKE, name: 'Lac gelé', passable: true,
    moveCost: 1.1, defense: 0.7, capWeight: 0.05, routeCost: 1.6, march: 0.8, attrition: 0,
    legendName: 'Eaux douces gelées', desc: ['Lacs, fleuves et rivières en hiver', 'Se traversent à pied'],
    landscape: [150, 176, 196], political: [98, 118, 134], climate: [150, 180, 204], swatch: '#96b0c4',
    inLegend: true, legendOrder: 15.6,
  },
  [TERRAIN.FROZEN_FLEUVE]: {
    id: TERRAIN.FROZEN_FLEUVE, name: 'Fleuve gelé', passable: true,
    moveCost: 1.1, defense: 0.75, capWeight: 0.05, routeCost: 1.3, march: 0.8, attrition: 0,
    desc: ['Se traverse à pied'],
    landscape: [150, 176, 196], political: [98, 118, 134], climate: [150, 180, 204], swatch: '#96b0c4',
    inLegend: false, legendOrder: 15.7,
  },
  // Même capacité que la rivière : une case déjà tenue gèle sans que le plafond de son pays bouge
  [TERRAIN.FROZEN_RIVER]: {
    id: TERRAIN.FROZEN_RIVER, name: 'Rivière gelée', passable: true,
    moveCost: 1.2, defense: 0.9, capWeight: 1.0, climateGrip: 0.7, routeCost: 1.1, march: 0.85, attrition: 0,
    desc: ['Ne protège plus', 'Se traverse à pied'],
    landscape: [150, 176, 196], political: [98, 118, 134], climate: [150, 180, 204], swatch: '#96b0c4',
    inLegend: false, legendOrder: 15.8,
  },
  [TERRAIN.PEAK]: {
    id: TERRAIN.PEAK, name: 'Sommet alpin', passable: false,
    moveCost: Infinity, defense: 5.0, capWeight: 0, routeCost: 24.0, march: 0.26, attrition: 0,
    desc: ['Infranchissable', 'Barrière naturelle'],
    landscape: [212, 218, 226], political: [170, 176, 186], climate: [204, 204, 212], swatch: '#d4dae2',
    inLegend: true, legendOrder: 16,
  },
};

// Capacité ajoutée à une tuile parfaitement fertile (fertilité 255), quel que soit son terrain : une oasis vaut une vallée
export const FERTILITY_CAP_BONUS = 1;
// Part de capacité perdue par une terre glacée ou aride, sur les échelles 0 à 1 de la température et du rang d'humidité :
// nulle à from, entière à to ; both : part du plus faible des deux maux qui s'ajoute au plus fort (haut plateau froid et sec)
export const HARSH_CLIMATE = {
  cold: { loss: 0.6, from: 0.36, to: 0.12 },
  dry: { loss: 0.55, from: 0.24, to: 0.06 },
  both: 0.3,
};
// Capacité moyenne d'une case de terre, fertilité comprise : un pays qui l'atteint recrute au rythme de sa seule étendue
export const AVERAGE_CAP_WEIGHT = 0.86;
// Part du recrutement qui dépend de ce que nourrissent les terres ; le reste ne tient qu'au nombre de cases
export const RECRUITS_BY_LAND = 0.5;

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

/** Étendue de glace (mer, lac) : une expansion ne s'y engage que si elle la vise ou doit la traverser. */
export function isIceSheet(tid) {
  return tid === TERRAIN.SEA_ICE || tid === TERRAIN.FROZEN_LAKE;
}

/** Glace posée sur une eau infranchissable : elle porte les troupes, mais rend tout à l'eau au dégel. */
export function isMeltingGround(tid) {
  return tid === TERRAIN.SEA_ICE || tid === TERRAIN.FROZEN_LAKE || tid === TERRAIN.FROZEN_FLEUVE;
}

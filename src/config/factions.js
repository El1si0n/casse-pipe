/**
 * Rôle : Palettes cartographiques, noms des nations/tribus et profils de difficulté IA.
 * Exports : BOT_GROWTH_MULT, DIFFICULTY_PRESETS, DIFF_LABELS, PLAYER_PALETTE, PLAYER_COLOR_PRESETS, getPlayerPalette, NATION_PALETTES, BOT_PALETTES, NATION_NAMES, BOT_NAMES, computeFactionCounts, brightenRGB.
 * Dépendances : aucune.
 */

export const DIFF_LABELS = {
  calm: 'Calme',
  normal: 'Équilibrée',
  hard: 'Impitoyable',
};

export const BOT_GROWTH_MULT = 0.85;

export const DIFFICULTY_PRESETS = {
  calm: {
    id: 'calm',
    label: 'Calme',
    hint: 'IA prudente et imparfaite',
    aiThinkInterval: [3.8, 6.2],
    openingDelay: [1.8, 3.6],
    reactDelayMult: 1.45,
    estimateError: 0.28,
    // Part des décisions où l'IA lit mal le terrain (attaque une montagne, néglige les bonnes terres)
    terrainMisread: 0.13,
    aggression: 0.34,
    sweetSpotMin: 0.44,
    overcommitChance: 0.24,
    navalSkill: 0.45,
    archetypeWeights: { cautious: 0.42, balanced: 0.24, impulsive: 0.22, expansionist: 0.12 },
  },
  normal: {
    id: 'normal',
    label: 'Équilibrée',
    hint: 'IA à comportement humain',
    aiThinkInterval: [2.6, 4.5],
    openingDelay: [1.2, 2.6],
    reactDelayMult: 1.05,
    estimateError: 0.16,
    terrainMisread: 0.07,
    aggression: 0.5,
    sweetSpotMin: 0.4,
    overcommitChance: 0.14,
    navalSkill: 0.72,
    archetypeWeights: { cautious: 0.26, balanced: 0.34, impulsive: 0.22, expansionist: 0.18 },
  },
  hard: {
    id: 'hard',
    label: 'Impitoyable',
    hint: 'IA disciplinée et vive',
    aiThinkInterval: [1.6, 2.9],
    openingDelay: [0.8, 1.8],
    reactDelayMult: 0.78,
    estimateError: 0.06,
    terrainMisread: 0.03,
    aggression: 0.68,
    sweetSpotMin: 0.38,
    overcommitChance: 0.04,
    navalSkill: 1.0,
    archetypeWeights: { cautious: 0.15, balanced: 0.45, impulsive: 0.18, expansionist: 0.22 },
  },
};

export const PLAYER_COLOR_PRESETS = [
  { id: 'blue', label: 'Bleu', fill: [10, 132, 255], border: [108, 204, 255], wave: [158, 224, 255], hex: '#0a84ff' },
  { id: 'crimson', label: 'Rouge', fill: [236, 56, 48], border: [255, 138, 128], wave: [255, 184, 176], hex: '#ec3830' },
  { id: 'emerald', label: 'Émeraude', fill: [42, 196, 94], border: [122, 234, 158], wave: [174, 246, 198], hex: '#2ac45e' },
  { id: 'amber', label: 'Or', fill: [245, 172, 46], border: [255, 212, 122], wave: [255, 232, 174], hex: '#f5ac2e' },
  { id: 'violet', label: 'Violet', fill: [164, 114, 255], border: [208, 178, 255], wave: [230, 212, 255], hex: '#a472ff' },
  { id: 'cyan', label: 'Turquoise', fill: [38, 204, 224], border: [130, 232, 244], wave: [182, 244, 252], hex: '#26cce0' },
  { id: 'rose', label: 'Rose', fill: [246, 94, 156], border: [255, 162, 198], wave: [255, 202, 224], hex: '#f65e9c' },
  { id: 'ivory', label: 'Ivoire', fill: [226, 232, 240], border: [248, 250, 252], wave: [255, 255, 255], hex: '#e2e8f0' },
];

export const PLAYER_PALETTE = PLAYER_COLOR_PRESETS[0];

export function getPlayerPalette(colorId) {
  return PLAYER_COLOR_PRESETS.find((p) => p.id === colorId) || PLAYER_PALETTE;
}

export const NATION_PALETTES = [
  { fill: [255, 105, 97], border: [255, 165, 158], hex: '#ff6961' },
  { fill: [52, 199, 89], border: [128, 232, 154], hex: '#34c759' },
  { fill: [255, 179, 64], border: [255, 214, 138], hex: '#ffb340' },
  { fill: [175, 130, 255], border: [212, 184, 255], hex: '#af82ff' },
  { fill: [64, 200, 224], border: [142, 228, 242], hex: '#40c8e0' },
  { fill: [255, 118, 168], border: [255, 178, 206], hex: '#ff76a8' },
  { fill: [228, 146, 86], border: [248, 192, 148], hex: '#e49256' },
  { fill: [126, 211, 178], border: [182, 236, 214], hex: '#7ed3b2' },
  { fill: [125, 148, 255], border: [180, 194, 255], hex: '#7d94ff' },
  { fill: [232, 198, 92], border: [248, 226, 154], hex: '#e8c65c' },
  { fill: [214, 122, 214], border: [238, 176, 238], hex: '#d67ad6' },
  { fill: [156, 204, 101], border: [200, 230, 164], hex: '#9ccc65' },
  { fill: [235, 126, 110], border: [248, 178, 166], hex: '#eb7e6e' },
  { fill: [92, 184, 178], border: [154, 218, 214], hex: '#5cb8b2' },
  { fill: [198, 158, 118], border: [228, 198, 168], hex: '#c69e76' },
  { fill: [162, 155, 254], border: [206, 202, 255], hex: '#a29bfe' },
];

export const BOT_PALETTES = [
  { fill: [138, 146, 158], border: [178, 186, 198], hex: '#8a929e' },
  { fill: [148, 144, 134], border: [188, 184, 174], hex: '#949086' },
  { fill: [126, 142, 148], border: [168, 184, 190], hex: '#7e8e94' },
  { fill: [144, 138, 150], border: [184, 178, 190], hex: '#908a96' },
];

export const NATION_NAMES = [
  'Valbrune',
  'Osterland',
  'Castelmar',
  'Sérignac',
  'Nordholm',
  'Brévonne',
  'Marcheval',
  'Solvénie',
  'Rive-Haute',
  'Belvaux',
  'Grimstad',
  'Fontclair',
  'Korsholm',
  'Véranne',
  'Rochetour',
  'Sablefort',
  'Lindenberg',
  'Montalban',
  'Hainaut',
  'Dornbach',
  'Alverne',
  'Calvadosse',
  'Cote-Neuve',
  'Vaux-le-Lac',
];

export const BOT_NAMES = [
  'Pont-Vieux',
  'Clairval',
  'Port-Gris',
  'Bois-Noir',
  'Rochefort',
  'Val-Sec',
  'Combe-Haute',
  'Rive-Douce',
  'Cap-Rouge',
  'Pierrefonds',
  'Bourg-Bas',
  'Chêne-Vert',
  'Col-du-Vent',
  'Gué-d’Or',
  'Val-Froid',
  'Tour-Neuve',
  'Lac-Clair',
  'Brume-Val',
  'Fort-Loup',
  'Vieux-Port',
  'Roc-Noir',
  'Falaise',
  'Pré-Vert',
  'Moulins',
  'Sable-Fin',
  'Haute-Combe',
  'Étang-Bleu',
  'Basse-Terre',
  'Crête-Nord',
  'Saint-Aubin',
  'Plaine-Vive',
  'Croix-Sud',
  'Pas-du-Roi',
  'Grange-Neuve',
  'Saut-du-Loup',
  'Mont-Gris',
  'Val-d’Orne',
  'Bourg-Clair',
  'Haut-Brin',
  'Combe-Noire',
  'Sable-Blanc',
  'Cap-Nord',
  'Rive-Sud',
  'Pont-Neuf',
  'Bois-Clair',
  'Crête-Blanche',
  'Mont-Vieux',
  'Port-Froid',
  'Val-Vert',
  'Château-Bas',
  'Roc-Fendu',
  'Tour-Grise',
  'Plaine-Haute',
  'Gué-Froid',
  'Font-Vive',
  'Pré-Noir',
  'Anse-Bleue',
  'Col-Haut',
  'Pierre-Longue',
  'Bourg-du-Lac',
  'Saint-Clair',
  'Rive-Brune',
  'Haute-Tour',
  'Val-Clair',
  'Cap-Blanc',
  'Bois-Froid',
  'Val-Noir',
  'Pont-Haut',
  'Port-Clair',
  'Mont-Clair',
  'Roche-Vive',
  'Croix-Haute',
  'Anse-Noire',
  'Pré-Clair',
  'Sable-Gris',
  'Tour-Blanche',
  'Rive-Claire',
  'Bourg-Haut',
  'Crête-Sud',
  'Château-Vert',
];

export function computeFactionCounts(mapSizeKey) {
  const baseBySize = {
    compact: { nations: 9, bots: 36 },
    standard: { nations: 13, bots: 54 },
    large: { nations: 18, bots: 76 },
  };
  const base = baseBySize[mapSizeKey] || baseBySize.standard;
  const nations = Math.max(4, Math.min(NATION_NAMES.length, base.nations));
  return { nations, bots: base.bots };
}

export function brightenRGB(rgb, amount = 40) {
  return [
    Math.min(255, rgb[0] + amount),
    Math.min(255, rgb[1] + amount),
    Math.min(255, rgb[2] + amount),
  ];
}

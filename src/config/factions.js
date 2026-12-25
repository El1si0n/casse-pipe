/**
 * Rôle : Palettes cartographiques, effectifs des nations/tribus et profils de difficulté IA.
 * Exports : TRIBE_VIGOR, TRIBE_TEMPERS, TRIBE_RAID_GRACE, TRIBE_WITS, START_SPACING, AI_AGGRESSION, AI_TEMPER_SHARE, AI_LEVEL_MIX, DIFFICULTY_PRESETS, DIFF_LABELS, PLAYER_PALETTE, PLAYER_COLOR_PRESETS, getPlayerPalette, NATION_PALETTES, EXTRA_NATION_PALETTES, BOT_PALETTES, TRIBE_OUTLINE_POLITICAL, computeFactionCounts, brightenRGB.
 * Dépendances : aucune (les noms sont dans faction-names.js).
 */

export const DIFF_LABELS = {
  calm: 'Calme',
  normal: 'Équilibrée',
  hard: 'Impitoyable',
};

// Paramètre de partie « Vigueur des tribus » : croissance, expansion (multiplie leur souffle, 0 : aucune), rapport de force
// exigé pour un raid (0 : aucun raid), raids sur les nations et le joueur, solidité en défense
export const TRIBE_VIGOR = {
  passive: { growth: 0.7, expansion: 0, raidRatio: 0, raidsNations: false, grit: 0.88 },
  normal: { growth: 0.85, expansion: 1, raidRatio: 1.45, raidsNations: false, grit: 0.88 },
  fierce: { growth: 1.05, expansion: 1.6, raidRatio: 1.2, raidsNations: true, grit: 1 },
};
// Caractère d'une tribu, tiré à sa naissance selon sa branche (faction-names.js). Une tribu avance par poussées : plus elle
// s'étend, plus elle attend d'avoir regroupé ses hommes avant de repartir.
// reach : multiplie le souffle propre à la tribu (ent.breath, en cases), strain : part du plafond de troupes exigée en plus
// à chaque souffle parcouru, ceiling : part exigée au plus (au-delà de 1 : la tribu finit par ne plus bouger),
// commit : part de troupes ajoutée aux expansions, raidEdge : multiplie le rapport de force exigé pour un raid,
// label : ce qu'en dit l'inspecteur en vue Politique
export const TRIBE_TEMPERS = {
  settled: { label: 'Tribu sédentaire', reach: 0.6, strain: 0.75, ceiling: 1.1, commit: -0.05, raidEdge: 1.3 },
  steady: { label: 'Tribu', reach: 1, strain: 0.35, ceiling: 0.84, commit: 0, raidEdge: 1 },
  nomad: { label: 'Tribu nomade', reach: 1.5, strain: 0.35, ceiling: 0.72, commit: 0.05, raidEdge: 0.92 },
};
// Répit laissé aux nations avant les premiers raids des tribus féroces (secondes de jeu)
export const TRIBE_RAID_GRACE = 60;
// Présence d'esprit des tribus, comme wits des nations plus bas : peu organisées, elles voient mal leurs flancs et s'entêtent
export const TRIBE_WITS = { watch: 0.3, loseRatio: 2, stubborn: 0.35, rescue: 0.35, panic: 0.2 };

// Paramètre « Espacement des départs » : écart entre nations (× l'écart habituel). Serré : groupes de voisines sur une
// même terre, entre near et far fois cet écart. Large : chaque nation s'installe au plus loin des précédentes, rough et
// islet réduisant l'attrait des sites rudes et des terres de moins de isletTiles cases. dist sert à la capitale au hasard
export const START_SPACING = {
  tight: { dist: 1, group: { size: 3, near: 0.38, far: 0.72 } },
  normal: { dist: 1 },
  wide: { dist: 1.3, farthest: { rough: 0.85, islet: 0.6, isletTiles: 900 } },
};

// Paramètre « Agressivité » : décalage du rapport de force exigé pour attaquer une nation (threshold) et des réserves
// gardées avant une offensive (reserve, part du plafond), poids de l'impatience d'une nation bloquée (restless),
// préférence pour une nation plutôt qu'une tribu (rivalry), offensives menées de front (fronts).
// L'habileté de l'IA (estimation, terrain, rythme) n'en dépend pas
export const AI_AGGRESSION = {
  low: { threshold: 0.6, reserve: 0.12, restless: 0.4, rivalry: 0, fronts: 1 },
  level: { threshold: 0, reserve: 0, restless: 1, rivalry: 0, fronts: 1 },
  high: { threshold: -0.4, reserve: -0.08, restless: 1.4, rivalry: 3, fronts: 2 },
};
// Paramètre « Tempérament dominant » : part des nations qui le reçoivent d'office, les autres tirent au sort comme d'habitude
export const AI_TEMPER_SHARE = 0.7;
// Paramètre « Niveaux mélangés » : chances de chaque niveau par nation, autour du niveau choisi au menu
export const AI_LEVEL_MIX = {
  calm: { calm: 0.5, normal: 0.35, hard: 0.15 },
  normal: { calm: 0.25, normal: 0.5, hard: 0.25 },
  hard: { calm: 0.15, normal: 0.35, hard: 0.5 },
};

// Niveaux de difficulté : façon de jouer des nations, sans aucun bonus de troupes ni de croissance.
// economy   expandShift : part du plafond ajoutée au seuil d'expansion (négatif : s'étend plus tôt), expandCommit : part de
//           troupes ajoutée aux expansions, tribeEdge : rapport de force exigé contre une tribu
// timing    opportunism : poids d'une cible affaiblie ou occupée ailleurs dans le choix d'attaquer, discernment : attrait
//           d'une armée loin de son plafond et méfiance envers une armée au complet
// commit    shift : part de troupes ajoutée aux offensives, reinforceCap : réserves exigées pour renforcer une offensive,
//           reinforceEdge : part de nos troupes que l'adversaire ne doit pas dépasser pour cela, reserve : part du
//           plafond qui reste au pays quand on attaque
// defense   effort : part de la vague adverse opposée en riposte, hold : part sous laquelle elle est
//           renforcée, maxCommit : part de troupes ajoutée au plafond de riposte, fronts : ripostes par réflexion,
//           lapse : chance d'hésiter ou de s'entêter ailleurs sous une attaque
// wits      présence d'esprit en pleine guerre, jamais parfaite : à chaque réflexion, watch : chance de voir une percée sur ses
//           flancs ou un passage étroit menacé, rescue : chance de secourir une région coupée, panic : chance de prendre une
//           escarmouche pour une invasion ; loseRatio : infériorité avant de se replier, stubborn : part des offensives menées
//           jusqu'au dernier homme, misplace : chance d'envoyer un renfort au mauvais endroit
export const DIFFICULTY_PRESETS = {
  calm: {
    id: 'calm',
    label: 'Calme',
    hint: 'IA lente et hésitante',
    aiThinkInterval: [3.8, 6.2],
    openingDelay: [1.8, 3.6],
    reactDelayMult: 1.45,
    // Écart maximal quand l'IA juge les forces d'une faction non alliée (une opinion par adversaire, à dérive lente), et
    // penchant de cet écart : 0 se trompe dans les deux sens, 1 surestime toujours
    estimateError: 0.25,
    estimateBias: 0.6,
    // Part des décisions où l'IA lit mal le terrain (attaque une montagne, néglige les bonnes terres)
    terrainMisread: 0.13,
    // Flou d'appréciation du terrain, à chaque secteur comparé
    terrainNoise: 0.392,
    aggression: 0.34,
    sweetSpotMin: 0.6,
    overcommitChance: 0.06,
    economy: { expandShift: 0.14, expandCommit: -0.05, tribeEdge: 1.6 },
    timing: { opportunism: 0, discernment: 0 },
    commit: { shift: -0.05, reinforceCap: 0.7, reinforceEdge: 0.35, reserve: 0 },
    defense: { effort: 0.6, hold: 0.45, maxCommit: -0.1, fronts: 1, lapse: 0.4 },
    wits: { watch: 0.3, rescue: 0.35, panic: 0.3, loseRatio: 2.2, stubborn: 0.35, misplace: 0.5 },
    navalSkill: 0.45,
    // Retenue envers les autres nations (joueur compris, sans traitement à part) : répit avant la première offensive (s),
    // avantage exigé en plus, réticence par agresseur déjà à l'œuvre contre la même cible, vitesse à laquelle l'impatience
    // d'une nation sans débouché monte et lève cette prudence
    rivalGrace: 360,
    rivalMargin: 0.5,
    dogpileMargin: 0.6,
    impatience: 0.25,
    archetypeWeights: { cautious: 0.42, balanced: 0.24, impulsive: 0.22, expansionist: 0.12 },
  },
  normal: {
    id: 'normal',
    label: 'Équilibrée',
    hint: 'IA à comportement humain',
    aiThinkInterval: [2.6, 4.5],
    openingDelay: [1.2, 2.6],
    reactDelayMult: 1.05,
    estimateError: 0.12,
    estimateBias: 0,
    terrainMisread: 0.07,
    terrainNoise: 0.224,
    aggression: 0.5,
    sweetSpotMin: 0.4,
    overcommitChance: 0.14,
    economy: { expandShift: 0, expandCommit: 0, tribeEdge: 1.32 },
    timing: { opportunism: 0.34, discernment: 0 },
    commit: { shift: 0, reinforceCap: 0.52, reinforceEdge: 0.65, reserve: 0 },
    defense: { effort: 0.92, hold: 0.78, maxCommit: 0, fronts: 1, lapse: 0.14 },
    wits: { watch: 0.5, rescue: 0.55, panic: 0.14, loseRatio: 1.8, stubborn: 0.22, misplace: 0.38 },
    navalSkill: 0.72,
    rivalGrace: 0,
    rivalMargin: 0,
    dogpileMargin: 0,
    impatience: 1,
    archetypeWeights: { cautious: 0.26, balanced: 0.34, impulsive: 0.22, expansionist: 0.18 },
  },
  hard: {
    id: 'hard',
    label: 'Impitoyable',
    hint: 'IA opportuniste et organisée',
    aiThinkInterval: [1.6, 2.9],
    openingDelay: [0.8, 1.8],
    reactDelayMult: 0.78,
    estimateError: 0.03,
    estimateBias: 0,
    terrainMisread: 0.03,
    terrainNoise: 0.084,
    // Pas plus belliqueuse que l'Équilibrée : en simulation, des guerres plus nombreuses l'épuisaient
    aggression: 0.5,
    sweetSpotMin: 0.4,
    overcommitChance: 0.04,
    economy: { expandShift: -0.18, expandCommit: 0.12, tribeEdge: 1.15 },
    timing: { opportunism: 0.6, discernment: 1 },
    commit: { shift: 0, reinforceCap: 0.52, reinforceEdge: 0.65, reserve: 0.3 },
    defense: { effort: 0.95, hold: 0.8, maxCommit: 0, fronts: 2, lapse: 0.03 },
    wits: { watch: 0.7, rescue: 0.75, panic: 0.05, loseRatio: 1.6, stubborn: 0.12, misplace: 0.22 },
    navalSkill: 1.0,
    rivalGrace: 0,
    rivalMargin: 0,
    dogpileMargin: 0,
    impatience: 1,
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
  { fill: [188, 72, 72], border: [218, 154, 154], hex: '#bc4848' },
  { fill: [44, 146, 88], border: [139, 195, 163], hex: '#2c9258' },
  { fill: [74, 112, 200], border: [155, 176, 225], hex: '#4a70c8' },
  { fill: [146, 82, 186], border: [195, 160, 217], hex: '#9252ba' },
  { fill: [172, 134, 42], border: [209, 188, 138], hex: '#ac862a' },
  { fill: [186, 84, 138], border: [217, 161, 191], hex: '#ba548a' },
  { fill: [30, 134, 150], border: [131, 188, 197], hex: '#1e8696' },
  { fill: [126, 146, 54], border: [184, 195, 144], hex: '#7e9236' },
  { fill: [255, 206, 178], border: [255, 228, 213], hex: '#ffceb2' },
];

// Teintes d'appoint, tirées seulement quand la partie compte plus de nations que de couleurs principales
export const EXTRA_NATION_PALETTES = [
  { fill: [122, 80, 49], border: [183, 160, 144], hex: '#7a5031' },
  { fill: [240, 168, 192], border: [247, 208, 221], hex: '#f0a8c0' },
  { fill: [234, 240, 168], border: [244, 247, 208], hex: '#eaf0a8' },
  { fill: [240, 96, 240], border: [247, 169, 247], hex: '#f060f0' },
  { fill: [228, 240, 96], border: [240, 247, 169], hex: '#e4f060' },
  { fill: [122, 49, 61], border: [183, 144, 150], hex: '#7a313d' },
  { fill: [132, 186, 240], border: [189, 218, 247], hex: '#84baf0' },
  { fill: [156, 240, 96], border: [202, 247, 169], hex: '#9cf060' },
  { fill: [96, 240, 168], border: [169, 247, 208], hex: '#60f0a8' },
  { fill: [179, 129, 184], border: [214, 187, 217], hex: '#b381b8' },
  { fill: [122, 118, 67], border: [183, 181, 153], hex: '#7a7643' },
  { fill: [67, 122, 95], border: [153, 183, 169], hex: '#437a5f' },
  { fill: [161, 184, 129], border: [204, 217, 187], hex: '#a1b881' },
  { fill: [122, 49, 116], border: [183, 144, 180], hex: '#7a3174' },
  { fill: [61, 61, 153], border: [150, 150, 200], hex: '#3d3d99' },
  { fill: [168, 240, 240], border: [208, 247, 247], hex: '#a8f0f0' },
  { fill: [174, 240, 168], border: [211, 247, 208], hex: '#aef0a8' },
  { fill: [184, 101, 115], border: [217, 172, 179], hex: '#b86573' },
  { fill: [122, 86, 89], border: [183, 164, 165], hex: '#7a5659' },
  { fill: [86, 86, 214], border: [164, 164, 233], hex: '#5656d6' },
];

// Gris des tribus, le même pour toutes et en toute saison : assez sombre pour la neige, assez clair pour les forêts.
// Leur contour le prend tel quel ; leur nom et leurs pixels d'expansion en découlent, comme pour une nation
const TRIBE_GREY = [148, 154, 168];
export const BOT_PALETTES = [
  { fill: [138, 146, 158], border: TRIBE_GREY, hex: '#8a929e' },
  { fill: [148, 144, 134], border: TRIBE_GREY, hex: '#949086' },
  { fill: [126, 142, 148], border: TRIBE_GREY, hex: '#7e8e94' },
  { fill: [144, 138, 150], border: TRIBE_GREY, hex: '#908a96' },
];
// Leur contour en vue Politique, où elles sont pleines et grises : plus clair, sinon deux tribus voisines n'en feraient qu'une
export const TRIBE_OUTLINE_POLITICAL = [180, 183, 188];

// Effectifs de la partie : ceux de la taille de carte, sauf nombre choisi dans les paramètres
export function computeFactionCounts(mapSizeKey, rules = null) {
  const baseBySize = {
    compact: { nations: 13, bots: 54 },
    standard: { nations: 18, bots: 76 },
    large: { nations: 24, bots: 106 },
    huge: { nations: 30, bots: 136 },
  };
  const base = baseBySize[mapSizeKey] || baseBySize.standard;
  const pick = (chosen, auto) => (typeof chosen === 'number' ? chosen : auto);
  return { nations: pick(rules && rules.nations, base.nations), bots: pick(rules && rules.tribes, base.bots) };
}

export function brightenRGB(rgb, amount = 40) {
  return [
    Math.min(255, rgb[0] + amount),
    Math.min(255, rgb[1] + amount),
    Math.min(255, rgb[2] + amount),
  ];
}

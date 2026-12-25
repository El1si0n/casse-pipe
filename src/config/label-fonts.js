/**
 * Rôle : Écriture du nom de chaque pays sur la carte, selon la culture (branche) de la nation ou de la tribu ; les titres du jeu (src/ui/wordmark.js) tirent parmi les mêmes polices.
 * Exports : LABEL_FALLBACK, LABEL_FONTS, LABEL_FONT_BY_BRANCH, DEFAULT_LABEL_FONT.
 * Dépendances : aucune (branches décrites dans faction-names.js ; polices chargées par index.html, à changer ensemble).
 */

// Tant qu'une police manque, ou hors ligne : un romain du système
export const LABEL_FALLBACK = '"Palatino Linotype", Palatino, Georgia, serif';

// scale : corps corrigé pour que toutes les écritures paraissent de la même taille ; line : écart entre deux lignes, en corps
export const LABEL_FONTS = {
  // Caractères de plume et d'imprimerie : couronnes et peuples des plaines
  humaniste: { family: 'Alegreya', weight: 700, scale: 1.08, line: 0.94 },
  // Romain des imprimeurs de la Renaissance : villes, républiques et marchands
  renaissance: { family: 'Caudex', weight: 700, scale: 0.98, line: 1 },
  // Gothique adoucie : nord, marches, ordres et Église
  gothique: { family: 'Texturina', weight: 700, scale: 0.98, line: 1 },
  // Calligraphie des landes : clans, bocages et brigands
  calligraphie: { family: 'Almendra', weight: 700, scale: 1.08, line: 0.94 },
  // Formes de l'est : voïvodies, toundra, steppes et hordes
  orientale: { family: 'Philosopher', weight: 700, scale: 1.02, line: 0.98 },
  // Dessinée avec une écriture arabe : émirats, khanats et oasis
  arabe: { family: 'El Messiri', weight: 700, scale: 1.04, line: 0.98 },
  // Barre haute des écritures indiennes : mousson et détroits
  indienne: { family: 'Yatra One', weight: 400, scale: 0.94, line: 1.04 },
  // Pinceau et bois gravé : provinces et shogunats du levant
  pinceau: { family: 'Zen Antique', weight: 400, scale: 0.98, line: 1 },
  // Lettres taillées : royaumes de l'or, ponant, savanes, îles, prairies et selves
  taillee: { family: 'Skranji', weight: 400, scale: 0.94, line: 1.04 },
  // Lettres battues par le vent : pirates
  large: { family: 'Trade Winds', weight: 400, scale: 0.9, line: 1.06 },
};

export const LABEL_FONT_BY_BRANCH = {
  // Nations
  feodal: 'humaniste', peninsule: 'humaniste', collines: 'humaniste', montagnard: 'humaniste', dynastie: 'humaniste',
  cite: 'renaissance', republique: 'renaissance', ligue: 'renaissance',
  nordique: 'gothique', marche: 'gothique', ordre: 'gothique', religieux: 'gothique', mercenaires: 'gothique',
  landes: 'calligraphie', contrebande: 'calligraphie',
  voivodie: 'orientale',
  emirat: 'arabe', khanat: 'arabe',
  mousson: 'indienne', detroits: 'indienne',
  levant: 'pinceau', nippon: 'pinceau',
  or: 'taillee', ponant: 'taillee',
  // Tribus
  peuples: 'humaniste',
  clans: 'calligraphie', bocages: 'calligraphie', brigands: 'calligraphie', repaires: 'calligraphie',
  steppes: 'orientale', horde: 'orientale', toundra: 'orientale', cimes: 'orientale',
  oasis: 'arabe',
  savanes: 'taillee', lagons: 'taillee', prairies: 'taillee', selves: 'taillee',
  pirates: 'large',
};

export const DEFAULT_LABEL_FONT = 'humaniste';

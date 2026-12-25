/**
 * Rôle : Milieux naturels autour d'une capitale (seuils pour les reconnaître) et branches de factions qui y naissent.
 * Exports : MILIEU, NATION_HOMES, TRIBE_HOMES, RARE_NATIONS, RARE_SHARE.
 * Dépendances : aucune (branches décrites dans faction-names.js). Une branche répétée est tirée plus souvent.
 */

// radius : cases regardées autour de la capitale ; les parts se comptent sur les terres, sauf sea et river (sur toutes les cases)
export const MILIEU = {
  radius: 24,
  desert: 0.2,
  mountain: 0.12,
  hills: 0.35, // collines et montagnes réunies
  jungle: 0.2,
  north: 0.35, // taïga, toundra et glaciers
  steppe: 0.35,
  marsh: 0.15,
  sea: 0.2,
  river: 0.03, // lacs compris
  forest: 0.45,
  savannaHeat: 0.6, // température moyenne (0 à 1) à partir de laquelle une steppe est une savane
};

export const NATION_HOMES = {
  plain: ['feodal', 'feodal', 'peninsule', 'landes'],
  forest: ['marche', 'marche', 'levant', 'nippon'],
  river: ['cite', 'cite', 'feodal', 'levant'],
  coast: ['republique', 'republique', 'ligue', 'contrebande', 'peninsule', 'landes'],
  mountain: ['montagnard'],
  hills: ['collines', 'collines', 'feodal', 'nippon'],
  marsh: ['ordre', 'ordre', 'marche'],
  north: ['nordique', 'voivodie', 'voivodie', 'ordre'],
  steppe: ['khanat', 'khanat', 'marche'],
  savanna: ['or'],
  desert: ['emirat', 'emirat', 'khanat'],
  jungle: ['mousson', 'ponant'],
  tropicCoast: ['detroits', 'detroits', 'mousson', 'ponant'],
};

// Nées n'importe où, mais rarement
export const RARE_NATIONS = ['dynastie', 'religieux', 'mercenaires'];
export const RARE_SHARE = 0.12;

export const TRIBE_HOMES = {
  plain: ['prairies', 'peuples', 'bocages'],
  forest: ['prairies', 'peuples', 'brigands', 'repaires'],
  river: ['peuples', 'peuples', 'prairies'],
  coast: ['pirates', 'pirates', 'lagons', 'bocages'],
  mountain: ['clans', 'cimes'],
  hills: ['clans', 'cimes', 'repaires'],
  marsh: ['brigands', 'brigands', 'bocages'],
  north: ['toundra', 'toundra', 'bocages', 'clans'],
  steppe: ['horde', 'steppes'],
  savanna: ['savanes', 'savanes', 'peuples'],
  desert: ['oasis', 'oasis', 'horde'],
  jungle: ['selves', 'savanes', 'savanes'],
  tropicCoast: ['pirates', 'lagons', 'lagons', 'selves'],
};

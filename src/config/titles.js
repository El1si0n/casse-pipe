/**
 * Rôle : Échelles de titres des pays, du plus petit au plus grand, et tailles à atteindre pour en changer.
 * Exports : LADDERS, FEMININE_WORDS, NATION_SHARES, TRIBE_TILES, TITLE_SLACK.
 * Dépendances : aucune. Huit titres par échelle, au singulier ; « Empire » seulement au dernier, jamais « Royaume » avant le sixième.
 */

export const LADDERS = {
  // Nations
  feodal: ['Seigneurie', 'Baronnie', 'Comté', 'Marquisat', 'Duché', 'Principauté', 'Royaume', 'Empire'],
  marche: ['Avant-poste', 'Châtellenie', 'Comté', 'Marche', 'Duché', 'Principauté', 'Royaume', 'Empire'],
  cite: ['Village', 'Bourg', 'Ville', 'Cité', 'Cité libre', 'Cité-État', 'Ligue urbaine', 'Empire'],
  republique: ['Commune', 'Cité', 'Cité-État', 'République', 'Grande République', 'Sérénissime République', 'Union', 'Empire'],
  ligue: ['Comptoir', 'Marché', 'Guilde', 'Ligue', 'Grande Ligue', 'Hanse', 'Compagnie générale', 'Empire marchand'],
  contrebande: ['Bande', 'Marché noir', 'Comptoir', 'Ligue', 'République', 'Grande République', 'Royaume', 'Empire'],
  montagnard: ['Hameau', 'Clan', 'Vallée', 'Canton', 'Ligue', 'Confédération', 'Royaume', 'Empire'],
  collines: ['Val', 'Seigneurie', 'Comté', 'Marquisat', 'Duché', 'Principauté', 'Royaume', 'Empire'],
  ordre: ['Garde', 'Commanderie', 'Bailliage', 'Ordre', 'Grand Ordre', 'Duché', 'Royaume', 'Empire'],
  voivodie: ['Domaine', 'Starostie', 'Voïvodie', 'Principauté', 'Duché', 'Grand-Duché', 'Tsarat', 'Empire'],
  emirat: ['Oasis', 'Cheikhat', 'Émirat', 'Grand Émirat', 'Chérifat', 'Sultanat', 'Grand Sultanat', 'Empire'],
  khanat: ['Campement', 'Oulous', 'Beylicat', 'Grand Beylicat', 'Khanat', 'Grande Horde', 'Grand Khanat', 'Empire'],
  or: ['Village', 'Chefferie', 'Grande Chefferie', 'Cité-État', 'Confédération', 'Royaume', 'Grand Royaume', 'Empire'],
  mousson: ['Village', 'Jaghir', 'Zamindarie', 'Nayakat', 'Nababie', 'Raj', 'Maharajat', 'Empire'],
  detroits: ['Kampong', 'Port', 'Cité', 'Cité royale', 'Principauté', 'Royaume', 'Mandala', 'Empire'],
  ponant: ['Village', 'Chefferie', 'Cité', 'Cité-État', 'Ligue', 'Confédération', 'Grande Confédération', 'Empire'],
  levant: ['Fief', 'Commanderie', 'Préfecture', 'Province', 'Vice-royauté', 'Royaume', 'Grand Royaume', 'Empire'],
  shogunal: ['Fief', 'Commanderie', 'Préfecture', 'Province', 'Vice-royauté', 'Shogunat', 'Grand Royaume', 'Empire'],
  dynastie: ['Maison', 'Maison noble', 'Maison seigneuriale', 'Grande Maison', 'Maison ducale', 'Maison princière', 'Maison royale', 'Maison impériale'],
  religieux: ['Chapelle', 'Prieuré', 'Abbaye', 'Évêché', 'Archevêché', 'Patriarcat', 'Théocratie', 'Empire théocratique'],
  mercenaires: ['Troupe', 'Compagnie', 'Compagnie franche', 'Grande Compagnie', 'Légion', 'Armée', 'Royaume', 'Empire'],
  // Tribus
  tribal: ['Campement', 'Clan', 'Tribu', 'Grande Tribu', 'Peuple', 'Confédération', 'Royaume tribal', 'Empire tribal'],
  horde: ['Camp', 'Clan', 'Tribu', 'Horde', 'Grande Horde', 'Confédération', 'Royaume', 'Empire'],
  clans: ['Famille', 'Clan', 'Grand Clan', 'Clan confédéré', 'Confédération', 'Royaume', 'Grand Royaume', 'Empire'],
  peuples: ['Bande', 'Tribu', 'Peuple', 'Grande Nation', 'Confédération', 'Royaume', 'Grand Royaume', 'Empire'],
  brigands: ['Bande', 'Bande armée', 'Grande Bande', 'Compagnie', 'Confrérie', 'Ligue', 'Royaume', 'Empire'],
  repaires: ['Camp', 'Bande', 'Repaire', 'Grand Repaire', 'Marche', 'Principauté', 'Royaume', 'Empire'],
  pirates: ['Équipage', 'Bande', 'Flottille', 'Flotte', 'Grande Flotte', 'Fraternité', 'Royaume', 'Empire'],
};

// Premiers mots féminins des titres (« la Baronnie », « le Duché »), pour accorder les messages
export const FEMININE_WORDS = new Set([
  'Abbaye', 'Armée', 'Bande', 'Baronnie', 'Chapelle', 'Châtellenie', 'Chefferie', 'Cité', 'Cité-État', 'Commanderie', 'Commune', 'Compagnie',
  'Confédération', 'Confrérie', 'Famille', 'Flotte', 'Flottille', 'Fraternité', 'Garde', 'Grande', 'Guilde', 'Hanse', 'Horde', 'Légion', 'Ligue',
  'Maison', 'Marche', 'Nababie', 'Oasis', 'Préfecture', 'Principauté', 'Province', 'République', 'Seigneurie', 'Sérénissime', 'Starostie',
  'Théocratie', 'Tribu', 'Troupe', 'Union', 'Vallée', 'Vice-royauté', 'Ville', 'Voïvodie', 'Zamindarie',
]);

// Part des terres de la carte à tenir pour chaque titre après le premier
export const NATION_SHARES = [0.015, 0.04, 0.07, 0.11, 0.17, 0.25, 0.4];
// Une tribu dépasse rarement 5 000 cases, quelle que soit la carte : ses quatre premiers paliers se comptent en cases (le
// troisième atteint par une tribu sur cinq environ, le quatrième par une sur vingt), les autres sont ceux des nations
export const TRIBE_TILES = [400, 1000, 2500, 4000];
// Un titre acquis se garde jusqu'à cette part de son palier : un pays à la limite n'en change pas sans cesse
export const TITLE_SLACK = 0.85;

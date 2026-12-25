/**
 * Rôle : Constantes du cycle des saisons (durée, noms, intensités des effets sur la progression, la marche et l'usure).
 * Exports : SEASON_LENGTH, SEASON_START_PHASE, SEASON_PEAK_HALF_WIDTH, SEASONS, SEASON_SEVERITY, SEASON_EFFECTS, FROZEN_MARSH, FROST_FADE, SEA_ICE, FRESH_ICE.
 * Dépendances : aucune.
 */

// Durée d'une saison en secondes de jeu sans réglage particulier : une année complète dure 25 minutes
export const SEASON_LENGTH = 375;
// La saison d'ouverture est tirée au hasard ; la partie commence un peu après son début (part de l'année),
// une fois la saison précédente retombée (le dégel est passé au printemps)
export const SEASON_START_PHASE = 0.08;
// Demi-largeur (en part d'année) d'un pic saisonnier : l'hiver court de la fin de l'automne au début du printemps
export const SEASON_PEAK_HALF_WIDTH = 0.18;

export const SEASONS = [
  { key: 'spring', name: 'Printemps' },
  { key: 'summer', name: 'Été' },
  { key: 'autumn', name: 'Automne' },
  { key: 'winter', name: 'Hiver' },
];

// Rigueur choisie dans les paramètres : facteur des intensités (neige, banquise, mousson, saison sèche, tempêtes)
export const SEASON_SEVERITY = { none: 0, mild: 0.5, normal: 1, extreme: 1.5 };

// Effets de chaque saison rude à son plus fort, sur les terres qu'elle touche. winter : terres froides ; monsoon : tropiques
// humides, en été ; drought : tropiques arides, en hiver. move : surcoût de progression des vagues (1.25 : ×2.25) ;
// march : part de vitesse perdue par les colonnes ; attrition : troupes perdues par seconde en marche (froid, fièvres, soif)
export const SEASON_EFFECTS = {
  move: { winter: 1.25, monsoon: 0.6, drought: 0.4 },
  march: { winter: 0.45, monsoon: 0.3, drought: 0.15 },
  attrition: { winter: 0.012, monsoon: 0.008, drought: 0.012 },
};
// Marais pris par le gel : son sol porte enfin les troupes, et le traverser devient plus facile qu'en été malgré la neige
export const FROZEN_MARSH = { move: 0.85, march: 1.3 };

// Part d'hiver que dure à l'image le fondu d'une case de neige ou de glace : court, la limite du blanc reste nette
export const FROST_FADE = 0.011;

// Banquise : zones abritées (détroits, fjords, baies) des mers froides et leurs abords, jamais le grand large ; elles laissent
// entre elles des passages aux navires
export const SEA_ICE = {
  // Températures (échelle 0 à 1 de la carte) des eaux les plus froides et des dernières à geler, irrégularité de la limite
  coldest: 0.2,
  mildest: 0.43,
  roughness: 0.04,
  // Étendue : part maximale de la mer gelée, taille d'une zone (part de la carte), nombre et écart (en largeurs de zone)
  seaShare: 0.11,
  zoneArea: 0.011,
  maxZones: 12,
  // Taille minimale d'une zone (part de zoneArea) : en dessous, l'anse reste en mer libre
  zoneMinSize: 0.03,
  zoneSpacing: 1.7,
  // Choix des lieux : rayon où l'on cherche l'abri des terres, portée et prime d'un détroit entre deux terres
  shelterRadius: 20,
  straitSight: 32,
  straitBonus: 0.45,
  // Bord de la carte, en cases : marge sans glace, ondulation de la lisière au large, distance où la glace commence à rechigner
  rimMargin: 8,
  rimSway: 46,
  rimFade: 26,
  // Un bras de mer où ne tient aucun carré d'eau libre de ce demi-côté gèle comme un fleuve, à la température de FRESH_ICE
  narrowReach: 2,
  // Intensité de l'hiver au début et à la fin du gel ; part de cette période que met une zone à prendre entièrement
  startWinter: 0.35,
  fullWinter: 0.95,
  zoneSpan: 0.45,
  // Paliers de la simulation par zone (l'image avance en continu) : assez pour qu'une bascule reste courte sur une grande carte
  zoneSteps: 6,
  // Part des troupes noyées quand la glace cède sous une vague ou une colonne
  breakupLoss: 0.35,
  // Usure par seconde d'un équipage pris dans les glaces
  trappedAttrition: 0.0015,
};

// Eaux douces et bras de mer étroits : chacune gèle selon sa température, avant la mer ; l'eau qui court résiste mieux que l'eau dormante
export const FRESH_ICE = {
  // Températures (échelle 0 à 1 de la carte) des eaux prises les premières et des dernières à geler, irrégularité de la limite
  coldest: 0.12,
  mildest: { lake: 0.43, river: 0.43, fleuve: 0.41, inlet: 0.41 },
  roughness: 0.02,
  // Intensité de l'hiver qu'il faut aux plus froides et aux plus douces ; part d'hiver que met une eau à prendre entièrement
  startWinter: 0.3,
  fullWinter: 0.9,
  span: 0.12,
  // Un cours d'eau gèle par tronçons : cases d'un tronçon de fleuve ou de bras de mer, et taille sous laquelle un reste rejoint son voisin
  fleuvePiece: 36,
  inletPiece: 72,
  minPiece: 10,
};

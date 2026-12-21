/**
 * Rôle : Constantes du cycle des saisons (durée, noms, intensités des effets sur la progression, la marche et l'usure).
 * Exports : SEASON_LENGTH, SEASON_START_PHASE, SEASON_PEAK_HALF_WIDTH, SEASONS, SEASON_SEVERITY, WINTER_MOVE_PENALTY, WINTER_MARCH_PENALTY, WINTER_ATTRITION, MONSOON_MOVE_PENALTY, MONSOON_MARCH_PENALTY, DRY_SEASON_ATTRITION, SEA_ICE.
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

// Cœur de l'hiver sur les terres froides : vagues 1.9× plus coûteuses, colonnes 35 % plus lentes, usure 1.2 %/s
export const WINTER_MOVE_PENALTY = 0.9;
export const WINTER_MARCH_PENALTY = 0.35;
export const WINTER_ATTRITION = 0.012;

// Saison des pluies (été) sur les terres chaudes et humides : boue, crues, vagues 1.5× plus coûteuses
export const MONSOON_MOVE_PENALTY = 0.5;
export const MONSOON_MARCH_PENALTY = 0.25;

// Saison sèche (hiver) sur les terres chaudes et arides : points d'eau taris, usure 1 %/s des colonnes
export const DRY_SEASON_ATTRITION = 0.01;

// Banquise : quelques petites zones abritées (détroits, fjords, baies) des mers froides, jamais le grand large
export const SEA_ICE = {
  // Températures (échelle 0 à 1 de la carte) des eaux les plus froides et des dernières à geler, irrégularité de la limite
  coldest: 0.2,
  mildest: 0.43,
  roughness: 0.04,
  // Étendue : part maximale de la mer gelée, taille d'une zone (part de la carte), nombre et écart (en largeurs de zone)
  seaShare: 0.055,
  zoneArea: 0.006,
  maxZones: 12,
  // Taille minimale d'une zone (part de zoneArea) : en dessous, l'anse reste en mer libre
  zoneMinSize: 0.05,
  zoneSpacing: 2.2,
  // Choix des lieux : rayon où l'on cherche l'abri des terres, portée et prime d'un détroit entre deux terres, marge au bord
  shelterRadius: 20,
  straitSight: 32,
  straitBonus: 0.45,
  rimMargin: 12,
  // Intensité de l'hiver au début et à la fin du gel ; part de cette période que met une zone à prendre entièrement
  startWinter: 0.35,
  fullWinter: 0.95,
  zoneSpan: 0.45,
  // Paliers de la simulation par zone (l'image avance en continu) et part du gel d'une zone que dure le fondu d'une case
  zoneSteps: 3,
  fade: 0.25,
  // Part des troupes noyées quand la glace cède sous une vague ou une colonne
  breakupLoss: 0.35,
  // Usure par seconde d'un équipage pris dans les glaces
  trappedAttrition: 0.0015,
};

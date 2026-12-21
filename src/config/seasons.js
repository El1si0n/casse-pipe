/**
 * Rôle : Constantes du cycle des saisons (durée, noms, intensités des effets sur la progression, la marche et l'usure).
 * Exports : SEASON_LENGTH, SEASON_START_PHASE, SEASON_PEAK_HALF_WIDTH, SEASONS, WINTER_MOVE_PENALTY, WINTER_MARCH_PENALTY, WINTER_ATTRITION, MONSOON_MOVE_PENALTY, MONSOON_MARCH_PENALTY, DRY_SEASON_ATTRITION.
 * Dépendances : aucune.
 */

// Durée d'une saison en secondes de jeu : une année complète dure 15 minutes
export const SEASON_LENGTH = 225;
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

// Cœur de l'hiver sur les terres froides : vagues 1.9× plus coûteuses, colonnes 35 % plus lentes, usure 1.2 %/s
export const WINTER_MOVE_PENALTY = 0.9;
export const WINTER_MARCH_PENALTY = 0.35;
export const WINTER_ATTRITION = 0.012;

// Saison des pluies (été) sur les terres chaudes et humides : boue, crues, vagues 1.5× plus coûteuses
export const MONSOON_MOVE_PENALTY = 0.5;
export const MONSOON_MARCH_PENALTY = 0.25;

// Saison sèche (hiver) sur les terres chaudes et arides : points d'eau taris, usure 1 %/s des colonnes
export const DRY_SEASON_ATTRITION = 0.01;

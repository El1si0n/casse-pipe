/**
 * Rôle : Constantes des fonds marins (profil de profondeur, plateau, reliefs sous-marins) et de la navigation (zones, vitesse, tempêtes, naufrages).
 * Exports : SHELF_BREAK_DEPTH, ABYSS_DEPTH, TRENCH_DEPTH, OPEN_SEA_DEPTH, BATHY, SEA_FEATURE, SEA_FEATURE_NAMES, SEA_ZONES, SEA_HAZARD, SEA_PERIL_MULT, SEA_STORM_LOSS.
 * Dépendances : aucune. Exception de taille : table de données de configuration.
 */

// Rebord du plateau continental : au-dessus, eaux côtières ; au-delà, haute mer
export const SHELF_BREAK_DEPTH = 200;
// Pied du talus, début du glacis et de la plaine abyssale
export const ABYSS_DEPTH = 3000;
// Au-delà, la zone se lit comme une fosse même hors des fosses de subduction
export const TRENCH_DEPTH = 5500;

// Profil de profondeur (distances en pixels de carte, profondeurs en mètres)
export const BATHY = {
  // Largeur du plateau selon la marge : calme (arrière d'une plaque), active (front d'une plaque), plaque océanique
  shelfPassive: 21,
  shelfActive: 2,
  shelfOceanic: 4,
  // Bonus de plateau devant une embouchure : les sédiments du fleuve l'élargissent (golfe du Lion)
  shelfRiverBonus: 16,
  // Largeur du talus : long et doux sur une marge calme, court et raide sur une marge active
  slopePassive: 15,
  slopeActive: 5,
  // Profondeur du plateau à la côte et à son rebord, bancs et hauts-fonds
  shelfNear: 8,
  shelfEdge: 160,
  bankAmplitude: 45,
  // Glacis puis plaine abyssale : profondeur atteinte et distance de raccord
  plainDepth: 4300,
  plainReach: 30,
  plainAmplitude: 160,
  // Fosses de subduction et dorsales océaniques
  trenchGain: 3800,
  ridgeCrest: 2300,
  // Monts sous-marins : maille de tirage (px), part des mailles occupées, rayon et hauteur
  seamountCell: 52,
  seamountShare: 0.09,
  seamountRadius: [6, 13],
  seamountHeight: [1400, 3600],
  // Canyons sous-marins dans le prolongement des fleuves : espacement des têtes, creusement relatif
  canyonSpacing: 14,
  canyonCut: 0.42,
  canyonMaxCut: 1800,
  // Distance aux bords de la carte (px) sur laquelle les reliefs sous-marins s'effacent
  edgeFade: 56,
};

// Reliefs remarquables retenus par tuile pour l'inspecteur
export const SEA_FEATURE = { NONE: 0, CANYON: 1, TRENCH: 2, RIDGE: 3, SEAMOUNT: 4 };
export const SEA_FEATURE_NAMES = ['', 'Canyon sous-marin', 'Fosse océanique', 'Dorsale océanique', 'Mont sous-marin'];

// Zones de navigation : vitesse des navires, colonnes embarquées et émissaires ; risques par pixel parcouru
// storm : tempête (perte d'une partie des troupes) ; wreck : naufrage (tout est perdu)
export const SEA_ZONES = {
  shelf: { name: 'Plateau continental', speed: 0.85, storm: 0.00002, wreck: 0 },
  slope: { name: 'Talus continental', speed: 1.0, storm: 0.00012, wreck: 0.000015 },
  open: { name: 'Haute mer', speed: 1.15, storm: 0.00026, wreck: 0.000045 },
  trench: { name: 'Mer formée au-dessus des fosses', speed: 1.15, storm: 0.00036, wreck: 0.00007 },
};
// Profondeur à partir de laquelle on quitte le talus pour la haute mer
export const OPEN_SEA_DEPTH = 2500;

// Aggravation saisonnière : coups de vent d'hiver sur les mers froides, cyclones de la saison des pluies sur les mers chaudes
export const SEA_HAZARD = {
  winterColdGain: 1.6,
  monsoonWarmGain: 1.3,
  coldSeaBelow: 0.38,
  warmSeaAbove: 0.68,
};

// Paramètre de partie « Tempêtes et naufrages » : multiplicateur des risques de toutes les zones
export const SEA_PERIL_MULT = { none: 0, rare: 0.5, normal: 1, frequent: 2 };

// Part des troupes emportée par une tempête (tirée entre ces bornes)
export const SEA_STORM_LOSS = [0.1, 0.3];

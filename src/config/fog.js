/**
 * Rôle : Constantes du brouillard de guerre : portée de vue des terres et des unités, tailles et prix des expéditions, portée et étendue découverte selon les hommes, usage par l'IA.
 * Exports : SIGHT_RANGE, UNIT_SIGHT, SIGHT_WOBBLE, CONTACT_MARGIN, EXPEDITIONS, EXPEDITION_RANGE, EXPEDITION_REACH, EXPEDITION_COST, EXPEDITION_RETURN, EXPEDITION_MAX, SURVEY_SECONDS, FOG_AI.
 * Dépendances : aucune.
 */

// Cases vues au-delà de ses frontières et de celles de ses alliés (paramètre « Portée de la vue »)
export const SIGHT_RANGE = { short: 14, normal: 22, far: 36 };

// Cases vues autour d'un bateau, d'un contingent ou d'un émissaire en route
export const UNIT_SIGHT = 11;

// Lisière du nuage irrégulière : la portée varie de cette part d'un endroit à l'autre
export const SIGHT_WOBBLE = 0.14;

// Deux factions se rencontrent d'un peu plus loin que la vue : tout pays aperçu est un pays connu
export const CONTACT_MARGIN = 1.2;

// share et min : hommes engagés, du simple au double d'une taille à la suivante
export const EXPEDITIONS = [
  { id: 'small', label: 'Petite expédition', share: 0.09, min: 150 },
  { id: 'medium', label: 'Expédition', share: 0.18, min: 300 },
  { id: 'large', label: 'Grande expédition', share: 0.36, min: 600 },
];

// Portée : cases gagnées par homme engagé au-delà de la vue du pays. Au départ une expédition dépasse à peine la vue,
// et la carte s'ouvre à mesure que l'armée grandit
export const EXPEDITION_RANGE = 0.04;

// Rayon découvert autour du but, selon les hommes encore en vie. Les hommes nécessaires croissent de façon exponentielle :
// hommes = men × (e^((rayon - UNIT_SIGHT) / step) - 1), soit près de trois fois plus tous les « step » cases.
// route : part de ce rayon découverte en chemin, jamais moins qu'une unité ordinaire
export const EXPEDITION_REACH = { men: 700, step: 12, route: 0.45 };

// Paramètre « Expéditions » : multiplie les hommes engagés pour une même portée et une même étendue ; 0 : interdites
export const EXPEDITION_COST = { none: 0, light: 0.6, normal: 1, steep: 1.5 };

// Part des survivants qui reprend les armes au retour : même réussie, une expédition coûte cher
export const EXPEDITION_RETURN = 0.5;

// Expéditions en route au même moment, par pays
export const EXPEDITION_MAX = 2;

// Temps passé sur place à relever les alentours
export const SURVEY_SECONDS = 6;

export const FOG_AI = {
  // Colonisation d'une côte libre : distance maximale, en part de la carte, au lieu de toute la carte
  colonyReach: 0.38,
  // Expédition d'une nation : à partir de (s), chance par réflexion, remplissage et effectif minimaux
  from: 70,
  chance: 0.05,
  minCap: 0.55,
  minTroops: 1500,
  // Effectif minimal pour chaque taille, en multiple de minTroops
  sizes: { small: 1, medium: 3, large: 8 },
  // Buts choisis d'au moins ce multiple de la portée de vue à cette part de la carte
  near: 1.3,
  far: 0.5,
  // Au-delà de ce nombre de nations connues, elle n'a plus besoin d'explorer
  enough: 5,
};

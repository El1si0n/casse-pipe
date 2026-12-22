/**
 * Rôle : Réglages du renseignement : jugement des IA sur les forces adverses, et règle « Effectifs étrangers : estimés » (précision, vieillissement, espions).
 * Exports : INTEL_ERROR, INTEL_EXACT, INTEL_FRESH, INTEL_LIFE, INTEL_DRIFT_PERIOD, INTEL_AI_SKILL, TRIBE_ESTIMATE_ERROR, SPY_*, REL_SPY_CAUGHT.
 * Dépendances : aucune.
 */

// Écart maximal entre l'effectif réel et l'effectif estimé, selon ce que l'on sait de l'autre faction
export const INTEL_ERROR = {
  far: 0.4, // aucune frontière commune
  neighbor: 0.2,
  war: 0.1, // combats en cours : les armées se voient de près
  envoy: 0.05, // émissaire reçu à la cour et rentré vivant
  exact: 0, // allié, ou espion arrivé au cœur du pays
};
// Sous cet écart, le chiffre est donné comme exact
export const INTEL_EXACT = 0.02;
// Un renseignement reste net ce temps-là (s), puis s'émousse jusqu'à ne plus rien valoir au bout du second délai (s)
export const INTEL_FRESH = 20;
export const INTEL_LIFE = 90;
// L'erreur dérive lentement d'une valeur à l'autre (s) : observer plus souvent n'apprend rien de plus
export const INTEL_DRIFT_PERIOD = 60;
// Coup d'œil des IA selon leur niveau : multiplie l'écart (règle « estimés » ; en partie classique, voir estimateError dans factions.js)
export const INTEL_AI_SKILL = { calm: 1.3, normal: 1, hard: 0.6 };
// Écart de jugement d'une tribu en partie classique
export const TRIBE_ESTIMATE_ERROR = 0.18;

// Espions : part des troupes engagée (bornée), perdue une fois l'espion en place ; rendue s'il est rappelé avant
export const SPY_SHARE = 0.01;
export const SPY_MIN = 20;
export const SPY_MAX = 150;
// Risque d'être démasqué par tuile du pays espionné, et part du risque d'un émissaire en territoire tiers
export const SPY_RISK_PER_TILE = 0.004;
export const SPY_TRANSIT_RISK = 0.5;
export const REL_SPY_CAUGHT = -14;
// IA : chance d'y penser à chaque réflexion, effectif minimal, début (s), rapport de forces qui mérite d'être vérifié
export const SPY_AI = { chance: 0.05, minTroops: 1200, from: 60, minRatio: 0.7, maxRatio: 2.2, staleError: 0.15 };

/**
 * Rôle : Constantes et paramètres d’équilibrage du système d’alliances, trêves, relations, dilemmes et trahisons.
 * Exports : constantes ALLIANCE_*, BETRAYAL_*, CONFLICT_*, DILEMMA_*, PROPOSAL_*, RELATION_*, REL_*, HEGEMON_*, EMISSARY_*, TRUCE_*.
 * Dépendances : aucune.
 */

export const ALLIANCE_RENEW_WINDOW = 30;
export const ALLIANCE_EXPIRE_TRUCE = 10;
export const BETRAYAL_TRUCE = 15;
// Paramètre de partie « Poids d'une trahison » : durée de la marque de traître (s), multiplicateur de la rancune
// des nations et probabilité qu'une IA en position de trahir passe à l'acte à chaque réflexion
export const BETRAYAL_WEIGHT = {
  light: { traitor: 30, grudge: 0.5, aiChance: 0.12 },
  normal: { traitor: 60, grudge: 1, aiChance: 0.08 },
  heavy: { traitor: 120, grudge: 1.5, aiChance: 0.05 },
};

export const CONFLICT_MARK_DURATION = 30;
export const DILEMMA_MIN_DELAY = 4;
export const DILEMMA_MAX_DELAY = 8;
export const DILEMMA_TEMP = 22;

export const PROPOSAL_LIFETIME = 15;
export const PROPOSAL_COOLDOWN = 20;
export const AI_OFFER_COOLDOWN = 45;

export const RELATION_MIN = -100;
export const RELATION_MAX = 100;
export const RELATION_DECAY_PER_SEC = 0.22;

export const HEGEMON_LAND_SHARE = 0.24;

export const REL_ATTACK_DECLARE = -38;
export const REL_ATTACK_CAPTURE = -0.45;
export const REL_ATTACK_ALLY_DECLARE = -28;
export const REL_ATTACK_ALLY_CAPTURE = -0.25;
export const REL_HELP_ENEMY_DECLARE = 14;
export const REL_HELP_ENEMY_CAPTURE = 0.42;
export const REL_ALLIANCE_SIGNED = 16;
export const REL_BETRAY_VICTIM = -70;
export const REL_BETRAY_GLOBAL = -25;
export const REL_PEACE_BORDER_PER_SEC = 0.28;
export const REL_PEACE_BORDER_CAP = 18;
export const REL_REFUSE_PENALTY = -4;

export const MIN_REINFORCE_TROOPS = 80;
export const REINFORCE_EFFICIENCY = 0.88;
export const REINFORCE_COOLDOWN = 8;
export const AI_REINFORCE_COOLDOWN = 22;
export const CONTINGENT_SPEED = 10.2;
export const MAX_CONTINGENTS_PER_ENTITY = 2;

// Émissaires d'alliance : vitesse (≈ 1,6 × un contingent), risque d'interception par tuile de territoire hostile traversée
export const EMISSARY_SPEED = 16.3;
export const EMISSARY_MAX_AGE = 150;
export const EMISSARY_RISK_PER_TILE = {
  enemy: 0.016,
  enemy_ally: 0.01,
  hostile: 0.008,
  tribe: 0.005,
};
// Escorte de l'émissaire : part des troupes prélevée au départ (bornée), rendue au pays s'il revient vivant
export const EMISSARY_ESCORT_SHARE = 0.03;
export const EMISSARY_ESCORT_MIN = 40;
export const EMISSARY_ESCORT_MAX = 600;
export const EMISSARY_ESCORT_LOST = 10; // sous ce seuil, l'escorte usée par le terrain ou la mer ne protège plus l'émissaire

// Trêves négociées par émissaire (pendant une guerre ou peu après les derniers combats)
export const TRUCE_DURATION = 45;
// Délai avant de redemander une trêve au même ennemi, identique pour le joueur et les IA (relancé à l'envoi et au refus)
export const TRUCE_COOLDOWN = 90;
export const TRUCE_AI_MIN_WISH = 0.7; // envie minimale de paix avant qu'une IA envoie un émissaire de trêve
// Fierté d'une nation IA, tirée en début de partie : part des nations (weight), malus à son envie de paix (resolve),
// fréquence de ses demandes (askMult) et chances d'accepter une demande reçue (acceptMult)
export const TRUCE_TEMPERS = {
  proud: { weight: 0.45, resolve: 42, askMult: 0.06, acceptMult: 0.25 },
  measured: { weight: 0.4, resolve: 20, askMult: 0.2, acceptMult: 0.7 },
  conciliatory: { weight: 0.15, resolve: 0, askMult: 1, acceptMult: 1 },
};
export const TRUCE_WAR_MEMORY = 30; // combats récents : la paix reste négociable 30 s après la dernière prise
export const TRUCE_LEDGER_HALFLIFE = 25; // demi-vie du bilan de guerre (tuiles prises de part et d'autre)
export const TRUCE_FRONT_RISK = 0.03; // risque d'interception par tuile dans la zone de combat chaude
export const REL_TRUCE_SIGNED = 8;
export const REL_TRUCE_REFUSED = -2;

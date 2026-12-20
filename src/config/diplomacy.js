/**
 * Rôle : Constantes et paramètres d'équilibrage du système d'alliances, relations, dilemmes et trahisons.
 * Exports : constantes ALLIANCE_*, BETRAYAL_*, CONFLICT_*, DILEMMA_*, TRAITOR_*, PROPOSAL_*, RELATION_*, REL_*, HEGEMON_*, EMISSARY_*.
 * Dépendances : aucune.
 */

export const ALLIANCE_DURATION = 150; // 2 min 30 en vitesse 1x
export const ALLIANCE_RENEW_WINDOW = 30;
export const ALLIANCE_EXPIRE_TRUCE = 10;
export const BETRAYAL_TRUCE = 15;
export const TRAITOR_DURATION = 60;
export const MAX_ALLIES = 2;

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

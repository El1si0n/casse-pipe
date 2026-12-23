/**
 * Rôle : Constantes globales de simulation, version du jeu, seuils tactiques, paliers de vitesse et voisinages.
 * Exports : GAME_VERSION, SEA_LEVEL, TICK_STEP, SPEED_STEPS, *_ORDER, constantes navales/débarquement/UI, DX4/DY4, HYDRO_*, NAVAL_*.
 * Dépendances : aucune.
 */

export const GAME_VERSION = '0.10.50';

export const SEA_LEVEL = 0.42;
export const TICK_STEP = 1 / 15;

export const MIN_NAVAL_TROOPS = 60;
export const MIN_ATTACK_TROOPS = 25;
// Part des troupes engagée par une offensive : bornes et cran du curseur, pas des touches T et Y (l'IA se fixe des bornes plus étroites)
export const ATTACK_RATIO_MIN = 0.05;
export const ATTACK_RATIO_MAX = 0.95;
export const ATTACK_RATIO_STEP = 0.05;
export const ATTACK_RATIO_KEY_STEP = 0.1;
export const SHIP_SPEED = 9.4;
// Débarquement : surcoût de chaque case prise à l'ennemi, pertes à l'accostage (part des troupes perdue) et taille maximale de la tête de pont
export const LANDING_COST_MULT = 1.35;
export const LANDING_LOSS_ENEMY = 0.15;
export const LANDING_LOSS_FREE = 0.08;
export const BEACHHEAD_MAX_ENEMY = 14;
export const BEACHHEAD_MAX_FREE = 18;
// Appui long sur une pastille de front pour arrêter l'offensive (ms)
export const FRONT_STOP_HOLD_MS = 420;
export const SPEED_STEPS = [0.5, 1, 2];
// Partie à plusieurs : temps laissé à chacun pour choisir sa capitale, avant un site tiré au hasard (secondes)
export const PLACEMENT_SECONDS = 45;

export const MAX_INLAND_ENCLAVE = 260;
export const MAX_ENCIRCLED_POCKET = 360;
// Siège d'une poche encerclée : fréquence du contrôle (ticks), part des troupes perdue par seconde, effectif sous lequel elle capitule
export const SIEGE_CHECK_TICKS = 5;
export const SIEGE_ATTRITION = 0.025;
export const SIEGE_SURRENDER_BASE = 150;
export const SIEGE_SURRENDER_PER_TILE = 1.2;

export const ARCHETYPE_ORDER = ['continents', 'archipelago', 'pangea', 'fjords'];
export const SIZE_ORDER = ['compact', 'standard', 'large', 'huge'];
export const DIFF_ORDER = ['calm', 'normal', 'hard'];
export const SEED_WORDS = ['ALPES', 'NORD', 'FJORD', 'DELTA', 'CREST', 'RIFT', 'ATLAS', 'VAL'];

// Voisinage 4-connexe (haut/bas/gauche/droite)
export const DX4 = [1, 0, -1, 0];
export const DY4 = [0, 1, 0, -1];

// Voisinage 8-connexe pour l'hydrologie Priority-Flood : (d & 1) === 1 identifie les diagonales
export const HYDRO_DX8 = [1, 1, 0, -1, -1, -1, 0, 1];
export const HYDRO_DY8 = [0, 1, 1, 1, 0, -1, -1, -1];

// Voisinage 8-connexe pour l'A* naval : d >= 4 identifie les diagonales (anti-coupe de coin)
export const NAVAL_DX8 = [1, 0, -1, 0, 1, -1, 1, -1];
export const NAVAL_DY8 = [0, 1, 0, -1, 1, 1, -1, -1];
export const NAVAL_COST8 = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

/**
 * Rôle : Constantes globales de simulation, version du jeu, seuils tactiques, paliers de vitesse et voisinages.
 * Exports : GAME_VERSION, SEA_LEVEL, TICK_STEP, SPEED_STEPS, *_ORDER, constantes navales/débarquement/UI, DX4/DY4, HYDRO_*, NAVAL_*.
 * Dépendances : aucune.
 */

export const GAME_VERSION = '0.10.95';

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
// Vitesse maximale d'un front (cases par seconde), quels que soient l'armée et le terrain
export const FRONT_MAX_SPEED = 6;
// Deux offensives adverses menées côte à côte se heurtent dès que leurs assauts sont à moins de cette distance (cases)
export const FLANK_CLASH_REACH = 34;
// Débarquement : surcoût de chaque case prise à l'ennemi, pertes à l'accostage (part des troupes perdue)
export const LANDING_COST_MULT = 1.35;
export const LANDING_LOSS_ENEMY = 0.15;
export const LANDING_LOSS_FREE = 0.03;
// Tête de pont : nombre de cases qu'elle ne dépasse jamais et effectif débarqué qui l'atteint, bien plus faible sur une côte libre
export const BEACHHEAD_LIMIT = 20;
export const BEACHHEAD_FULL_ENEMY = 80000;
export const BEACHHEAD_FULL_FREE = 10000;
// Appui long sur une pastille de front pour arrêter l'offensive (ms)
export const FRONT_STOP_HOLD_MS = 420;
export const SPEED_STEPS = [0.5, 1, 2];
// Partie à plusieurs : temps laissé à chacun pour choisir sa capitale, avant un site tiré au hasard (secondes)
export const PLACEMENT_SECONDS = 45;

export const MAX_INLAND_ENCLAVE = 260;
// Partie de pays encerclée : taille à partir de laquelle sa garnison tient au lieu de tomber d'un coup, part du pays au-delà
// de laquelle elle vit sans le reste, fréquence du contrôle (ticks), troupes par case où elle se rend
export const POCKET_MIN_TILES = 40;
export const POCKET_MAX_SHARE = 0.25;
export const SIEGE_CHECK_TICKS = 15;
export const SIEGE_SURRENDER_PER_TILE = 1.2;
// Cœur d'un pays enfermé d'un seul coup : effectif, en plus de celui par case, sous lequel il est annexé aussitôt
export const CORE_SURRENDER_BASE = 150;

// Taille sous laquelle un pays disparaît : ses dernières cases vont à celui qui lui a pris la précédente
export const MIN_STATE_TILES = 5;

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

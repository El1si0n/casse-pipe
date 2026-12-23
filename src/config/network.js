/**
 * Rôle : Constantes du jeu à plusieurs : adresse du relais, taille d'un salon, longueurs du nom et du code, délais de surveillance de la connexion.
 * Exports : RELAY_URL, MAX_PLAYERS, PLAYER_NAME_MAX, ROOM_CODE_LENGTH, SEED_MAX, HEARTBEAT_MS, WATCH_MS, MATCH_SILENCE_MS, IDLE_SILENCE_MS, RETRY_MS, RETRY_FOR_MS, CHECK_TICKS, AIM_MS, AIM_REPEAT_MS.
 * Dépendances : aucune.
 */

// Relais Cloudflare du dossier relais/ : il ne fait passer que les ordres, la partie se calcule dans chaque navigateur
export const RELAY_URL = 'wss://relais-cassepipe.elision.dev';

export const MAX_PLAYERS = 8;
// Même valeur que NAME_MAX dans relais/src/salon.js, qui coupe aussi les noms
export const PLAYER_NAME_MAX = 28;
export const ROOM_CODE_LENGTH = 5;
export const SEED_MAX = 64;

// Le relais envoie un tour toutes les 133 ms : un long silence en pleine partie est une coupure
export const HEARTBEAT_MS = 20000;
export const WATCH_MS = 2000;
export const MATCH_SILENCE_MS = 8000;
// Au salon ou en pause, seuls les battements répondent ; un onglet caché ne les envoie qu'une fois par minute
export const IDLE_SILENCE_MS = 150000;

// Coupure en pleine partie : nouvel essai toutes les 2 s. Le relais, lui, confie le pays à l'IA au bout de 20 s, jusqu'au retour du joueur
export const RETRY_MS = 2000;
export const RETRY_FOR_MS = 180000;

// Pas de simulation entre deux empreintes de la partie comparées entre les machines (10 s)
export const CHECK_TICKS = 150;

// Choix des capitales : case visée envoyée aux autres joueurs au plus toutes les 100 ms, et rappelée toutes les 2 s sans mouvement
export const AIM_MS = 100;
export const AIM_REPEAT_MS = 2000;

/**
 * Rôle : Constantes du jeu à plusieurs : adresse du relais, taille d'un salon, longueurs du nom et du code, délais de surveillance de la connexion.
 * Exports : RELAY_URL, MAX_PLAYERS, PLAYER_NAME_MAX, ROOM_CODE_LENGTH, SEED_MAX, HEARTBEAT_MS, MATCH_SILENCE_MS, IDLE_SILENCE_MS.
 * Dépendances : aucune.
 */

// Relais Cloudflare du dossier relais/ : il ne fait passer que les ordres, la partie se calcule dans chaque navigateur
export const RELAY_URL = 'wss://relais-cassepipe.elision.dev';

export const MAX_PLAYERS = 8;
export const PLAYER_NAME_MAX = 16;
export const ROOM_CODE_LENGTH = 5;
export const SEED_MAX = 64;

// Le relais envoie un tour toutes les 133 ms : un long silence en pleine partie est une coupure
export const HEARTBEAT_MS = 20000;
export const MATCH_SILENCE_MS = 20000;
// Au salon ou en pause, seuls les battements répondent ; un onglet caché ne les envoie qu'une fois par minute
export const IDLE_SILENCE_MS = 150000;

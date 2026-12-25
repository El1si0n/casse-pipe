/**
 * Rôle : Réglages de partie partagés dans un salon : lecture depuis le menu, contrôle de ce qui arrive du réseau, clé de carte ; remise en forme des noms de joueurs.
 * Exports : cleanSetup, typedPlayerName, cleanPlayerName, mapKey.
 * Dépendances : src/config/constants.js, network.js, src/state/match-rules.js.
 */

import { ARCHETYPE_ORDER, DIFF_ORDER, SIZE_ORDER } from '../config/constants.js';
import { MAX_PLAYERS, PLAYER_NAME_MAX, SEED_MAX } from '../config/network.js';
import { normalizeRules, pickMapRules } from '../state/match-rules.js';

const admit = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** Copie valide des réglages qui font la partie, qu'ils viennent du menu ou d'un autre joueur. */
export function cleanSetup(source) {
  const from = source && typeof source === 'object' ? source : {};
  return {
    seed: typeof from.seed === 'string' && from.seed ? from.seed.slice(0, SEED_MAX) : 'FRONT',
    archetype: admit(from.archetype, ARCHETYPE_ORDER, 'continents'),
    size: admit(from.size, SIZE_ORDER, 'standard'),
    difficulty: admit(from.difficulty, DIFF_ORDER, 'normal'),
    rules: normalizeRules(from.rules),
    // Camp voulu pour chaque place du salon, dans l'ordre des joueurs (vide : à tour de rôle)
    sides: Array.isArray(from.sides) ? from.sides.slice(0, MAX_PLAYERS).map((side) => (Number.isInteger(side) && side >= 0 ? side % 12 : 0)) : [],
  };
}

/**
 * Nom saisi par le joueur : lettres, chiffres, espaces et quelques signes, '' s'il n'en reste rien.
 * « VOUS » désigne le joueur sans nom de cet écran et ne peut être pris.
 */
export function typedPlayerName(raw) {
  const name = String(raw ?? '').replace(/[^\p{L}\p{N} '._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, PLAYER_NAME_MAX).trim();
  return name.toUpperCase() === 'VOUS' ? '' : name;
}

/** Nom montré aux autres joueurs. Tout nom reçu du réseau passe par ici, car certains panneaux l'écrivent en HTML. */
export function cleanPlayerName(raw) {
  return typedPlayerName(raw) || 'Joueur';
}

/** Deux réglages de même clé donnent la même carte. */
export function mapKey(setup) {
  return JSON.stringify([setup.seed, setup.archetype, setup.size, pickMapRules(setup.rules)]);
}

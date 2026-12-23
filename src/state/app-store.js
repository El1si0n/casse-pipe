/**
 * Rôle : État de session client/UI (configuration de partie, viewport, survol, pointeur, clavier) et mémoire des réglages du menu et du son.
 * Exports : createAppStore, saveMenuSettings, loadPlayerName, savePlayerName, loadAudioSettings, saveAudioSettings.
 * Dépendances : src/config/constants.js (listes de valeurs admises), match-rules.js, localStorage.
 */

import { ARCHETYPE_ORDER, DIFF_ORDER, SIZE_ORDER } from '../config/constants.js';
import { normalizeRules } from './match-rules.js';

const SETTINGS_KEY = 'casse-pipe:settings';
const LEGACY_COLOR_KEY = 'casse-pipe:playerColor';
const AUDIO_KEY = 'casse-pipe:audio';
const NAME_KEY = 'casse-pipe:nom';

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function loadMenuSettings() {
  let saved = {};
  try {
    saved = JSON.parse(readStorage(SETTINGS_KEY) || '{}') || {};
  } catch {
    saved = {};
  }
  return {
    archetype: pick(saved.archetype, ARCHETYPE_ORDER, 'continents'),
    size: pick(saved.size, SIZE_ORDER, 'standard'),
    difficulty: pick(saved.difficulty, DIFF_ORDER, 'normal'),
    playerColor: typeof saved.playerColor === 'string' ? saved.playerColor : readStorage(LEGACY_COLOR_KEY) || 'blue',
    rules: normalizeRules(saved.rules),
  };
}

// La graine n'est pas mémorisée : chaque visite propose une nouvelle carte.
export function saveMenuSettings(config) {
  try {
    window.localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        archetype: config.archetype,
        size: config.size,
        difficulty: config.difficulty,
        playerColor: config.playerColor,
        rules: config.rules,
      })
    );
  } catch {}
}

/** Nom montré aux autres joueurs, mémorisé sur cette machine. */
export function loadPlayerName() {
  return readStorage(NAME_KEY) || '';
}

export function savePlayerName(name) {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {}
}

function clampVolume(value, fallback) {
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;
}

export function loadAudioSettings() {
  let saved = {};
  try {
    saved = JSON.parse(readStorage(AUDIO_KEY) || '{}') || {};
  } catch {
    saved = {};
  }
  return {
    music: clampVolume(saved.music, 0.5),
    sfx: clampVolume(saved.sfx, 0.7),
    muted: saved.muted === true,
  };
}

export function saveAudioSettings(settings) {
  try {
    window.localStorage.setItem(
      AUDIO_KEY,
      JSON.stringify({ music: settings.music, sfx: settings.sfx, muted: settings.muted })
    );
  } catch {}
}

export function createAppStore(initialSeed) {
  return {
    config: {
      ...loadMenuSettings(),
      seed: initialSeed,
    },
    viewport: {
      width: 1280,
      height: 720,
      dpr: 1,
    },
    // Réglages reçus de l'hôte d'un salon : ils ne remplacent jamais ceux que ce joueur a mémorisés
    isConfigBorrowed: false,
    hoverTile: null,
    hoveredOfferEntityId: 0,
    activeContextTarget: null,
    contextMarker: null,
    pillHold: null,
    // Écran de fin affiché : HUD effacé, commandes de jeu bloquées, caméra en dérive comme au menu
    outcomeOpen: false,
    keysPressed: new Set(),
    pointer: {
      down: false,
      button: 0,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
    },
  };
}

/**
 * Rôle : État de session client/UI (configuration de partie, viewport, survol, pointeur, clavier) et mémoire des réglages du menu, du son, des notes de version vues, des polices des titres et de la place tenue dans une partie à plusieurs.
 * Exports : createAppStore, saveMenuSettings, loadPlayerName, savePlayerName, loadSeenVersion, saveSeenVersion, loadTitleFonts, saveTitleFonts, loadSeat, saveSeat, dropSeat, forgetTabSeat, loadAudioSettings, saveAudioSettings.
 * Dépendances : src/config/constants.js (listes de valeurs admises), match-rules.js, localStorage.
 */

import { ARCHETYPE_ORDER, DIFF_ORDER, SIZE_ORDER } from '../config/constants.js';
import { normalizeRules } from './match-rules.js';

const SETTINGS_KEY = 'casse-pipe:settings';
const LEGACY_COLOR_KEY = 'casse-pipe:playerColor';
const AUDIO_KEY = 'casse-pipe:audio';
const NAME_KEY = 'casse-pipe:nom';
const SEEN_KEY = 'casse-pipe:notes-vues';
const TITLE_FONTS_KEY = 'casse-pipe:polices-titres';
const SEAT_KEY = 'casse-pipe:place';
const SEAT_LIFE_MS = 6 * 3600000; // durée maximale d'une partie au relais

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

/** Nom choisi par le joueur, mémorisé sur cette machine ; '' s'il n'en a pas. */
export function loadPlayerName() {
  return readStorage(NAME_KEY) || '';
}

export function savePlayerName(name) {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {}
}

/** Dernière version dont ce joueur a vu les notes : '' pour un habitué d'avant cette mémoire, null à la toute première visite. */
export function loadSeenVersion() {
  const seen = readStorage(SEEN_KEY);
  if (seen) return seen;
  return readStorage(SETTINGS_KEY) || readStorage(LEGACY_COLOR_KEY) || readStorage(NAME_KEY) ? '' : null;
}

export function saveSeenVersion(version) {
  try {
    window.localStorage.setItem(SEEN_KEY, version);
  } catch {}
}

/** Dernière police (clé de LABEL_FONTS) de chaque titre du jeu, pour ne pas montrer deux fois de suite la même : { menu, hud, outcome }. */
export function loadTitleFonts() {
  try {
    return JSON.parse(readStorage(TITLE_FONTS_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveTitleFonts(fonts) {
  try {
    window.localStorage.setItem(TITLE_FONTS_KEY, JSON.stringify(fonts));
  } catch {}
}

/**
 * Place dans une partie à plusieurs, à retrouver après un rechargement : { code, key, isSameTab }, ou null.
 * Celle de l'onglet passe avant celle du navigateur, que deux onglets peuvent se disputer.
 */
export function loadSeat() {
  for (const storage of ['sessionStorage', 'localStorage']) {
    try {
      const seat = JSON.parse(window[storage].getItem(SEAT_KEY));
      if (seat && seat.code && seat.key && Date.now() - seat.at < SEAT_LIFE_MS) {
        return { code: String(seat.code), key: String(seat.key), isSameTab: storage === 'sessionStorage' };
      }
    } catch {}
  }
  return null;
}

/** seat : { code, key }. */
export function saveSeat(seat) {
  const text = JSON.stringify({ ...seat, at: Date.now() });
  try {
    window.sessionStorage.setItem(SEAT_KEY, text);
    window.localStorage.setItem(SEAT_KEY, text);
  } catch {}
}

/** Partie finie ou quittée : oublie cette place, sans toucher à celle qu'un autre onglet aurait mémorisée depuis. */
export function dropSeat(key) {
  for (const storage of ['sessionStorage', 'localStorage']) {
    try {
      if (JSON.parse(window[storage].getItem(SEAT_KEY))?.key === key) window[storage].removeItem(SEAT_KEY);
    } catch {}
  }
}

/** La partie se joue désormais dans un autre onglet : celui-ci ne doit pas la reprendre de lui-même. */
export function forgetTabSeat() {
  try {
    window.sessionStorage.removeItem(SEAT_KEY);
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
    playerName: loadPlayerName(), // hors de config, que l'hôte d'un salon peut remplacer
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
    surveyPreview: null, // zone qu'une expédition découvrirait, montrée depuis le menu contextuel
    pillHold: null,
    // Écran de fin affiché : HUD effacé, commandes de jeu bloquées, caméra en dérive comme au menu
    outcomeOpen: false,
    keysPressed: new Set(),
    pointer: {
      isTouch: false, // dernier appui donné au doigt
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

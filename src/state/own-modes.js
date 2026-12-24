/**
 * Rôle : Modes de jeu créés par le joueur : jeux complets de réglages, nommés et décrits, mémorisés sur cette machine.
 * Exports : loadOwnModes, cleanModeText, findOwnMode, saveOwnMode, deleteOwnMode.
 * Dépendances : src/config/game-modes.js, src/state/match-rules.js, localStorage.
 */

import { MODE_NAME_MAX, MODE_NOTE_MAX, OWN_MODES_MAX } from '../config/game-modes.js';
import { normalizeRules } from './match-rules.js';

const OWN_MODES_KEY = 'casse-pipe:modes';

/** Nom (par défaut) ou description d'un mode, sans espaces superflus. */
export function cleanModeText(raw, max = MODE_NAME_MAX) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

const sameName = (a, b) => a.toLocaleUpperCase('fr') === b.toLocaleUpperCase('fr');

/** Modes du joueur, du plus ancien au plus récent : [{ name, note, rules }], réglages toujours complets et valides. */
export function loadOwnModes() {
  let saved = [];
  try {
    saved = JSON.parse(window.localStorage.getItem(OWN_MODES_KEY) || '[]');
  } catch {}
  if (!Array.isArray(saved)) return [];
  return saved
    .map((mode) => ({
      name: cleanModeText(mode?.name),
      note: cleanModeText(mode?.note, MODE_NOTE_MAX),
      rules: normalizeRules(mode?.rules),
    }))
    .filter((mode) => mode.name)
    .slice(0, OWN_MODES_MAX);
}

function store(modes) {
  try {
    window.localStorage.setItem(OWN_MODES_KEY, JSON.stringify(modes));
  } catch {}
}

export function findOwnMode(modes, name) {
  return modes.find((mode) => sameName(mode.name, cleanModeText(name))) || null;
}

/** Enregistre les réglages sous ce nom, à la place du mode qui le portait déjà ; false si le nom est vide ou la liste pleine. */
export function saveOwnMode(rawName, rawNote, rules) {
  const name = cleanModeText(rawName);
  const note = cleanModeText(rawNote, MODE_NOTE_MAX);
  const modes = loadOwnModes();
  const existing = findOwnMode(modes, name);
  if (!name || (!existing && modes.length >= OWN_MODES_MAX)) return false;
  if (existing) Object.assign(existing, { note, rules: { ...rules } });
  else modes.push({ name, note, rules: { ...rules } });
  store(modes);
  return true;
}

export function deleteOwnMode(name) {
  store(loadOwnModes().filter((mode) => !sameName(mode.name, name)));
}

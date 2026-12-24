/**
 * Rôle : Onglet Modes de la fenêtre Paramètres : jeu de base, modes proposés à cumuler, modes enregistrés par le joueur.
 * Exports : createModePicker.
 * Dépendances : src/config/game-modes.js, src/state/match-rules.js, src/state/own-modes.js, src/ui/mode-art.js, src/ui/sliding-pill.js.
 */

import { GAME_BASES, GAME_MODES, MODE_NAME_MAX, MODE_NOTE_MAX, OWN_MODES_MAX } from '../config/game-modes.js';
import { hasRules, isModeOn, withoutRules } from '../state/match-rules.js';
import { cleanModeText, deleteOwnMode, findOwnMode, loadOwnModes, saveOwnMode } from '../state/own-modes.js';
import { createModeTile } from './mode-art.js';
import { attachSlidingPill } from './sliding-pill.js';

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (tag === 'button') n.type = 'button';
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function textInput(max, placeholder, label) {
  const input = node('input', 'mode-input');
  input.type = 'text';
  input.maxLength = max;
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);
  return input;
}

const CROSS = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" /></svg>';

function section(title, ...content) {
  const block = node('section', 'rule-section');
  block.setAttribute('aria-label', title);
  block.append(node('h3', 'rule-section-title', title), ...content);
  return block;
}

/** getRules() lit les réglages en cours, apply(réglages) les remplace. Renvoie { sections, sync(réglages) }. */
export function createModePicker({ getRules, apply }) {
  // Jeu de base
  const baseRow = node('div', 'rule-row');
  const baseHead = node('div', 'rule-head');
  const baseLabel = node('span', 'rule-label', 'Version');
  baseLabel.id = 'mode-base';
  baseHead.append(baseLabel, node('span', 'rule-note', 'Complet, à venir : capitales, routes, ports et forts'));
  const baseTrack = node('div', 'win-seg');
  baseTrack.setAttribute('role', 'radiogroup');
  baseTrack.setAttribute('aria-labelledby', baseLabel.id);
  for (const base of GAME_BASES) {
    const btn = node('button', 'win-seg-btn', base.label);
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(base.isReady));
    btn.classList.toggle('is-active', base.isReady);
    btn.disabled = !base.isReady;
    baseTrack.append(btn);
  }
  baseRow.append(baseHead, baseTrack);
  const basePill = attachSlidingPill(baseTrack, { itemSelector: '.win-seg-btn', pillClass: 'win-pill' });

  // Modes proposés : chacun pose ses réglages ou les rend à la partie classique, sans toucher aux autres
  const grid = node('div', 'mode-grid is-illustrated');
  const tiles = GAME_MODES.map((mode) => {
    const tile = createModeTile(mode);
    tile.el.addEventListener('click', () => {
      const rules = getRules();
      apply(isModeOn(rules, mode) ? withoutRules(rules, mode.rules) : { ...rules, ...mode.rules });
    });
    grid.append(tile.el);
    return { mode, tile };
  });

  // Modes du joueur : tous les réglages d'un coup
  let ownModes = loadOwnModes();
  const ownGrid = node('div', 'mode-grid');
  const saveRow = node('div', 'mode-save');
  const nameInput = textInput(MODE_NAME_MAX, 'Nom du mode', 'Nom du mode à enregistrer');
  const noteInput = textInput(MODE_NOTE_MAX, 'Description, facultative', 'Description du mode à enregistrer');
  const saveBtn = node('button', 'mode-save-btn', 'Enregistrer');
  saveRow.append(nameInput, noteInput, saveBtn);

  function buildOwnCard(mode) {
    const card = node('div', 'mode-card is-own');
    const pick = node('button', 'mode-pick');
    pick.append(node('span', 'mode-name', mode.name));
    if (mode.note) pick.append(node('span', 'rule-note', mode.note));
    const isActive = hasRules(getRules(), mode.rules);
    card.classList.toggle('is-active', isActive);
    pick.setAttribute('aria-pressed', String(isActive));
    // Le mode choisi remplit les champs : on le retouche, puis on l'enregistre à sa place
    pick.addEventListener('click', () => {
      nameInput.value = mode.name;
      noteInput.value = mode.note;
      apply(mode.rules);
    });
    // Effacement en deux temps : le premier clic demande, le second efface
    const remove = node('button', 'mode-remove');
    remove.innerHTML = CROSS;
    remove.setAttribute('aria-label', `Supprimer ${mode.name}`);
    remove.title = 'Supprimer';
    const disarm = () => {
      if (!remove.classList.contains('is-armed')) return;
      remove.classList.remove('is-armed');
      remove.innerHTML = CROSS;
    };
    remove.addEventListener('click', () => {
      if (!remove.classList.contains('is-armed')) {
        remove.classList.add('is-armed');
        remove.textContent = 'Supprimer';
        return;
      }
      deleteOwnMode(mode.name);
      refreshOwn();
    });
    remove.addEventListener('blur', disarm);
    remove.addEventListener('pointerleave', disarm);
    card.append(pick, remove);
    return card;
  }

  function refreshOwn() {
    ownModes = loadOwnModes();
    renderOwn();
  }

  function renderOwn() {
    ownGrid.replaceChildren(...ownModes.map(buildOwnCard));
    ownGrid.classList.toggle('is-hidden', ownModes.length === 0);
    syncSave();
  }

  function syncSave() {
    const name = cleanModeText(nameInput.value);
    const isKnown = findOwnMode(ownModes, name) !== null;
    const isFull = !isKnown && ownModes.length >= OWN_MODES_MAX;
    saveBtn.textContent = isKnown ? 'Remplacer' : 'Enregistrer';
    saveBtn.disabled = !name || isFull;
    saveBtn.title = isFull ? `${OWN_MODES_MAX} modes au maximum` : 'Enregistrer tous les réglages actuels';
  }

  function save() {
    if (saveBtn.disabled || !saveOwnMode(nameInput.value, noteInput.value, getRules())) return;
    nameInput.value = noteInput.value = '';
    refreshOwn();
  }

  nameInput.addEventListener('input', () => {
    // Nom d'un mode existant : sa description revient, pour ne pas l'effacer sans le vouloir
    if (!noteInput.value) noteInput.value = findOwnMode(ownModes, nameInput.value)?.note ?? '';
    syncSave();
  });
  for (const input of [nameInput, noteInput]) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
    });
  }
  saveBtn.addEventListener('click', save);

  return {
    sections: [
      section('Jeu de base', baseRow),
      section('Modes à cumuler', grid),
      section('Vos modes', ownGrid, saveRow),
    ],
    sync(rules) {
      basePill.sync();
      for (const { mode, tile } of tiles) tile.setActive(mode.isReady && isModeOn(rules, mode));
      renderOwn();
    },
  };
}

/**
 * Rôle : Fenêtre flottante « À plusieurs » ouverte au-dessus du titre : nom du joueur, création ou code d'un salon, puis joueurs présents.
 * Exports : createLobbyPanel.
 * Dépendances : src/config/factions.js (couleurs), src/config/network.js, src/ui/floating-window.js.
 */

import { getPlayerPalette } from '../config/factions.js';
import { MAX_PLAYERS, PLAYER_NAME_MAX, ROOM_CODE_LENGTH } from '../config/network.js';
import { createFloatingWindow } from './floating-window.js';

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (tag === 'button') n.type = 'button';
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function textInput(className, maxLength, label, placeholder) {
  const input = node('input', className);
  input.type = 'text';
  input.maxLength = maxLength;
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);
  return input;
}

// Ligne du salon : libellé, champ ou valeur, puis bouton éventuel, chacun à part
function field(key, ...content) {
  const line = node('div', 'lobby-field');
  line.append(node('span', 'lobby-key', key), ...content);
  return line;
}

/** on : { name(nom), comeBack(), create(), join(code), leave(), copy(code) } ; la fenêtre n'affiche que ce que render() lui donne. */
export function createLobbyPanel({ dom, name, on }) {
  const openBtn = dom.btnMultiplayer;
  const status = node('p', 'lobby-status');
  status.setAttribute('role', 'status');

  // Hors salon : créer ou rejoindre
  const entry = node('div', 'lobby-entry');
  const nameInput = textInput('lobby-input', PLAYER_NAME_MAX, 'Votre nom', 'Votre nom');
  nameInput.value = name;
  const backBtn = node('button', 'lobby-btn is-wide is-strong', 'Revenir dans la partie');
  const createBtn = node('button', 'lobby-btn is-wide is-strong', 'Créer un salon');
  const codeInput = textInput('lobby-input lobby-code-input', ROOM_CODE_LENGTH, 'Code du salon', `${ROOM_CODE_LENGTH} caractères`);
  const joinBtn = node('button', 'lobby-btn', 'Rejoindre');
  entry.append(backBtn, field('Nom', nameInput), createBtn, field('Code', codeInput, joinBtn));

  // Dans un salon : code, joueurs, sortie
  const room = node('div');
  const codeText = node('span', 'lobby-code-text');
  const codeBtn = node('button', 'lobby-btn', 'Copier');
  codeBtn.title = 'Copier le code';
  const list = node('ul', 'lobby-players');
  room.append(field('Code', codeText, codeBtn), list);

  const foot = node('div', 'lobby-foot');
  const leaveBtn = node('button', 'win-action', 'Quitter le salon');
  foot.append(status, leaveBtn);

  dom.lobbyBody.append(entry, room, foot);

  let isInRoom = false;
  let isCreateFirst = true; // créer est l'action attendue, faute de partie à retrouver

  const lobbyWindow = createFloatingWindow({
    el: dom.lobbyWindow,
    dragHandle: dom.lobbyHead,
    closeBtn: dom.btnLobbyClose,
    anchor: { el: dom.titleHero, align: 'start', gap: 20 },
    size: { w: 300 },
    onClose: () => markOpen(false),
  });

  function markOpen(open) {
    openBtn.setAttribute('aria-expanded', String(open));
    openBtn.classList.toggle('is-active', open);
  }

  function open() {
    lobbyWindow.open();
    markOpen(true);
  }

  function syncJoin() {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    joinBtn.disabled = createBtn.disabled || codeInput.value.length !== ROOM_CODE_LENGTH;
    // Un seul bouton plein à la fois : un code complet désigne « Rejoindre »
    createBtn.classList.toggle('is-strong', isCreateFirst && joinBtn.disabled);
    joinBtn.classList.toggle('is-strong', !joinBtn.disabled);
  }

  function playerRow(player, { hostId, you }) {
    const line = node('li', 'lobby-player');
    const dot = node('span', 'lobby-dot');
    dot.style.background = getPlayerPalette(player.color).hex;
    const label = node('span', 'lobby-player-name', player.name);
    const notes = [];
    if (player.id === you) notes.push('vous');
    if (player.id === hostId) notes.push('hôte');
    if (player.away) notes.push('déconnecté');
    else if (!player.ready) notes.push('carte en cours');
    line.append(dot, label, node('span', 'lobby-player-note', notes.join(' · ')));
    return line;
  }

  /** view : { room, isBusy, message, canComeBack } */
  function render({ room: current, isBusy, message, canComeBack }) {
    const isEntering = current !== null && !isInRoom;
    isInRoom = current !== null;
    entry.classList.toggle('is-hidden', isInRoom);
    room.classList.toggle('is-hidden', !isInRoom);
    leaveBtn.hidden = !isInRoom;
    backBtn.hidden = !canComeBack;
    isCreateFirst = !canComeBack;
    backBtn.disabled = createBtn.disabled = nameInput.disabled = codeInput.disabled = isBusy;
    syncJoin();
    if (isInRoom) {
      codeText.textContent = current.code;
      const filled = `${current.players.length} / ${MAX_PLAYERS}`;
      openBtn.textContent = `Salon ${filled}`; // fenêtre fermée, le salon reste sous les yeux
      list.replaceChildren(...current.players.map((p) => playerRow(p, current)));
    } else {
      openBtn.textContent = 'À plusieurs';
    }
    status.textContent = message || (isInRoom ? `${current.players.length} / ${MAX_PLAYERS} joueurs` : '');
    foot.classList.toggle('is-hidden', !message && !isInRoom);
    if (isEntering) open();
  }

  openBtn.addEventListener('click', (e) => {
    if (lobbyWindow.isOpen()) {
      lobbyWindow.close();
      if (e.detail > 0) openBtn.blur();
      return;
    }
    open();
    if (!isInRoom) (nameInput.value ? codeInput : nameInput).focus();
  });
  nameInput.addEventListener('change', () => on.name(nameInput.value));
  backBtn.addEventListener('click', () => on.comeBack());
  createBtn.addEventListener('click', () => {
    on.name(nameInput.value);
    on.create();
  });
  codeInput.addEventListener('input', syncJoin);
  function join() {
    if (joinBtn.disabled) return;
    on.name(nameInput.value);
    on.join(codeInput.value);
  }
  joinBtn.addEventListener('click', join);
  codeBtn.addEventListener('click', () => on.copy(codeText.textContent));
  leaveBtn.addEventListener('click', () => on.leave());
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });
  // En partie, la fenêtre est effacée avec l'écran titre : Échap y sert au menu
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lobbyWindow.isOpen() && !dom.menuOverlay.classList.contains('is-hidden')) lobbyWindow.close();
  });

  return { render, open };
}

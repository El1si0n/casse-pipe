/**
 * Rôle : Panneau « À plusieurs » ancré au-dessus du titre : nom du joueur, création ou code d'un salon, puis joueurs présents.
 * Exports : createLobbyPanel.
 * Dépendances : src/config/factions.js (couleurs), src/config/network.js.
 */

import { getPlayerPalette } from '../config/factions.js';
import { MAX_PLAYERS, PLAYER_NAME_MAX, ROOM_CODE_LENGTH } from '../config/network.js';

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

/** on : { name(nom), comeBack(), create(), join(code), leave(), copy(code) } ; le panneau n'affiche que ce que render() lui donne. */
export function createLobbyPanel({ panel, openBtn, name, on }) {
  const status = node('p', 'lobby-status');
  status.setAttribute('role', 'status');

  // Hors salon : créer ou rejoindre
  const entry = node('div', 'lobby-entry');
  const nameInput = textInput('lobby-input', PLAYER_NAME_MAX, 'Votre nom', 'Votre nom');
  nameInput.value = name;
  const backBtn = node('button', 'lobby-btn is-strong', 'Revenir dans la partie');
  const createBtn = node('button', 'lobby-btn is-strong', 'Créer un salon');
  const joinRow = node('div', 'lobby-join');
  const codeInput = textInput('lobby-input lobby-code-input', ROOM_CODE_LENGTH, 'Code du salon', 'Code');
  const joinBtn = node('button', 'lobby-btn', 'Rejoindre');
  joinRow.append(codeInput, joinBtn);
  entry.append(backBtn, nameInput, createBtn, joinRow);

  // Dans un salon : code, joueurs, sortie
  const room = node('div', 'lobby-room');
  const head = node('div', 'lobby-room-head');
  const codeBtn = node('button', 'lobby-code');
  codeBtn.title = 'Copier le code';
  const count = node('span', 'lobby-count tabular');
  head.append(codeBtn, count);
  const list = node('ul', 'lobby-players');
  const leaveBtn = node('button', 'lobby-leave', 'Quitter le salon');
  room.append(head, list, leaveBtn);

  panel.append(entry, room, status);

  let isOpen = false;
  let isInRoom = false;

  function setOpen(open) {
    isOpen = open;
    panel.classList.toggle('is-open', open);
    openBtn.setAttribute('aria-expanded', String(open));
    openBtn.classList.toggle('is-active', open);
  }

  function syncJoin() {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    joinBtn.disabled = createBtn.disabled || codeInput.value.length !== ROOM_CODE_LENGTH;
  }

  function playerRow(player, { hostId, you }) {
    const row = node('li', 'lobby-player');
    const dot = node('span', 'lobby-dot');
    dot.style.background = getPlayerPalette(player.color).hex;
    const label = node('span', 'lobby-player-name', player.name);
    const notes = [];
    if (player.id === you) notes.push('vous');
    if (player.id === hostId) notes.push('hôte');
    if (player.away) notes.push('déconnecté');
    else if (!player.ready) notes.push('carte en cours');
    row.append(dot, label, node('span', 'lobby-player-note', notes.join(' · ')));
    return row;
  }

  /** view : { room, isBusy, message, canComeBack } */
  function render({ room: current, isBusy, message, canComeBack }) {
    isInRoom = current !== null;
    entry.classList.toggle('is-hidden', isInRoom);
    room.classList.toggle('is-hidden', !isInRoom);
    openBtn.hidden = isInRoom; // le salon reste sous les yeux tant qu'on y est
    backBtn.hidden = !canComeBack;
    createBtn.classList.toggle('is-strong', !canComeBack);
    backBtn.disabled = createBtn.disabled = nameInput.disabled = codeInput.disabled = isBusy;
    syncJoin();
    if (isInRoom) {
      codeBtn.textContent = current.code;
      count.textContent = `${current.players.length} / ${MAX_PLAYERS}`;
      list.replaceChildren(...current.players.map((p) => playerRow(p, current)));
      setOpen(true);
    }
    status.textContent = message;
    status.classList.toggle('is-hidden', !message);
  }

  openBtn.addEventListener('click', (e) => {
    setOpen(!isOpen);
    if (isOpen) (nameInput.value ? codeInput : nameInput).focus();
    else if (e.detail > 0) openBtn.blur();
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
  codeBtn.addEventListener('click', () => on.copy(codeBtn.textContent));
  leaveBtn.addEventListener('click', () => on.leave());
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target === codeInput) join();
    else if (e.key === 'Escape' && !isInRoom) setOpen(false);
  });

  return { render, open: () => setOpen(true) };
}

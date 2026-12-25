/**
 * Rôle : Fenêtre flottante « À plusieurs » ouverte au-dessus du titre : nom du joueur, création ou code d'un salon, puis joueurs présents et, chez un invité, réglages changés par l'hôte.
 * Exports : createLobbyPanel.
 * Dépendances : src/config/factions.js (couleurs), src/config/network.js, src/state/match-rules.js, src/ui/floating-window.js, src/ui/screen-mode.js.
 */

import { getPlayerPalette } from '../config/factions.js';
import { MAX_PLAYERS, PLAYER_NAME_MAX, ROOM_CODE_LENGTH } from '../config/network.js';
import { listActiveCustomRules } from '../state/match-rules.js';
import { createFloatingWindow } from './floating-window.js';
import { isTouchDevice } from './screen-mode.js';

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

/** on : { name(nom), comeBack(), create(), join(code), play(), leave(), side(joueur) : camp suivant, copy(code) → promesse, vraie si copié } ; la fenêtre n'affiche que ce que render() lui donne. */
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
  const codeRow = node('div', 'lobby-code');
  const codeHead = node('div', 'lobby-code-head');
  const codeText = node('span', 'lobby-code-text');
  const codeBtn = node('button', 'lobby-btn lobby-copy', 'Copier');
  codeBtn.title = 'Copier le code';
  codeHead.append(node('span', 'lobby-code-key', 'Code du salon'), codeText);
  codeRow.append(codeHead, codeBtn);
  const title = node('h3', 'rule-section-title lobby-players-title', 'Joueurs');
  const count = node('span', 'tabular');
  title.append(count);
  const list = node('ul', 'lobby-players');
  // Réglages changés par l'hôte : un invité sait à quoi il va jouer sans fouiller la fenêtre Paramètres
  const rulesTitle = node('h3', 'rule-section-title lobby-players-title', 'Réglages de l’hôte');
  const rulesList = node('ul', 'lobby-rules');
  room.append(codeRow, title, list, rulesTitle, rulesList);

  const foot = node('div', 'lobby-foot');
  // Sur téléphone, la fenêtre couvre le bouton Jouer : elle en porte le double (styles/menu-compact.css)
  const playBtn = node('button', 'lobby-btn is-wide is-strong lobby-play');
  const leaveBtn = node('button', 'lobby-btn is-wide lobby-leave', 'Quitter le salon');
  foot.append(status, playBtn, leaveBtn);

  dom.lobbyBody.append(entry, room, foot);

  let isInRoom = false;
  let copiedTimer = 0;
  let isCreateFirst = true; // créer est l'action attendue, faute de partie à retrouver

  const lobbyWindow = createFloatingWindow({
    el: dom.lobbyWindow,
    dragHandle: dom.lobbyHead,
    closeBtn: dom.btnLobbyClose,
    anchor: { el: dom.titleHero, align: 'start', gap: 20 },
    size: { w: 260, fitsWidth: true }, // champ « Code » à peine plus large que ses 5 caractères et que son texte d'aide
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

  // Camp du joueur : l'hôte le change d'un clic, les autres le lisent
  function campTag(player, side, canMove) {
    const tag = node(canMove ? 'button' : 'span', 'lobby-tag lobby-camp', `Camp ${side + 1}`);
    if (canMove) {
      tag.title = 'Changer de camp';
      tag.addEventListener('click', () => on.side(player.id));
    }
    return tag;
  }

  function playerRow(player, { hostId, you }, side, canMove) {
    const line = node('li', 'lobby-player');
    line.classList.toggle('is-away', Boolean(player.away));
    const dot = node('span', 'lobby-dot');
    dot.style.background = getPlayerPalette(player.color).hex;
    line.append(dot, node('span', 'lobby-player-name', player.name));
    if (player.id === you) line.append(node('span', 'lobby-player-note', 'vous'));
    const end = node('span', 'lobby-player-side');
    if (player.away) end.append(node('span', 'lobby-player-note', 'Déconnecté'));
    else if (!player.ready) end.append(node('span', 'lobby-player-note', 'Carte en cours'));
    if (player.id === hostId) end.append(node('span', 'lobby-tag', 'Hôte'));
    if (side !== undefined) end.append(campTag(player, side, canMove));
    line.append(end);
    return line;
  }

  // Seul dans le salon : la place suivante attend son joueur
  function emptyRow() {
    const line = node('li', 'lobby-player is-empty');
    line.append(node('span', 'lobby-dot'), node('span', 'lobby-player-name', 'En attente d’autres joueurs'));
    return line;
  }

  function renderRules({ hostId, you, setup }) {
    const isShown = you !== hostId && Boolean(setup);
    rulesTitle.hidden = rulesList.hidden = !isShown;
    if (!isShown) return;
    const custom = listActiveCustomRules(setup.rules);
    rulesList.replaceChildren(...custom.map(({ label, value }) => {
      const line = node('li', 'lobby-rule');
      line.append(node('span', 'lobby-rule-label', label), node('span', '', value));
      return line;
    }));
    if (custom.length === 0) rulesList.append(node('li', 'lobby-rule lobby-rule-label', 'Partie classique'));
  }

  function resetCopy() {
    clearTimeout(copiedTimer);
    codeBtn.textContent = 'Copier';
  }

  async function copy() {
    const isCopied = await on.copy(codeText.textContent);
    resetCopy();
    if (!isCopied) return;
    codeBtn.textContent = 'Copié';
    copiedTimer = setTimeout(resetCopy, 2000);
  }

  /** view : { room, isBusy, message, canComeBack, play : { label, isReady }, camps : { sides, canMove } ou null } */
  function render({ room: current, isBusy, message, canComeBack, play, camps }) {
    const isEntering = current !== null && !isInRoom;
    isInRoom = current !== null;
    entry.classList.toggle('is-hidden', isInRoom);
    room.classList.toggle('is-hidden', !isInRoom);
    playBtn.hidden = leaveBtn.hidden = !isInRoom;
    playBtn.textContent = play.label;
    playBtn.disabled = !play.isReady;
    backBtn.hidden = !canComeBack;
    isCreateFirst = !canComeBack;
    backBtn.disabled = createBtn.disabled = nameInput.disabled = codeInput.disabled = isBusy;
    syncJoin();
    if (isInRoom) {
      codeText.textContent = current.code;
      const filled = `${current.players.length} / ${MAX_PLAYERS}`;
      openBtn.textContent = `Salon ${filled}`; // fenêtre fermée, le salon reste sous les yeux
      count.textContent = filled;
      list.replaceChildren(...current.players.map((p, i) => playerRow(p, current, camps?.sides[i], camps?.canMove)));
      if (current.players.length === 1) list.append(emptyRow());
      renderRules(current);
    } else {
      openBtn.textContent = 'À plusieurs';
    }
    status.textContent = message;
    status.classList.toggle('is-hidden', !message);
    foot.classList.toggle('is-hidden', !message && !isInRoom);
    if (isEntering) open();
    lobbyWindow.refit(); // un nom plus long ou plus court change la largeur
  }

  openBtn.addEventListener('click', (e) => {
    if (lobbyWindow.isOpen()) {
      lobbyWindow.close();
      if (e.detail > 0) openBtn.blur();
      return;
    }
    open();
    // Au doigt, le clavier de l'écran couvrirait la fenêtre avant qu'on l'ait lue
    if (!isInRoom && !isTouchDevice()) (nameInput.value ? codeInput : nameInput).focus();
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
  codeBtn.addEventListener('click', copy);
  playBtn.addEventListener('click', () => on.play());
  leaveBtn.addEventListener('click', () => on.leave());
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });
  // En partie, la fenêtre est effacée avec l'écran titre : Échap y sert au menu
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lobbyWindow.isOpen() && !dom.menuOverlay.classList.contains('is-hidden')) lobbyWindow.close();
  });

  /** Nom changé ailleurs (fenêtre Paramètres), ou nettoyé après la saisie. */
  function setName(value) {
    nameInput.value = value;
  }

  return { render, open, setName };
}

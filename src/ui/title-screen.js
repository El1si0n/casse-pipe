/**
 * Rôle : Contrôleurs de l'écran titre (titre, version et notes de version, géographie, taille, difficulté IA, couleur et nom du joueur, graine, paramètres de partie et bouton Jouer).
 * Exports : initTitleScreen.
 * Dépendances : src/config/constants.js, factions, map-presets, src/core/format.js, src/core/noise.js, src/net/room-setup.js (nom), src/state/app-store.js (réglages mémorisés), src/state/match-rules.js, src/ui/color-picker.js, src/ui/sliding-pill.js, src/ui/patch-notes.js, src/ui/match-settings.js, src/ui/wordmark.js.
 */

import { DIFF_ORDER, GAME_VERSION, SIZE_ORDER } from '../config/constants.js';
import {
  computeFactionCounts,
  DIFF_LABELS,
  DIFFICULTY_PRESETS,
  getPlayerPalette,
} from '../config/factions.js';
import { MAP_PRESETS } from '../config/map-presets.js';
import { createColorPicker } from './color-picker.js';
import { attachSlidingPill } from './sliding-pill.js';
import { GAP } from '../core/format.js';
import { randomSeedString } from '../core/noise.js';
import { typedPlayerName } from '../net/room-setup.js';
import { saveMenuSettings, savePlayerName } from '../state/app-store.js';
import { hidesStartMap, shapesSameMap } from '../state/match-rules.js';
import { initMatchSettings } from './match-settings.js';
import { initPatchNotes } from './patch-notes.js';
import { createWordmark } from './wordmark.js';

export function initTitleScreen({
  dom,
  app,
  engine,
  openMatch,
  requestMapBuild,
  playPendingMap,
  multiplayer,
}) {
  let lastSeedWidthCh = 0;
  const wordmark = createWordmark(dom.brandTitle, { slot: 'menu' });
  wordmark.change();

  // Après chaque réglage : mémorisé pour la prochaine visite, partagé si l'on tient un salon
  function persist() {
    if (!app.isConfigBorrowed) saveMenuSettings(app.config);
    multiplayer.shareSetup();
  }

  function syncSeedInputWidth() {
    const len = Math.max(3, Math.min(18, dom.seedInput.value.length || 3));
    if (len === lastSeedWidthCh) return;
    lastSeedWidthCh = len;
    dom.seedInput.style.width = `${len}ch`;
  }

  function updateDifficultyHint() {
    const counts = computeFactionCounts(app.config.size, app.config.rules);
    const preset = MAP_PRESETS[app.config.size] || MAP_PRESETS.standard;
    const diff = DIFFICULTY_PRESETS[app.config.difficulty] || DIFFICULTY_PRESETS.normal;
    dom.sizeValueEl.textContent = preset.label;
    dom.btnCycleSize.title = `${preset.width} × ${preset.height}${GAP}${counts.nations} nations, ${counts.bots} tribus (cliquer pour changer)`;
    dom.diffValueEl.textContent = DIFF_LABELS[app.config.difficulty] || 'Équilibrée';
    dom.btnCycleDiff.title = `${diff.hint} (cliquer pour changer)`;
  }

  function triggerRerollSpin(btn) {
    if (!btn) return;
    const svg = btn.querySelector('svg');
    if (!svg) return;
    const nextTurns = (Number(btn.dataset.spinTurns) || 0) + 1;
    btn.dataset.spinTurns = String(nextTurns);
    btn.classList.add('is-spinning');
    svg.style.rotate = `${nextTurns * 360}deg`;
  }

  // La carte du menu se montre entière ou en contour selon les réglages du moment
  function syncMapVeil() {
    if (engine.state === 'MENU') engine.rules = app.config.rules;
  }

  function rerollMenuMap(btn = null) {
    triggerRerollSpin(btn);
    const next = randomSeedString();
    dom.seedInput.value = next;
    syncSeedInputWidth();
    app.config.seed = next;
    multiplayer.shareSetup();
    requestMapBuild('MENU', true);
  }

  const colorPicker = createColorPicker(dom.playerColorPicker, (colorId) => {
    app.config.playerColor = colorId;
    persist();
    engine.setPlayerColor(colorId);
    multiplayer.onProfileChanged();
    syncPlayerColorUI();
  });

  // Une couleur inconnue (ancienne visite) est ramenée à une couleur existante
  function syncPlayerColorUI() {
    app.config.playerColor = getPlayerPalette(app.config.playerColor).id;
    colorPicker.sync(app.config.playerColor);
  }

  // Un seul nom pour le solo et le salon, saisi dans l'une ou l'autre fenêtre
  function renamePlayer(raw) {
    app.playerName = typedPlayerName(raw);
    savePlayerName(app.playerName);
    engine.setPlayerName(app.playerName);
    multiplayer.onProfileChanged();
    matchSettings.sync();
  }

  if (dom.appVersion) {
    dom.appVersion.textContent = `v${GAME_VERSION}`;
    initPatchNotes(dom.appVersion);
  }
  dom.seedInput.value = app.config.seed;
  syncSeedInputWidth();
  updateDifficultyHint();
  syncPlayerColorUI();
  const matchSettings = initMatchSettings({
    dom,
    app,
    onRename: renamePlayer,
    onChange: (previous) => {
      syncMapVeil();
      // La carte à l'écran vient d'être vue en entier : la cacher n'aurait plus de sens, il en faut une autre
      const isNowHidden = hidesStartMap(app.config.rules) && !hidesStartMap(previous);
      if (isNowHidden) rerollMenuMap();
      persist();
      updateDifficultyHint();
      if (!isNowHidden && !shapesSameMap(previous, app.config.rules)) requestMapBuild('MENU', true);
    },
  });

  let syncTabs = null;
  dom.atlasTabGroups.forEach((group) => {
    const markActive = () => group.querySelectorAll('.atlas-tab').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.value === app.config.archetype);
    });
    markActive();
    const pill = attachSlidingPill(group, { itemSelector: '.atlas-tab', pillClass: 'atlas-tab-pill' });
    syncTabs = () => {
      markActive();
      pill.sync();
    };

    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.atlas-tab');
      if (!btn || btn.classList.contains('is-active')) return;
      group.querySelectorAll('.atlas-tab').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      pill.sync();
      app.config.archetype = btn.dataset.value;
      persist();
      requestMapBuild('MENU', true);
    });
  });

  dom.btnCycleSize.addEventListener('click', () => {
    const idx = SIZE_ORDER.indexOf(app.config.size);
    app.config.size = SIZE_ORDER[(idx + 1) % SIZE_ORDER.length];
    persist();
    updateDifficultyHint();
    matchSettings.sync();
    requestMapBuild('MENU', true);
  });

  dom.btnCycleDiff.addEventListener('click', () => {
    const idx = DIFF_ORDER.indexOf(app.config.difficulty);
    app.config.difficulty = DIFF_ORDER[(idx + 1) % DIFF_ORDER.length];
    persist();
    updateDifficultyHint();
    engine.setDifficulty(app.config.difficulty);
  });

  dom.seedInput.addEventListener('input', () => {
    syncSeedInputWidth();
  });

  dom.seedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const nextSeed = dom.seedInput.value.trim() || 'FRONT';
      dom.seedInput.value = nextSeed;
      syncSeedInputWidth();
      dom.seedInput.blur();
      if (nextSeed !== app.config.seed) {
        app.config.seed = nextSeed;
        multiplayer.shareSetup();
        requestMapBuild('MENU', true);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dom.seedInput.value = app.config.seed;
      syncSeedInputWidth();
      dom.seedInput.blur();
    }
  });

  [dom.btnRerollSeed, dom.btnHeroReroll].forEach((btn) => {
    if (!btn) return;
    const svg = btn.querySelector('svg');
    if (svg) {
      svg.addEventListener('transitionend', (e) => {
        if (e.propertyName === 'rotate') btn.classList.remove('is-spinning');
      });
    }
    btn.addEventListener('click', () => rerollMenuMap(btn));
  });

  dom.btnPlay.addEventListener('click', () => {
    matchSettings.close(); // d'abord : un nom en cours de saisie vaut pour cette partie
    if (multiplayer.handlePlay() || playPendingMap() || !engine.map) return;
    openMatch();
  });

  /** Menu remis d'accord avec app.config, changé par quelqu'un d'autre (hôte d'un salon). */
  function syncFromConfig() {
    syncMapVeil();
    dom.seedInput.value = app.config.seed;
    syncSeedInputWidth();
    updateDifficultyHint();
    syncPlayerColorUI();
    syncTabs();
    matchSettings.sync();
  }

  return {
    syncFromConfig,
    closeSettings: matchSettings.close,
    renamePlayer,
    rerollMenuMap,
    syncSeedInputWidth,
    updateDifficultyHint,
    changeWordmark: wordmark.change,
  };
}

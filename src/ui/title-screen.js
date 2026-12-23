/**
 * Rôle : Contrôleurs de l'écran titre (version et notes de version, géographie, taille, difficulté IA, couleur joueur, graine, paramètres de partie et bouton Jouer).
 * Exports : initTitleScreen.
 * Dépendances : src/config/constants.js, factions, map-presets, src/core/noise.js, src/state/app-store.js (réglages mémorisés), src/state/match-rules.js, src/ui/sliding-pill.js, src/ui/patch-notes.js, src/ui/match-settings.js.
 */

import { DIFF_ORDER, GAME_VERSION, SIZE_ORDER } from '../config/constants.js';
import {
  computeFactionCounts,
  DIFF_LABELS,
  DIFFICULTY_PRESETS,
  getPlayerPalette,
  PLAYER_COLOR_PRESETS,
} from '../config/factions.js';
import { MAP_PRESETS } from '../config/map-presets.js';
import { attachSlidingPill } from './sliding-pill.js';
import { randomSeedString } from '../core/noise.js';
import { saveMenuSettings } from '../state/app-store.js';
import { shapesSameMap } from '../state/match-rules.js';
import { initMatchSettings } from './match-settings.js';
import { initPatchNotes } from './patch-notes.js';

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
    dom.btnCycleSize.title = `${preset.width} × ${preset.height} · ${counts.nations} nations, ${counts.bots} tribus (cliquer pour changer)`;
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

  function rerollMenuMap(btn = null) {
    triggerRerollSpin(btn);
    const next = randomSeedString();
    dom.seedInput.value = next;
    syncSeedInputWidth();
    app.config.seed = next;
    multiplayer.shareSetup();
    requestMapBuild('MENU', true);
  }

  function syncPlayerColorUI() {
    if (!dom.playerColorPicker) return;
    const activePreset = getPlayerPalette(app.config.playerColor);
    const activeId = activePreset.id;
    app.config.playerColor = activeId;
    const dot = dom.playerColorPicker.querySelector('.color-picker-dot');
    const current = dom.playerColorPicker.querySelector('.color-picker-current');
    if (dot) dot.style.backgroundColor = activePreset.hex;
    if (current) current.title = `Couleur : ${activePreset.label}`;
    dom.playerColorPicker.querySelectorAll('.color-swatch').forEach((btn) => {
      const isActive = btn.dataset.color === activeId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });
  }

  function populatePlayerColorPicker() {
    if (!dom.playerColorPicker) return;
    dom.playerColorPicker.innerHTML = '';
    dom.playerColorPicker.style.setProperty('--swatch-count', String(PLAYER_COLOR_PRESETS.length));

    const shell = document.createElement('div');
    shell.className = 'color-picker-shell glass-surface';

    const current = document.createElement('span');
    current.className = 'color-picker-current';
    current.setAttribute('aria-hidden', 'true');
    const dot = document.createElement('span');
    dot.className = 'color-picker-dot';
    current.appendChild(dot);

    const drawer = document.createElement('div');
    drawer.className = 'color-picker-drawer';
    const track = document.createElement('div');
    track.className = 'color-picker-track';

    for (let i = 0; i < PLAYER_COLOR_PRESETS.length; i++) {
      const preset = PLAYER_COLOR_PRESETS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch';
      btn.dataset.color = preset.id;
      btn.style.backgroundColor = preset.hex;
      btn.style.setProperty('--swatch-idx', String(i));
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `Couleur ${preset.label}`);
      btn.title = preset.label;
      btn.addEventListener('click', (e) => {
        app.config.playerColor = preset.id;
        persist();
        engine.setPlayerColor(preset.id);
        multiplayer.onColorPicked();
        syncPlayerColorUI();
        if (e.detail > 0) btn.blur();
      });
      track.appendChild(btn);
    }

    drawer.appendChild(track);
    shell.appendChild(current);
    shell.appendChild(drawer);
    dom.playerColorPicker.appendChild(shell);
    syncPlayerColorUI();
  }

  if (dom.appVersion) {
    dom.appVersion.textContent = `v${GAME_VERSION}`;
    initPatchNotes(dom.appVersion);
  }
  dom.seedInput.value = app.config.seed;
  syncSeedInputWidth();
  updateDifficultyHint();
  populatePlayerColorPicker();
  const matchSettings = initMatchSettings({
    dom,
    app,
    onChange: (previous) => {
      persist();
      updateDifficultyHint();
      if (!shapesSameMap(previous, app.config.rules)) requestMapBuild('MENU', true);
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
    if (multiplayer.handlePlay()) {
      matchSettings.close();
      return;
    }
    if (playPendingMap()) {
      matchSettings.close();
      return;
    }
    if (!engine.map) return;
    matchSettings.close();
    openMatch();
  });

  /** Menu remis d'accord avec app.config, changé par quelqu'un d'autre (hôte d'un salon). */
  function syncFromConfig() {
    dom.seedInput.value = app.config.seed;
    syncSeedInputWidth();
    updateDifficultyHint();
    syncPlayerColorUI();
    syncTabs();
    matchSettings.sync();
  }

  return { syncFromConfig, closeSettings: matchSettings.close, syncSeedInputWidth, updateDifficultyHint };
}

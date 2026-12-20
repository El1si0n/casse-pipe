/**
 * Rôle : Contrôleurs de l'écran titre (géographie, taille, difficulté IA, couleur joueur, graine et bouton Jouer).
 * Exports : initTitleScreen.
 * Dépendances : src/config/constants.js, factions, map-presets, src/core/noise.js.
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
import { randomSeedString } from '../core/noise.js';

export function initTitleScreen({
  dom,
  app,
  engine,
  renderer,
  camera,
  requestMapBuild,
  syncUIState,
  updateHudMetrics,
}) {
  let lastSeedWidthCh = 0;

  function syncSeedInputWidth() {
    const len = Math.max(3, Math.min(18, dom.seedInput.value.length || 3));
    if (len === lastSeedWidthCh) return;
    lastSeedWidthCh = len;
    dom.seedInput.style.width = `${len}ch`;
  }

  function updateDifficultyHint() {
    const counts = computeFactionCounts(app.config.size, app.config.difficulty);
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
        try {
          window.localStorage.setItem('casse-pipe:playerColor', preset.id);
        } catch {}
        engine.setPlayerColor(preset.id);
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
  }
  dom.seedInput.value = app.config.seed;
  syncSeedInputWidth();
  updateDifficultyHint();
  populatePlayerColorPicker();

  function syncAtlasTabPill(group, instant = false) {
    const pill = group.querySelector('.atlas-tab-pill');
    const active = group.querySelector('.atlas-tab.is-active');
    if (!pill || !active) return;
    const totalW = group.offsetWidth;
    const left = active.offsetLeft;
    const right = Math.max(0, totalW - (left + active.offsetWidth));
    if (instant) pill.classList.add('is-instant');
    pill.style.clipPath = `inset(0 ${right}px 0 ${left}px round 999px)`;
    pill.style.opacity = '1';
    if (instant) {
      void pill.offsetWidth;
      pill.classList.remove('is-instant');
    }
  }

  dom.atlasTabGroups.forEach((group) => {
    const pill = document.createElement('span');
    pill.className = 'atlas-tab-pill';
    pill.setAttribute('aria-hidden', 'true');
    group.prepend(pill);
    group.classList.add('has-pill');
    syncAtlasTabPill(group, true);

    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.atlas-tab');
      if (!btn || btn.classList.contains('is-active')) return;
      group.querySelectorAll('.atlas-tab').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      syncAtlasTabPill(group, false);
      app.config.archetype = btn.dataset.value;
      requestMapBuild('MENU', true);
    });
  });

  window.addEventListener('resize', () => {
    dom.atlasTabGroups.forEach((group) => syncAtlasTabPill(group, true));
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      dom.atlasTabGroups.forEach((group) => syncAtlasTabPill(group, true));
    });
  }

  dom.btnCycleSize.addEventListener('click', () => {
    const idx = SIZE_ORDER.indexOf(app.config.size);
    app.config.size = SIZE_ORDER[(idx + 1) % SIZE_ORDER.length];
    updateDifficultyHint();
    requestMapBuild('MENU', true);
  });

  dom.btnCycleDiff.addEventListener('click', () => {
    const idx = DIFF_ORDER.indexOf(app.config.difficulty);
    app.config.difficulty = DIFF_ORDER[(idx + 1) % DIFF_ORDER.length];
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
    if (!engine.map) return;
    engine.sizeKey = app.config.size;
    engine.setDifficulty(app.config.difficulty);
    engine.setPlayerColor(app.config.playerColor);
    engine.setState('SPAWN');
    renderer.updateTerritoryOverlay(engine);
    renderer.triggerSpawnReveal(engine);
    camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, false, false, 1.45);
    syncUIState();
    updateHudMetrics();
  });

  return { syncSeedInputWidth, updateDifficultyHint };
}

/**
 * Rôle : Synchronisation du HUD en partie, case survolée confiée à l'inspecteur et contrôles de dock.
 * Exports : createHudController.
 * Dépendances : src/config/constants.js, src/config/seasons.js, src/core/format.js, src/game/seasons.js, src/ui/inspector.js, src/ui/screen-mode.js, src/ui/wordmark.js.
 */

import { ATTACK_RATIO_MAX, ATTACK_RATIO_MIN, ATTACK_RATIO_STEP, SPEED_STEPS } from '../config/constants.js';
import { SEASONS } from '../config/seasons.js';
import { formatClock, formatTroops, GAP } from '../core/format.js';
import { computeSeasonState } from '../game/seasons.js';
import { createInspector } from './inspector.js';
import { isCompactScreen } from './screen-mode.js';
import { createWordmark } from './wordmark.js';

const SEASON_HINTS = {
  spring: 'Printemps : dégel, les terres froides redeviennent praticables',
  summer: 'Été : saison des pluies sous les tropiques, offensives embourbées',
  autumn: 'Automne : les premiers frimas ralentissent le nord',
  winter: 'Hiver : offensives ralenties et troupes usées dans le froid, saison sèche sous les tropiques',
};

export function createHudController({
  dom,
  app,
  engine,
  renderer,
  camera,
  popovers,
  contextMenu,
  diplomacyUI,
  matchLog,
}) {
  const inspector = createInspector({ dom, app, engine });
  // Capitales centrées dans la barre, à hauteur des autres textes
  const brand = createWordmark(dom.brandName, { slot: 'hud', baseline: 0.37 });
  let lastViewMode = '';
  // Largeur fixe du repère de saison : calée sur le nom le plus long
  const widestSeason = SEASONS.reduce((a, s) => (s.name.length > a.length ? s.name : a), '');
  dom.seasonReadout.dataset.widest = widestSeason;

  function updateCanvasCursor() {
    dom.canvas.classList.remove('is-dragging', 'is-spawn-valid', 'is-spawn-invalid');
    if (app.pointer.down && app.pointer.moved) {
      dom.canvas.classList.add('is-dragging');
      return;
    }
    if (engine.state === 'SPAWN' && app.hoverTile && engine.map && !engine.player.alive) {
      const valid = engine.isValidSpawnTile(app.hoverTile.x, app.hoverTile.y);
      dom.canvas.classList.add(valid ? 'is-spawn-valid' : 'is-spawn-invalid');
    }
  }

  // À plusieurs, l'invite donne le temps restant, puis l'attente des autres une fois sa capitale posée
  function syncSpawnPrompt() {
    const p = engine.inspectPlacement();
    const isCompact = isCompactScreen();
    let text = isCompact ? 'Choisissez votre départ' : 'Choisissez un emplacement de départ';
    if (p) {
      if (p.founded) text = `${isCompact ? 'En attente' : 'En attente des autres joueurs'}${GAP}${p.ready} / ${p.total}`;
      text += `${GAP}${Math.ceil(p.remaining)} s`;
    }
    const label = dom.spawnPrompt.firstElementChild;
    if (label.textContent !== text) label.textContent = text;
  }

  // À plusieurs : coupure, reprise en cours ou calcul différent des autres joueurs
  function syncLinkStatus() {
    const { shared } = engine;
    let text = '';
    if (shared?.trouble === 'cut') text = 'Connexion perdue, nouvel essai…';
    else if (shared?.isReplaying) text = `Reprise de la partie${GAP}${Math.floor(shared.replayProgress * 100)} %`;
    else if (shared?.trouble === 'astray') text = 'Votre partie s’écarte de celle des autres joueurs';
    dom.linkStatus.hidden = text === '';
    if (dom.linkStatus.textContent !== text) dom.linkStatus.textContent = text;
  }

  function syncUIState() {
    const inMenu = engine.state === 'MENU';
    dom.menuOverlay.classList.toggle('is-hidden', !inMenu);
    // L'écran de fin efface le HUD comme le menu : il revient avec l'animation du lancement
    const isHudHidden = inMenu || app.outcomeOpen;
    if (!isHudHidden && dom.gameHud.classList.contains('is-hidden')) brand.change();
    dom.gameHud.classList.toggle('is-hidden', isHudHidden);
    // Nuages clairs du brouillard : les textes sans fond prennent un appui sombre
    document.body.classList.toggle('is-clouded', !inMenu && Boolean(engine.fog));

    const inSpawn = engine.state === 'SPAWN';
    const inPlay = engine.state === 'PLAYING';

    dom.spawnPrompt.classList.toggle('is-hidden', !inSpawn);
    if (inSpawn) syncSpawnPrompt();
    if (!inSpawn || !app.hoverTile || engine.player.alive) dom.btnFound.hidden = true;
    dom.matchControls.classList.toggle('is-hidden', !inPlay);
    dom.hudDock.classList.toggle('is-hidden', !inPlay || app.outcomeOpen);
    if (matchLog) {
      matchLog.setVisible(inPlay && !app.outcomeOpen);
      matchLog.setExpanded(inPlay && engine.paused);
    }

    if (inMenu) {
      popovers.closeSidePopovers();
      contextMenu.closeMapContextMenu();
      if (diplomacyUI) diplomacyUI.clear();
      dom.outcomeOverlay.classList.add('is-hidden');
    } else if (inSpawn) {
      contextMenu.closeMapContextMenu();
      if (diplomacyUI) diplomacyUI.clear();
    }

    dom.iconPause.classList.toggle('is-hidden', engine.paused);
    dom.iconPlay.classList.toggle('is-hidden', !engine.paused);
    dom.btnPause.title = engine.paused ? 'Reprendre (Espace)' : 'Pause (Espace)';
    dom.btnPause.setAttribute('aria-label', engine.paused ? 'Reprendre' : 'Mettre en pause');
    dom.btnPause.classList.toggle('is-active', engine.paused);
    dom.btnSpeed.textContent = `${engine.speed}×`;
    dom.btnSpeed.classList.toggle('is-active', engine.speed !== 1);
    dom.btnSpeed.title = 'Vitesse : 0.5× / 1× / 2× (touches 1, 2, 3)';
    // Partie finie mais encore observée : le menu ramène à l'écran de fin
    dom.btnMenuOutcome.hidden = engine.matchOutcome === null;
    dom.btnMenuSurrender.hidden = !engine.isMatchInProgress();
    // À plusieurs, la pause et la vitesse valent pour tous : l'hôte du salon les règle
    dom.btnMenuNewmap.hidden = engine.isMultiplayer;
    dom.btnMenuLobby.hidden = !engine.isMultiplayer || !engine.canSetPace;
    dom.btnPause.disabled = dom.btnSpeed.disabled = !engine.canSetPace;
    if (!engine.canSetPace) dom.btnPause.title = dom.btnSpeed.title = 'Réglé par l’hôte du salon';

    dom.viewToggleBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === engine.viewMode);
    });
    const climateView = engine.viewMode === 'climate';
    dom.lensSwitch.classList.toggle('is-hidden', !climateView);
    dom.lensBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.lens === engine.climateLens);
    });
    // Les pastilles de la légende suivent la vue et la lecture (couleurs, échelles de l'Atlas)
    const legendKey = `${engine.viewMode}|${engine.climateLens}`;
    if (legendKey !== lastViewMode) {
      lastViewMode = legendKey;
      popovers.populateLegend();
    }

    updateCanvasCursor();
  }

  function updateTerrainInspector(clientX, clientY) {
    if (engine.state === 'MENU' || app.outcomeOpen || !engine.map || clientX == null || clientY == null) {
      app.hoverTile = null;
      dom.terrainInspector.classList.remove('is-visible');
      updateCanvasCursor();
      return;
    }

    const world = camera.screenToWorld(clientX, clientY, app.viewport.width, app.viewport.height);
    if (world.x < 0 || world.x >= engine.map.width || world.y < 0 || world.y >= engine.map.height) {
      app.hoverTile = null;
      dom.terrainInspector.classList.remove('is-visible');
      updateCanvasCursor();
      return;
    }

    app.hoverTile = world;
    inspector.render(world);
    updateCanvasCursor();
  }

  function updateHudMetrics() {
    if (!engine.map) return;
    syncLinkStatus();
    popovers.updateRankingUI();
    if (diplomacyUI) diplomacyUI.sync();
    if (engine.state === 'SPAWN') syncSpawnPrompt();
    if (engine.state !== 'PLAYING' || !engine.player) return;

    const p = engine.player;
    const limit = engine.rules.timeLimit;
    const clock = formatClock(engine.elapsedSeconds);
    dom.timerReadout.textContent = limit === 'none' ? clock : `${clock} / ${formatClock(limit * 60)}`;
    const season = engine.season || computeSeasonState(0);
    if (dom.seasonReadout.textContent !== season.name) {
      dom.seasonReadout.textContent = season.name;
      dom.seasonReadout.title = engine.rules.severity === 'none' ? 'Saison en cours' : SEASON_HINTS[season.key];
    }
    const peaceLeft = engine.openingPeaceLeft;
    dom.peaceReadout.hidden = peaceLeft <= 0;
    if (peaceLeft > 0) dom.peaceReadout.textContent = `Paix ${formatClock(Math.ceil(peaceLeft))}`;
    dom.seasonReadout.style.setProperty('--season-progress', season.progress.toFixed(3));
    dom.dockTroops.textContent = formatTroops(p.troops);
    dom.dockCap.textContent = `/ ${formatTroops(p.maxTroops)}`;

    const pct = engine.map.totalPassableLand > 0 ? (p.tileCount / engine.map.totalPassableLand) * 100 : 0;
    dom.dockTerritory.textContent = `${pct.toFixed(1)}%`;

    const ratioPct = Math.round(engine.attackRatio * 100);
    const sendPreview = Math.floor(p.troops * engine.attackRatio);
    dom.dockRatioText.textContent = `${ratioPct}%${GAP}${formatTroops(sendPreview)}`;

    const capRatio = p.maxTroops > 0 ? p.troops / p.maxTroops : 0;
    const inSweetSpot = capRatio >= 0.3 && capRatio <= 0.65 && p.troops < p.maxTroops;
    const activeCount = Math.max(1, Math.min(5, Math.round(p.growthEfficiency * 5)));

    dom.growthSegments.forEach((seg, idx) => {
      seg.classList.remove('is-blue', 'is-amber');
      if (idx < activeCount && p.troops < p.maxTroops && p.alive) {
        seg.classList.add(inSweetSpot ? 'is-amber' : 'is-blue');
      }
    });

    if (app.hoverTile) inspector.render(app.hoverTile);
  }

  // Curseur offensif, réglé à la souris ou au clavier
  function setAttackRatio(ratio) {
    const pct = Math.round(Math.max(ATTACK_RATIO_MIN, Math.min(ATTACK_RATIO_MAX, ratio)) * 100);
    dom.attackSlider.value = String(pct);
    engine.attackRatio = pct / 100;
    updateHudMetrics();
  }

  function centerCameraOnPlayer() {
    if (engine.player && engine.player.alive && engine.player.tileCount > 0) {
      camera.flyTo(engine.player.labelX, engine.player.labelY, Math.max(camera.zoom, 2.6), 0.52);
    } else if (engine.map) {
      camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, false, false, 0.65);
    }
  }

  dom.btnPause.addEventListener('click', () => {
    engine.requestPace({ paused: !engine.paused });
    syncUIState();
  });

  dom.btnSpeed.addEventListener('click', () => {
    const idx = SPEED_STEPS.indexOf(engine.speed);
    engine.requestPace({ speed: SPEED_STEPS[(idx + 1) % SPEED_STEPS.length] });
    syncUIState();
  });

  dom.viewToggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.setViewMode(btn.dataset.view);
      renderer.updateTerritoryOverlay(engine);
      syncUIState();
    });
  });

  dom.lensBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.setClimateLens(btn.dataset.lens);
      renderer.updateTerritoryOverlay(engine);
      syncUIState();
    });
  });

  dom.attackSlider.min = String(ATTACK_RATIO_MIN * 100);
  dom.attackSlider.max = String(ATTACK_RATIO_MAX * 100);
  dom.attackSlider.step = String(ATTACK_RATIO_STEP * 100);
  dom.attackSlider.addEventListener('input', () => setAttackRatio(Number(dom.attackSlider.value) / 100));

  dom.btnCenter.addEventListener('click', centerCameraOnPlayer);

  return {
    syncUIState,
    updateCanvasCursor,
    updateTerrainInspector,
    updateHudMetrics,
    setAttackRatio,
    centerCameraOnPlayer,
  };
}

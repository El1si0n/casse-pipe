/**
 * Rôle : Point d'entrée principal assemblant moteur, carte, rendu, UI et boucle 60 fps.
 * Exports : aucun (script bootstrap ES Module).
 * Dépendances : core/noise, state/app-store, state/match-rules, map/map-service, net/room-setup, game/engine, render/*, ui/* (dont jeu à plusieurs, notifications, écran de fin et hold-to-confirm).
 */

import { formatClock } from './core/format.js';
import { randomSeedString } from './core/noise.js';
import { GameEngine } from './game/engine.js';
import { MapService } from './map/map-service.js';
import { mapKey } from './net/room-setup.js';
import { Camera } from './render/camera.js';
import { MapRenderer } from './render/map-renderer.js';
import { baseLayerKey } from './render/terrain-layers.js';
import { createAppStore } from './state/app-store.js';
import { hidesStartMap } from './state/match-rules.js';
import { createContextMenuController } from './ui/context-menu.js';
import { createCursorHint } from './ui/cursor-hint.js';
import { createDiplomacyUIController } from './ui/diplomacy-ui.js';
import { createDispatchStack } from './ui/dispatches.js';
import { queryDom } from './ui/dom.js';
import { createEntityLinker } from './ui/entity-links.js';
import { createHoldToConfirm } from './ui/hold-to-confirm.js';
import { createHudController } from './ui/hud.js';
import { bindInputs, updateKeyboardPan } from './ui/input.js';
import { createMatchLog } from './ui/match-log.js';
import { createMatchStart } from './ui/match-start.js';
import { createMultiplayer } from './ui/multiplayer.js';
import { createOutcomeScreen } from './ui/outcome-screen.js';
import { createPopoversController } from './ui/popovers.js';
import { isCompactScreen } from './ui/screen-mode.js';
import { initTitleScreen } from './ui/title-screen.js';
import { createToast } from './ui/toast.js';
import { createWakeLock } from './ui/wake-lock.js';

const dom = queryDom();
const app = createAppStore(randomSeedString());
const renderer = new MapRenderer();
const camera = new Camera();
const engine = new GameEngine();
// Un Worker qui échoue lit sans doute d'anciens fichiers : src/rescue.js les recharge et relance la page
const mapService = new MapService({ onWorkerLost: () => Boolean(window.rescueStaleFiles?.()) });
const matchStart = createMatchStart({ app, engine, renderer, camera });
const matchLog = createMatchLog(dom.matchLog);
const wakeLock = createWakeLock();
const linker = createEntityLinker({ app, camera, engine });
const dispatches = createDispatchStack(dom.dispatchStack, linker);
const showToast = createToast({
  dispatches,
  cursorHint: createCursorHint(dom.cursorHint),
  onLog: (msg, opts) => {
    if (engine.state !== 'PLAYING') return;
    matchLog.append(msg, {
      time: formatClock(engine.elapsedSeconds),
      scope: opts && opts.scope === 'world' ? 'world' : 'player',
    });
  },
});

engine.setToastHandler(showToast);
engine.setPlayerColor(app.config.playerColor);
engine.setPlayerName(app.playerName);

function resizeCanvas() {
  app.viewport.width = window.innerWidth;
  app.viewport.height = window.innerHeight;
  app.viewport.dpr = Math.min(2, window.devicePixelRatio || 1);
  dom.canvas.width = Math.floor(app.viewport.width * app.viewport.dpr);
  dom.canvas.height = Math.floor(app.viewport.height * app.viewport.dpr);
  camera.setViewport(app.viewport.width, app.viewport.height);
}

let hud;
let titleScreen;
// Génération en cours : son état d'arrivée reste modifiable tant que la carte n'est pas affichée
let pendingBuild = null;

function requestMapBuild(nextState = null, fitCamera = true, syncImmediate = false) {
  const isPolitical = engine.viewMode === 'political';
  const wasMenu = Boolean(engine.map) && engine.state === 'MENU';
  const build = { nextState, key: mapKey(app.config) };
  pendingBuild = build;
  renderer.beginMapLoading(app.config.size);
  mapService.requestMap(
    app.config,
    (mapData) => renderer.whenFogCovers(() => {
      if (pendingBuild === build) pendingBuild = null;
      engine.rules = app.config.rules;
      engine.loadMap(mapData, build.nextState, app.config.size, app.config.difficulty, app.config.playerColor);
      camera.setMapBounds(mapData);
      renderer.setMap(mapData, baseLayerKey(engine.viewMode, engine.climateLens));
      const stayedInMenu = wasMenu && engine.state === 'MENU';
      if (!stayedInMenu) {
        if (engine.state !== 'MENU') {
          renderer.updateTerritoryOverlay(engine);
        }
        outcomeScreen.hide();
        matchLog.clear();
        showToast.hide();
        app.hoverTile = null;
        dom.terrainInspector.classList.remove('is-visible');
      }

      if (fitCamera) {
        if (engine.state === 'SPAWN') {
          matchStart.openSpawn({ freshMap: true });
        } else {
          camera.fitMap(
            mapData.width,
            mapData.height,
            app.viewport.width,
            app.viewport.height,
            true,
            engine.state === 'MENU'
          );
        }
      }
      if (!stayedInMenu) {
        hud.syncUIState();
        hud.updateHudMetrics();
      }
      multiplayer.onMapLoaded(build.key);
    }),
    syncImmediate,
    isPolitical
  );
}

// « Jouer » pendant une génération : la partie s'ouvrira sur la carte attendue, pas sur l'ancienne
function playPendingMap() {
  if (!pendingBuild) return false;
  pendingBuild.nextState = 'SPAWN';
  return true;
}

function openMatch() {
  engine.sizeKey = app.config.size;
  engine.rules = app.config.rules;
  engine.setDifficulty(app.config.difficulty);
  engine.setPlayerColor(app.config.playerColor);
  engine.setState('SPAWN');
  matchStart.openSpawn();
  hud.syncUIState();
  hud.updateHudMetrics();
}

function startNewSpawnMap() {
  const next = randomSeedString();
  dom.seedInput.value = next;
  titleScreen.syncSeedInputWidth();
  app.config.seed = next;
  requestMapBuild('SPAWN', true);
}

function replaySeed(seed) {
  if (seed) {
    dom.seedInput.value = seed;
    titleScreen.syncSeedInputWidth();
    app.config.seed = seed;
  }
  requestMapBuild('SPAWN', true);
}

// Quitter une partie à plusieurs, c'est quitter le salon : son départ ramène au menu
function goHome() {
  if (engine.isMultiplayer) {
    multiplayer.leave();
    return;
  }
  returnToMenu();
  // Le monde de la partie quittée est connu : la vieille carte du menu doit en cacher un autre
  if (!pendingBuild && hidesStartMap(engine.rules)) titleScreen.rerollMenuMap();
}

function returnToMenu() {
  if (pendingBuild) pendingBuild.nextState = 'MENU';
  if (engine.state !== 'MENU') titleScreen.changeWordmark();
  engine.setState('MENU');
  engine.setViewMode('landscape');
  matchLog.clear();
  showToast.hide();
  renderer.resetLaunchFx();
  renderer.updateTerritoryOverlay(engine);
  camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, false, true, 0.95);
  hud.syncUIState();
}

// Cadrage du joueur au moment de la fin, rendu quand il continue ou observe
let viewBeforeOutcome = null;

function enterOutcomeView() {
  viewBeforeOutcome = { x: camera.targetX, y: camera.targetY, zoom: camera.targetZoom };
  app.pointer.down = false;
  app.pointer.moved = false;
  popovers.closeSidePopovers();
  contextMenu.closeMapContextMenu();
  hud.updateTerrainInspector(null, null);
  camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, false, true);
  hud.syncUIState();
}

function leaveOutcomeView() {
  const { x, y, zoom } = viewBeforeOutcome;
  camera.flyTo(x, y, zoom, 0.95);
  hud.syncUIState();
}

const holdConfirm = createHoldToConfirm({
  isRisky: () => engine.isMatchInProgress() || engine.isMultiplayer,
  onTap: (host) => {
    if (host !== dom.holdIndicator) {
      showToast('Maintenez le bouton pour abandonner la partie', { icon: 'warning', skipLog: true });
    }
  },
});

const newMapKey = {
  press: () => !engine.isMultiplayer && holdConfirm.start(dom.holdIndicator, startNewSpawnMap),
  release: () => holdConfirm.cancel(dom.holdIndicator),
};

const popovers = createPopoversController({
  dom,
  engine,
  camera,
  holdConfirm,
  onNewMap: startNewSpawnMap,
  onLobby: () => multiplayer.recallAll(),
  onGoHome: goHome,
  onOutcome: () => outcomeScreen.reopen(),
  syncUIState: () => hud.syncUIState(),
});

const diplomacyUI = createDiplomacyUIController({
  dom,
  app,
  engine,
  linker,
  onResolved: () => hud.updateHudMetrics(),
});

const contextMenu = createContextMenuController({
  dom,
  app,
  camera,
  engine,
  closeSidePopovers: popovers.closeSidePopovers,
});

hud = createHudController({
  dom,
  app,
  engine,
  renderer,
  camera,
  popovers,
  contextMenu,
  diplomacyUI,
  matchLog,
});

const outcomeScreen = createOutcomeScreen({
  dom,
  app,
  engine,
  showToast,
  onNewGame: startNewSpawnMap,
  onReplaySeed: replaySeed,
  onLobby: () => multiplayer.recallAll(),
  onHome: goHome,
  onShown: enterOutcomeView,
  onContinue: leaveOutcomeView,
});

engine.setOutcomeHandler(outcomeScreen.show);

// Réaction de l'écran aux ordres du joueur, une fois appliqués par le moteur
engine.setCommandHandler((command, res) => {
  if (command.type === 'capital' && res.ok) {
    matchStart.flyToCapital();
    hud.syncUIState();
  }
  hud.updateHudMetrics();
});

engine.setStartHandler(() => {
  matchStart.onMatchOpened();
  hud.syncUIState();
  hud.updateHudMetrics();
});

const multiplayer = createMultiplayer({
  dom,
  app,
  engine,
  rivalFlags: renderer.rivalFlags,
  screen: {
    buildMap: (nextState) => requestMapBuild(nextState, true),
    openMatch() {
      titleScreen.closeSettings();
      openMatch();
    },
    backToMenu() {
      outcomeScreen.hide();
      returnToMenu();
    },
    newMenuMap: () => titleScreen.rerollMenuMap(),
    syncMenu() {
      engine.setPlayerColor(app.config.playerColor);
      titleScreen.syncFromConfig();
    },
    renamePlayer: (raw) => titleScreen.renamePlayer(raw),
    syncHud: () => hud.syncUIState(),
    notify: showToast,
  },
});

titleScreen = initTitleScreen({
  dom,
  app,
  engine,
  openMatch,
  requestMapBuild,
  playPendingMap,
  multiplayer,
});

bindInputs({
  dom,
  app,
  engine,
  renderer,
  camera,
  hud,
  popovers,
  contextMenu,
  resizeCanvas,
  newMapKey,
});

// Temps accordé par image aux préparations de la partie : invisible, et réparti sur une à deux secondes
const PREPARE_BUDGET_MS = 3;

let lastTime = performance.now();
let hudAccum = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  updateKeyboardPan(app, engine, camera, dt);
  engine.update(dt);
  multiplayer.shareAim(now);
  if (engine.territoryNeedsPaint && engine.state !== 'MENU') {
    renderer.refreshTerritoryOverlay(engine);
    engine.clearTerritoryDirty();
  }

  camera.update(dt, engine.state === 'MENU' || app.outcomeOpen, now * 0.001);
  if (contextMenu.isOpen()) contextMenu.syncPosition();
  renderer.render(
    dom.ctx,
    app.viewport.width,
    app.viewport.height,
    app.viewport.dpr,
    camera,
    engine,
    app.hoverTile,
    app.contextMarker,
    app.hoveredOfferEntityId,
    now,
    app.pillHold,
    app.surveyPreview
  );

  hudAccum += dt;
  if (hudAccum >= 0.12) {
    hudAccum = 0;
    hud.updateHudMetrics();
    // Les décisions visibles réduisent la place des dépêches (3 cartes au total, 2 sur téléphone)
    dispatches.setCapacity((isCompactScreen() ? 2 : 3) - diplomacyUI.getVisibleCount());
    // En solo, une partie en pause laisse l'écran s'éteindre
    wakeLock.keepAwake(engine.state !== 'MENU' && !app.outcomeOpen && (!engine.paused || engine.isMultiplayer));
  }
  if (engine.prepareAhead(PREPARE_BUDGET_MS)) renderer.prepareAhead(engine, PREPARE_BUDGET_MS);
  dispatches.update(dt * 1000, engine.paused || engine.state !== 'PLAYING');

  requestAnimationFrame(frame);
}

popovers.populateLegend();
resizeCanvas();
requestMapBuild('MENU', true, false);
multiplayer.resume();
frame(performance.now());

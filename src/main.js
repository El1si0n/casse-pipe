/**
 * Rôle : Point d'entrée principal assemblant moteur, carte, rendu, UI et boucle 60 fps.
 * Exports : aucun (script bootstrap ES Module).
 * Dépendances : core/noise, state/app-store, map/map-service, game/engine, render/*, ui/* (dont notifications, écran de fin et hold-to-confirm).
 */

import { formatClock } from './core/format.js';
import { randomSeedString } from './core/noise.js';
import { GameEngine } from './game/engine.js';
import { MapService } from './map/map-service.js';
import { Camera } from './render/camera.js';
import { MapRenderer } from './render/map-renderer.js';
import { baseLayerKey } from './render/terrain-layers.js';
import { createAppStore } from './state/app-store.js';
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
import { createOutcomeScreen } from './ui/outcome-screen.js';
import { createPopoversController } from './ui/popovers.js';
import { initTitleScreen } from './ui/title-screen.js';
import { createToast } from './ui/toast.js';

const dom = queryDom();
const app = createAppStore(randomSeedString());
const renderer = new MapRenderer();
const camera = new Camera();
const engine = new GameEngine();
// Un Worker qui échoue lit sans doute d'anciens fichiers : src/rescue.js les recharge et relance la page
const mapService = new MapService({ onWorkerLost: () => Boolean(window.rescueStaleFiles?.()) });
const matchStart = createMatchStart({ app, engine, renderer, camera });
const matchLog = createMatchLog(dom.matchLog);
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
  const build = { nextState };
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

function returnToMenu() {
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
  isRisky: () => engine.isMatchInProgress(),
  onTap: (host) => {
    if (host !== dom.holdIndicator) {
      showToast('Maintenez le bouton pour abandonner la partie', { icon: 'warning', skipLog: true });
    }
  },
});

const newMapKey = {
  press: () => holdConfirm.start(dom.holdIndicator, startNewSpawnMap),
  release: () => holdConfirm.cancel(dom.holdIndicator),
};

const popovers = createPopoversController({
  dom,
  engine,
  camera,
  holdConfirm,
  onNewMap: startNewSpawnMap,
  onGoHome: returnToMenu,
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
  showToast,
  closeSidePopovers: popovers.closeSidePopovers,
  onActionCompleted: () => hud.updateHudMetrics(),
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
  onHome: returnToMenu,
  onShown: enterOutcomeView,
  onContinue: leaveOutcomeView,
});

engine.setOutcomeHandler(outcomeScreen.show);

titleScreen = initTitleScreen({
  dom,
  app,
  engine,
  matchStart,
  requestMapBuild,
  playPendingMap,
  syncUIState: hud.syncUIState,
  updateHudMetrics: hud.updateHudMetrics,
});

bindInputs({
  dom,
  app,
  engine,
  renderer,
  camera,
  matchStart,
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
    app.pillHold
  );

  hudAccum += dt;
  if (hudAccum >= 0.12) {
    hudAccum = 0;
    hud.updateHudMetrics();
    // Les décisions visibles réduisent la place des dépêches (3 cartes au total)
    dispatches.setCapacity(3 - diplomacyUI.getVisibleCount());
  }
  if (engine.prepareAhead(PREPARE_BUDGET_MS)) renderer.prepareAhead(engine, PREPARE_BUDGET_MS);
  dispatches.update(dt * 1000, engine.paused || engine.state !== 'PLAYING');

  requestAnimationFrame(frame);
}

popovers.populateLegend();
resizeCanvas();
requestMapBuild('MENU', true, false);
frame(performance.now());

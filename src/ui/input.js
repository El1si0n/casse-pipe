/**
 * Rôle : Gestion des entrées souris (dont suivi menu et appui long sur pastille de front), molette, menu contextuel, redimensionnement et clavier (dont Maj+V) ; les gestes au doigt sont dans touch-input.js.
 * Exports : bindInputs, updateKeyboardPan.
 * Dépendances : src/config/constants.js, src/ui/screen-mode.js, src/ui/touch-input.js.
 */

import { ATTACK_RATIO_KEY_STEP, FRONT_STOP_HOLD_MS, SPEED_STEPS } from '../config/constants.js';
import { isTouch } from './screen-mode.js';
import { bindTouchInputs } from './touch-input.js';

// Zoom proportionnel à l'amplitude de la molette : un cran de souris (~100 px) vaut ×1.14,
// les nombreux petits deltas d'un pavé tactile restent doux.
const WHEEL_ZOOM_PER_PX = Math.log(1.14) / 100;
const WHEEL_MAX_DELTA_PX = 240;

function wheelDeltaPixels(e) {
  if (e.deltaMode === 1) return e.deltaY * 16;
  if (e.deltaMode === 2) return e.deltaY * (window.innerHeight || 800);
  return e.deltaY;
}

// Menu ou écran de fin : la caméra dérive seule, la carte ne répond plus aux commandes
function isMenuView(app, engine) {
  return engine.state === 'MENU' || app.outcomeOpen;
}

export function bindInputs({ dom, app, engine, renderer, camera, hud, popovers, contextMenu, resizeCanvas, newMapKey, onToggleMute }) {
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function resetMenuLook() {
    camera.setMenuLook(0, 0);
  }

  function updateMenuLook(clientX, clientY) {
    if (reducedMotionQuery && reducedMotionQuery.matches) {
      resetMenuLook();
      return;
    }
    const viewW = app.viewport.width || window.innerWidth || 1;
    const viewH = app.viewport.height || window.innerHeight || 1;
    camera.setMenuLook((clientX / viewW) * 2 - 1, (clientY / viewH) * 2 - 1);
  }

  // Dernier pointeur utilisé : place du menu tactique, menu du système à l'appui long
  window.addEventListener('pointerdown', (e) => {
    app.pointer.isTouch = isTouch(e);
  }, { passive: true, capture: true });

  window.addEventListener('pointermove', (e) => {
    if (isTouch(e)) return;
    updateMenuLook(e.clientX, e.clientY);
  });

  document.documentElement.addEventListener('mouseleave', resetMenuLook);
  // Une touche relâchée hors de la fenêtre ne déclenche jamais keyup : on vide l'état au blur.
  window.addEventListener('blur', () => {
    resetMenuLook();
    app.keysPressed.clear();
    newMapKey.release();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) app.keysPressed.clear();
  });
  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', (e) => {
      if (e.matches) resetMenuLook();
    });
  }

  // Appui long sur une pastille de front : arrête l'offensive du joueur sur ce secteur.
  // Un appui bref sur la pastille se comporte comme un clic normal (envoi de troupes).
  let isPillPressed = false;
  let pillTimer = null;
  const pillHold = {
    /** Renvoie false si la pastille n'a aucune offensive du joueur à arrêter. */
    start(pill) {
      if (pill.waveIds.length === 0) return false;
      app.pillHold = { key: pill.key, t0: performance.now() };
      pillTimer = setTimeout(() => {
        app.pillHold = null;
        engine.stopPlayerFront(pill.waveIds);
      }, FRONT_STOP_HOLD_MS);
      return true;
    },
    /** Renvoie true si l'appui était encore en cours : c'était un appui bref. */
    end() {
      clearTimeout(pillTimer);
      const wasPending = app.pillHold !== null;
      app.pillHold = null;
      return wasPending;
    },
  };

  // unitReach : portée (tuiles) pour toucher une unité, élargie au doigt
  function playClick(x, y, unitReach = 0) {
    const world = camera.screenToWorld(x, y, app.viewport.width, app.viewport.height);
    if (engine.recallPlayerUnitAt(world.x + 0.5, world.y + 0.5, unitReach)) return;
    engine.launchExpansion(world.x, world.y);
  }

  bindTouchInputs({
    dom, app, engine, renderer, camera, hud, popovers, contextMenu, playClick, pillHold, isMenuView: () => isMenuView(app, engine),
  });

  dom.canvas.addEventListener('pointerdown', (e) => {
    if (isTouch(e) || isMenuView(app, engine) || e.button === 2) return;
    if (contextMenu.isOpen()) {
      contextMenu.closeMapContextMenu();
      return;
    }
    if (engine.state === 'PLAYING' && e.button === 0) {
      const pill = renderer.getFrontPillAt(e.clientX, e.clientY);
      if (pill && pillHold.start(pill)) {
        isPillPressed = true;
        try {
          dom.canvas.setPointerCapture(e.pointerId);
        } catch {}
        return;
      }
    }
    dom.canvas.setPointerCapture(e.pointerId);
    app.pointer.down = true;
    app.pointer.button = e.button;
    app.pointer.startX = e.clientX;
    app.pointer.startY = e.clientY;
    app.pointer.lastX = e.clientX;
    app.pointer.lastY = e.clientY;
    app.pointer.moved = false;
  });

  dom.canvas.addEventListener('pointermove', (e) => {
    if (isTouch(e)) return;
    if (app.pointer.down) {
      const dx = e.clientX - app.pointer.lastX;
      const dy = e.clientY - app.pointer.lastY;
      if (!app.pointer.moved && Math.hypot(e.clientX - app.pointer.startX, e.clientY - app.pointer.startY) > 6) {
        app.pointer.moved = true;
      }
      if (app.pointer.moved) {
        camera.panScreen(dx, dy);
        hud.updateCanvasCursor();
      }
      app.pointer.lastX = e.clientX;
      app.pointer.lastY = e.clientY;
    }
    hud.updateTerrainInspector(e.clientX, e.clientY);
  });

  dom.canvas.addEventListener('pointerup', (e) => {
    if (isTouch(e)) return;
    if (isPillPressed) {
      isPillPressed = false;
      if (pillHold.end() && engine.state === 'PLAYING' && !app.outcomeOpen) playClick(e.clientX, e.clientY);
      return;
    }
    if (!app.pointer.down) return;
    const wasClick = !app.pointer.moved && app.pointer.button === 0;
    app.pointer.down = false;
    app.pointer.moved = false;
    hud.updateCanvasCursor();

    if (!wasClick || !engine.map) return;

    const world = camera.screenToWorld(e.clientX, e.clientY, app.viewport.width, app.viewport.height);
    if (engine.state === 'SPAWN') {
      engine.spawnAt(world.x, world.y);
    } else if (engine.state === 'PLAYING') {
      playClick(e.clientX, e.clientY);
    }
  });

  dom.canvas.addEventListener('pointercancel', (e) => {
    if (isTouch(e)) return;
    isPillPressed = false;
    pillHold.end();
    app.pointer.down = false;
    app.pointer.moved = false;
    hud.updateCanvasCursor();
  });

  dom.canvas.addEventListener('pointerleave', (e) => {
    if (!isTouch(e) && !app.pointer.down) hud.updateTerrainInspector(null, null);
  });

  dom.canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (engine.state === 'PLAYING' && !app.pointer.isTouch) {
      contextMenu.openMapContextMenu(e.clientX, e.clientY);
    }
  });

  dom.canvas.addEventListener(
    'wheel',
    (e) => {
      if (isMenuView(app, engine)) return;
      e.preventDefault();
      const delta = Math.max(-WHEEL_MAX_DELTA_PX, Math.min(WHEEL_MAX_DELTA_PX, wheelDeltaPixels(e)));
      const factor = Math.exp(-delta * WHEEL_ZOOM_PER_PX);
      camera.zoomAt(e.clientX, e.clientY, app.viewport.width, app.viewport.height, factor);
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    // Saisie d'un texte (graine, nom, code de salon) : les lettres ne sont pas des raccourcis
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;

    const key = e.key.toLowerCase();
    app.keysPressed.add(key);

    // Écran de fin : seule « nouvelle carte » reste active, Tab et Espace servent aux boutons
    if (app.outcomeOpen) {
      if (key === 'r' && !e.repeat) newMapKey.press();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (engine.state === 'PLAYING') {
        engine.requestPace({ paused: !engine.paused });
        hud.syncUIState();
      }
    } else if (key === 'v' && e.shiftKey && engine.state !== 'MENU') {
      // Maj+V : lectures de l'Atlas (Biomes, Altitude, Température, Humidité, Vents, Plaques)
      engine.cycleClimateLens();
      renderer.updateTerritoryOverlay(engine);
      hud.syncUIState();
    } else if (key === 'v' && engine.state !== 'MENU') {
      engine.toggleViewMode();
      renderer.updateTerritoryOverlay(engine);
      hud.syncUIState();
    } else if (e.code === 'Tab' && engine.state !== 'MENU') {
      e.preventDefault();
      dom.btnRanking.click();
    } else if (key === 'escape') {
      if (contextMenu.isOpen()) {
        contextMenu.closeMapContextMenu();
      } else if (popovers.hasOpenPopover()) {
        popovers.closeSidePopovers();
      } else if (engine.state !== 'MENU') {
        dom.btnIngameMenu.click();
      }
    } else if (key === 'p' && engine.state === 'PLAYING') {
      engine.requestPace({ paused: !engine.paused });
      hud.syncUIState();
    } else if (key === 'm' && !e.repeat && onToggleMute) {
      onToggleMute();
    } else if (key === 'c' && engine.state !== 'MENU') {
      hud.centerCameraOnPlayer();
    } else if (key === 'r' && engine.state !== 'MENU' && !e.repeat) {
      newMapKey.press();
    } else if (key === 't' && engine.state === 'PLAYING') {
      hud.setAttackRatio(engine.attackRatio - ATTACK_RATIO_KEY_STEP);
    } else if (key === 'y' && engine.state === 'PLAYING') {
      hud.setAttackRatio(engine.attackRatio + ATTACK_RATIO_KEY_STEP);
    } else if (engine.state === 'PLAYING' && (e.code === 'Digit1' || e.code === 'Numpad1')) {
      engine.requestPace({ speed: SPEED_STEPS[0] });
      hud.syncUIState();
    } else if (engine.state === 'PLAYING' && (e.code === 'Digit2' || e.code === 'Numpad2')) {
      engine.requestPace({ speed: SPEED_STEPS[1] });
      hud.syncUIState();
    } else if (engine.state === 'PLAYING' && (e.code === 'Digit3' || e.code === 'Numpad3')) {
      engine.requestPace({ speed: SPEED_STEPS[2] });
      hud.syncUIState();
    }
  });

  window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    app.keysPressed.delete(key);
    if (key === 'r') newMapKey.release();
  });

  window.addEventListener('resize', () => {
    resizeCanvas();
    if (engine.map && isMenuView(app, engine)) {
      camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, true, true);
    }
  });
}

export function updateKeyboardPan(app, engine, camera, dt) {
  if (isMenuView(app, engine)) return;
  const panSpeed = 480 * dt;
  let vx = 0;
  let vy = 0;
  if (app.keysPressed.has('q') || app.keysPressed.has('a') || app.keysPressed.has('arrowleft')) vx += 1;
  if (app.keysPressed.has('d') || app.keysPressed.has('arrowright')) vx -= 1;
  if (app.keysPressed.has('z') || app.keysPressed.has('w') || app.keysPressed.has('arrowup')) vy += 1;
  if (app.keysPressed.has('s') || app.keysPressed.has('arrowdown')) vy -= 1;
  if (vx !== 0 || vy !== 0) {
    camera.panScreen(vx * panSpeed, vy * panSpeed);
  }
}

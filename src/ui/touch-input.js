/**
 * Rôle : Gestes au doigt sur la carte : appui bref (ordre ou drapeau de départ), appui long (menu tactique ou arrêt d'un front), glisser, pincer.
 * Exports : bindTouchInputs.
 * Dépendances : src/ui/screen-mode.js (contrôleurs et actions communes reçus de src/ui/input.js).
 */

import { isTouch } from './screen-mode.js';

const TAP_SLOP_PX = 10;
const LONG_PRESS_MS = 420;
// Un doigt vise moins juste qu'une souris : portée d'un appui sur une unité, marge autour des pastilles de front
const UNIT_REACH_PX = 18;
const PILL_SLACK_PX = 10;
// Sans survol, l'inspecteur décrit la case touchée puis s'efface
const INSPECT_MS = 3200;

export function bindTouchInputs({ dom, app, engine, renderer, camera, hud, popovers, contextMenu, isMenuView, playClick, pillHold }) {
  const fingers = new Map();
  // kind : 'press' (doigt posé), 'pill' (posé sur une pastille), 'pan', 'pinch' ou 'done' (geste déjà servi)
  let gesture = null;
  let pressTimer = null;
  let inspectTimer = null;

  function stopPress() {
    clearTimeout(pressTimer);
    return pillHold.end();
  }

  function inspect(x, y) {
    hud.updateTerrainInspector(x, y);
    clearTimeout(inspectTimer);
    inspectTimer = setTimeout(function hide() {
      if (contextMenu.isOpen()) inspectTimer = setTimeout(hide, INSPECT_MS);
      else if (engine.state === 'PLAYING') hud.updateTerrainInspector(null, null);
    }, INSPECT_MS);
  }

  // Choix du départ : le doigt pose le drapeau, un bouton confirme, car la capitale ne se déplace plus ensuite
  function aimCapital(x, y) {
    if (engine.player.alive) return;
    hud.updateTerrainInspector(x, y);
    const tile = app.hoverTile;
    const isValid = Boolean(tile) && engine.isValidSpawnTile(tile.x, tile.y);
    dom.btnFound.hidden = !isValid;
    if (tile && !isValid) engine.spawnAt(tile.x, tile.y); // refusé : le moteur dit pourquoi
  }

  function tap(x, y) {
    if (!engine.map) return;
    if (engine.state === 'SPAWN') aimCapital(x, y);
    else if (engine.state === 'PLAYING') {
      playClick(x, y, UNIT_REACH_PX / camera.zoom);
      inspect(x, y);
    }
  }

  function longPress(x, y) {
    gesture.kind = 'done';
    if (navigator.vibrate) navigator.vibrate(12);
    contextMenu.openMapContextMenu(x, y);
    inspect(x, y);
  }

  function readPinch() {
    const [a, b] = fingers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  dom.canvas.addEventListener('pointerdown', (e) => {
    if (!isTouch(e) || isMenuView()) return;
    const x = e.clientX;
    const y = e.clientY;
    if (e.isPrimary) fingers.clear();
    fingers.set(e.pointerId, { x, y });
    try {
      dom.canvas.setPointerCapture(e.pointerId);
    } catch {}

    if (fingers.size > 1) {
      stopPress();
      gesture = { kind: 'pinch' };
      return;
    }
    // Toucher la carte referme d'abord ce qui la couvre, sans donner d'ordre
    const isDismissing = contextMenu.isOpen() || popovers.hasOpenPopover();
    if (isDismissing) {
      contextMenu.closeMapContextMenu();
      popovers.closeSidePopovers();
    }
    gesture = { kind: 'press', x, y, canTap: !isDismissing };
    if (engine.state !== 'PLAYING') return;
    const pill = renderer.getFrontPillAt(x, y, PILL_SLACK_PX);
    if (pill && pillHold.start(pill)) gesture.kind = 'pill';
    else pressTimer = setTimeout(() => longPress(x, y), LONG_PRESS_MS);
  });

  dom.canvas.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (!finger || !gesture || isMenuView()) return;
    if (gesture.kind === 'pinch') {
      const before = readPinch();
      finger.x = e.clientX;
      finger.y = e.clientY;
      const after = readPinch();
      camera.panScreen(after.x - before.x, after.y - before.y);
      camera.zoomAt(after.x, after.y, app.viewport.width, app.viewport.height, after.span / before.span);
      return;
    }
    if (gesture.kind === 'press' || gesture.kind === 'pill') {
      if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) <= TAP_SLOP_PX) return;
      stopPress();
      gesture.kind = 'pan';
    } else if (gesture.kind === 'pan') {
      camera.panScreen(e.clientX - finger.x, e.clientY - finger.y);
    }
    finger.x = e.clientX;
    finger.y = e.clientY;
  });

  function release(e, isCancelled) {
    if (!fingers.delete(e.pointerId) || !gesture) return;
    const { kind, canTap, x, y } = gesture;
    const wasPillPending = stopPress();
    if (fingers.size > 0) {
      // Un doigt levé après un pincement : l'autre continue de déplacer la carte
      gesture = { kind: fingers.size > 1 ? 'pinch' : 'pan' };
      return;
    }
    gesture = null;
    if (isCancelled || !canTap || isMenuView()) return;
    if (kind === 'press' || (kind === 'pill' && wasPillPending)) tap(x, y);
  }

  dom.canvas.addEventListener('pointerup', (e) => release(e, false));
  dom.canvas.addEventListener('pointercancel', (e) => release(e, true));

  dom.btnFound.addEventListener('click', () => {
    const tile = app.hoverTile;
    dom.btnFound.hidden = true;
    hud.updateTerrainInspector(null, null);
    if (tile) engine.spawnAt(tile.x, tile.y);
  });

  // L'appui long du système ouvrirait son propre menu ; Safari agrandirait la page au pincement
  document.addEventListener('contextmenu', (e) => {
    if (app.pointer.isTouch && !(e.target instanceof HTMLInputElement)) e.preventDefault();
  });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

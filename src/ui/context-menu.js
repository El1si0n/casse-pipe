/**
 * Rôle : Contrôleur du menu contextuel (clic droit ou appui long) ancré sur carte (alliance, trêve, espion, contingent, trahison, débarquement naval et expéditions).
 * Exports : createContextMenuController.
 * Dépendances : src/config/diplomacy.js, src/core/format.js, src/ui/expedition-menu.js.
 */

import { BETRAYAL_TRUCE } from '../config/diplomacy.js';
import { formatClock, formatTroops } from '../core/format.js';
import { createExpeditionMenu } from './expedition-menu.js';

const TOUCH_GAP = 34; // écart (px) entre le doigt et le menu

export function createContextMenuController({
  dom,
  app,
  camera,
  engine,
  closeSidePopovers,
}) {
  let lastBudgetStr = '';
  let lastDipKey = '';
  const expeditions = createExpeditionMenu({ dom, app, engine, onChosen: () => closeMapContextMenu() });

  function hideDiplomacyButtons() {
    dom.btnCtxAid.classList.add('is-hidden');
    dom.btnCtxAlly.classList.add('is-hidden');
    dom.btnCtxTruce.classList.add('is-hidden');
    dom.btnCtxSpy.classList.add('is-hidden');
    dom.btnCtxBetray.classList.add('is-hidden');
    dom.ctxDipSep.classList.add('is-hidden');
  }

  function syncDiplomacyButtons(dipTargetId, tile) {
    if (!dipTargetId) {
      hideDiplomacyButtons();
      return;
    }

    const dip = engine.inspectDiplomacyTarget(dipTargetId);
    const spy = engine.inspectSpyTarget(dipTargetId);
    // Alliances interdites : le menu ne garde que la trêve, en temps de guerre, et l'espion
    if (!dip.eligible || (!dip.alliancesAllowed && !dip.allied && !dip.truceContext && !spy.available)) {
      hideDiplomacyButtons();
      return;
    }

    const aid = dip.allied ? engine.inspectReinforceTarget(dipTargetId, tile) : null;
    const aidMeta = aid ? (aid.ok ? formatTroops(aid.budget) : aid.shortReason) : '';
    const key = `${dip.allied}|${dip.canRenew}|${dip.canPropose}|${dip.proposeMeta}|${Math.ceil(dip.allianceRemaining)}|${aid ? aid.ok : ''}|${aidMeta}|${dip.truceContext}|${dip.canRequestTruce}|${dip.truceMeta}|${spy.available}|${spy.ok}|${spy.meta}`;
    if (key === lastDipKey) return;
    lastDipKey = key;

    dom.ctxDipSep.classList.remove('is-hidden');
    dom.btnCtxTruce.classList.toggle('is-hidden', !dip.truceContext);
    dom.btnCtxSpy.classList.toggle('is-hidden', !spy.available);
    dom.btnCtxSpy.disabled = !spy.ok;
    dom.ctxSpyMeta.textContent = spy.meta;
    if (dip.truceContext) {
      // En guerre, la trêve remplace la proposition d'alliance
      dom.btnCtxAid.classList.add('is-hidden');
      dom.btnCtxAlly.classList.add('is-hidden');
      dom.btnCtxBetray.classList.add('is-hidden');
      dom.btnCtxTruce.disabled = !dip.canRequestTruce;
      dom.ctxTruceMeta.textContent = dip.truceMeta;
    } else if (dip.allied) {
      dom.btnCtxAid.classList.remove('is-hidden');
      dom.btnCtxAid.disabled = !aid.ok;
      dom.ctxAidMeta.textContent = aidMeta;
      dom.btnCtxBetray.classList.toggle('is-hidden', !dip.canBetray);
      dom.ctxBetrayMeta.textContent = `Trêve ${BETRAYAL_TRUCE}s`;
      if (dip.canRenew) {
        dom.btnCtxAlly.classList.remove('is-hidden');
        dom.btnCtxAlly.disabled = false;
        dom.ctxAllyLabel.textContent = 'Renouveler';
        dom.ctxAllyMeta.textContent = formatClock(dip.allianceRemaining);
      } else {
        dom.btnCtxAlly.classList.add('is-hidden');
      }
    } else {
      dom.btnCtxAid.classList.add('is-hidden');
      dom.btnCtxBetray.classList.add('is-hidden');
      dom.btnCtxAlly.classList.toggle('is-hidden', !dip.alliancesAllowed);
      dom.btnCtxAlly.disabled = !dip.canPropose;
      dom.ctxAllyLabel.textContent = 'Proposer alliance';
      dom.ctxAllyMeta.textContent = dip.proposeMeta;
    }
  }

  function closeMapContextMenu() {
    app.activeContextTarget = null;
    app.contextMarker = null;
    expeditions.close();
    lastBudgetStr = '';
    lastDipKey = '';
    dom.mapContextMenu.classList.add('is-hidden');
  }

  function isOpen() {
    return !dom.mapContextMenu.classList.contains('is-hidden');
  }

  function syncPosition() {
    if (!isOpen() || !app.activeContextTarget) return;
    const target = app.activeContextTarget;
    const sx = app.viewport.width * 0.5 + (target.anchorX - camera.x) * camera.zoom;
    const sy = app.viewport.height * 0.5 + (target.anchorY - camera.y) * camera.zoom;

    const rect = dom.mapContextMenu.getBoundingClientRect();
    const menuW = rect.width || 168;
    const menuH = rect.height || 42;
    const pad = Math.max(12, Math.min(34, Math.round(camera.zoom * 2.8)));
    // Au doigt : au-dessus du point touché, que la main ne cache pas
    const isAbove = target.isTouch && sy - menuH - TOUCH_GAP >= 12;
    const wantedX = target.isTouch ? sx - menuW * 0.5 : sx + pad;
    const wantedY = target.isTouch ? (isAbove ? sy - menuH - TOUCH_GAP : sy + TOUCH_GAP) : sy + pad;
    const left = Math.max(12, Math.min(app.viewport.width - menuW - 12, wantedX));
    const top = Math.max(12, Math.min(app.viewport.height - menuH - 12, wantedY));
    dom.mapContextMenu.style.left = `${Math.round(left)}px`;
    dom.mapContextMenu.style.top = `${Math.round(top)}px`;

    if (target.ok && engine.player && engine.player.alive) {
      const liveBudget = Math.floor(engine.player.troops * engine.attackRatio);
      const label = formatTroops(liveBudget);
      if (label !== lastBudgetStr) {
        lastBudgetStr = label;
        dom.ctxBoatMeta.textContent = label;
      }
    }
    if (target.dipTargetId) {
      syncDiplomacyButtons(target.dipTargetId, target.tile);
    }
    expeditions.sync();
  }

  function openMapContextMenu(clientX, clientY) {
    if (engine.state !== 'PLAYING' || !engine.map) return;
    closeSidePopovers();

    const world = camera.screenToWorld(clientX, clientY, app.viewport.width, app.viewport.height);
    const inBounds =
      world.x >= 0 && world.x < engine.map.width && world.y >= 0 && world.y < engine.map.height;
    // Sous le nuage, seule une expédition est possible : le menu ne dit rien de ce qui s'y trouve
    const isUnknown = Boolean(engine.fog) && (!inBounds || !engine.fog.isExplored(world.x, world.y));
    if (!expeditions.open(inBounds ? world : null) && isUnknown) {
      engine.toast('Terre inconnue', { tone: 'neutral', feedback: true });
      return;
    }
    const info = isUnknown ? { ok: false } : engine.inspectNavalTarget(world.x, world.y);
    const directOwnerId = inBounds && !isUnknown ? engine.shownGrid[world.y * engine.map.width + world.x] : 0;
    const dipTargetId = directOwnerId || info.targetOwnerId || 0;

    const anchorX = world.x + 0.5;
    const anchorY = world.y + 0.5;
    const tile = { x: world.x, y: world.y };
    app.activeContextTarget = { ...info, dipTargetId, tile, anchorX, anchorY, isTouch: app.pointer.isTouch };

    lastDipKey = '';
    syncDiplomacyButtons(dipTargetId, tile);

    dom.btnCtxBoat.classList.toggle('is-hidden', isUnknown);
    dom.btnCtxBoat.disabled = !info.ok;
    const metaText = info.ok ? formatTroops(info.budget) : info.shortReason;
    lastBudgetStr = metaText;
    dom.ctxBoatMeta.textContent = metaText;

    app.contextMarker = info.ok
      ? { x: info.landX, y: info.landY, openedAt: performance.now() }
      : null;

    dom.mapContextMenu.classList.remove('is-hidden');
    syncPosition();
  }

  dom.mapContextMenu.addEventListener(
    'wheel',
    (e) => {
      if (engine.state === 'MENU') return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      camera.zoomAt(e.clientX, e.clientY, app.viewport.width, app.viewport.height, factor);
    },
    { passive: false }
  );

  dom.btnCtxAid.addEventListener('click', () => {
    const target = app.activeContextTarget;
    closeMapContextMenu();
    if (!target || !target.dipTargetId) return;
    engine.sendPlayerContingent(target.dipTargetId, target.tile);
  });

  dom.btnCtxAlly.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.proposePlayerAlliance(targetId);
  });

  dom.btnCtxTruce.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.requestPlayerTruce(targetId);
  });

  dom.btnCtxSpy.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.sendPlayerSpy(targetId);
  });

  dom.btnCtxBetray.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.betrayPlayerAlliance(targetId);
  });

  dom.btnCtxBoat.addEventListener('click', () => {
    if (!app.activeContextTarget || !app.activeContextTarget.ok) {
      closeMapContextMenu();
      return;
    }
    const target = app.activeContextTarget;
    closeMapContextMenu();
    engine.sendPlayerBoat(target.targetOwnerId, target.targetX, target.targetY);
  });

  document.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.target === dom.canvas) return;
    if (isOpen() && !dom.mapContextMenu.contains(e.target)) {
      closeMapContextMenu();
    }
  });

  return { openMapContextMenu, closeMapContextMenu, isOpen, syncPosition };
}

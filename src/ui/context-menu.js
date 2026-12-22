/**
 * Rôle : Contrôleur du menu contextuel clic droit ancré sur carte (alliance, trêve, espion, contingent, trahison et débarquement naval).
 * Exports : createContextMenuController.
 * Dépendances : src/config/diplomacy.js, src/core/format.js.
 */

import { BETRAYAL_TRUCE } from '../config/diplomacy.js';
import { formatClock, formatTroops } from '../core/format.js';

export function createContextMenuController({
  dom,
  app,
  camera,
  engine,
  showToast,
  closeSidePopovers,
  onActionCompleted,
}) {
  let lastBudgetStr = '';
  let lastDipKey = '';

  function hideDiplomacyButtons() {
    dom.btnCtxAid.classList.add('is-hidden');
    dom.btnCtxAlly.classList.add('is-hidden');
    dom.btnCtxTruce.classList.add('is-hidden');
    dom.btnCtxSpy.classList.add('is-hidden');
    dom.btnCtxBetray.classList.add('is-hidden');
    dom.ctxDipSep.classList.add('is-hidden');
  }

  function syncDiplomacyButtons(dipTargetId) {
    if (!dipTargetId) {
      hideDiplomacyButtons();
      return;
    }

    const dip = engine.inspectDiplomacyTarget(dipTargetId);
    const spy = engine.inspectSpyTarget(dipTargetId);
    // Alliances interdites : le menu ne garde que la trêve, en temps de guerre, et l'espion
    if (!dip.eligible || (!dip.alliancesAllowed && !dip.truceContext && !spy.available)) {
      hideDiplomacyButtons();
      return;
    }

    const aid = dip.allied ? engine.inspectReinforceTarget(dipTargetId) : null;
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
      dom.btnCtxBetray.classList.remove('is-hidden');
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
    const left = Math.max(12, Math.min(app.viewport.width - menuW - 12, sx + pad));
    const top = Math.max(12, Math.min(app.viewport.height - menuH - 12, sy + pad));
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
      syncDiplomacyButtons(target.dipTargetId);
    }
  }

  function openMapContextMenu(clientX, clientY) {
    if (engine.state !== 'PLAYING' || !engine.map) return;
    closeSidePopovers();

    const world = camera.screenToWorld(clientX, clientY, app.viewport.width, app.viewport.height);
    const info = engine.inspectNavalTarget(world.x, world.y);
    const inBounds =
      world.x >= 0 && world.x < engine.map.width && world.y >= 0 && world.y < engine.map.height;
    const directOwnerId = inBounds && engine.ownerGrid ? engine.ownerGrid[world.y * engine.map.width + world.x] : 0;
    const dipTargetId = directOwnerId || info.targetOwnerId || 0;

    const anchorX = world.x + 0.5;
    const anchorY = world.y + 0.5;
    app.activeContextTarget = { ...info, dipTargetId, anchorX, anchorY };

    lastDipKey = '';
    syncDiplomacyButtons(dipTargetId);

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
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.sendPlayerContingent(targetId);
    if (onActionCompleted) onActionCompleted();
  });

  dom.btnCtxAlly.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.proposePlayerAlliance(targetId);
    if (onActionCompleted) onActionCompleted();
  });

  dom.btnCtxTruce.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.requestPlayerTruce(targetId);
    if (onActionCompleted) onActionCompleted();
  });

  dom.btnCtxSpy.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.sendPlayerSpy(targetId);
    if (onActionCompleted) onActionCompleted();
  });

  dom.btnCtxBetray.addEventListener('click', () => {
    const targetId = app.activeContextTarget ? app.activeContextTarget.dipTargetId : 0;
    closeMapContextMenu();
    if (!targetId) return;
    engine.betrayPlayerAlliance(targetId);
    if (onActionCompleted) onActionCompleted();
  });

  dom.btnCtxBoat.addEventListener('click', () => {
    if (!app.activeContextTarget || !app.activeContextTarget.ok) {
      closeMapContextMenu();
      return;
    }
    const target = app.activeContextTarget;
    closeMapContextMenu();
    const res = engine.launchNavalInvasion(
      engine.player,
      target.targetOwnerId,
      target.targetX,
      target.targetY,
      engine.attackRatio
    );
    if (res.ok) {
      if (onActionCompleted) onActionCompleted();
    } else if (res.reason) {
      showToast(res.reason, { tone: 'warning', feedback: true });
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.target === dom.canvas) return;
    if (isOpen() && !dom.mapContextMenu.contains(e.target)) {
      closeMapContextMenu();
    }
  });

  return { openMapContextMenu, closeMapContextMenu, isOpen, syncPosition };
}

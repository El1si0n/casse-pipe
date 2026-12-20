/**
 * Rôle : Synchronisation du HUD en partie, inspecteur contextuel, écran de fin et contrôles de dock.
 * Exports : createHudController.
 * Dépendances : src/config/constants.js, src/config/terrain.js, src/core/format.js.
 */

import { SPEED_STEPS } from '../config/constants.js';
import { getTerrainMeta } from '../config/terrain.js';
import { formatClock, formatTroops } from '../core/format.js';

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
  onStartNewSpawnMap,
  onReturnToMenu,
}) {
  function updateCanvasCursor() {
    dom.canvas.classList.remove('is-dragging', 'is-spawn-valid', 'is-spawn-invalid');
    if (app.pointer.down && app.pointer.moved) {
      dom.canvas.classList.add('is-dragging');
      return;
    }
    if (engine.state === 'SPAWN' && app.hoverTile && engine.map) {
      const valid = engine.isValidSpawnTile(app.hoverTile.x, app.hoverTile.y);
      dom.canvas.classList.add(valid ? 'is-spawn-valid' : 'is-spawn-invalid');
    }
  }

  function syncUIState() {
    const inMenu = engine.state === 'MENU';
    dom.menuOverlay.classList.toggle('is-hidden', !inMenu);
    dom.gameHud.classList.toggle('is-hidden', inMenu);

    const inSpawn = engine.state === 'SPAWN';
    const inPlay = engine.state === 'PLAYING';

    dom.spawnPrompt.classList.toggle('is-hidden', !inSpawn);
    dom.matchControls.classList.toggle('is-hidden', !inPlay);
    dom.hudDock.classList.toggle('is-hidden', !inPlay);
    if (matchLog) matchLog.setVisible(inPlay && dom.outcomeOverlay.classList.contains('is-hidden'));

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

    dom.viewToggleBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === engine.viewMode);
    });

    updateCanvasCursor();
  }

  function renderInspectorForTile(world) {
    if (!engine.map || engine.state === 'MENU') return;

    if (engine.state === 'PLAYING') {
      const playerId = engine.player ? engine.player.id : 0;
      const hoveredShip = engine.getShipAt(world.x, world.y, 3.2);
      if (hoveredShip) {
        const isFriendly =
          playerId !== 0 &&
          (hoveredShip.ownerId === playerId || engine.areAlliedWithPlayer(hoveredShip.ownerId));
        const targetEnt =
          isFriendly && hoveredShip.targetOwnerId !== 0
            ? engine.getEntity(hoveredShip.targetOwnerId)
            : null;
        const parts = ['Bateau'];
        if (isFriendly) {
          parts.push(formatTroops(hoveredShip.troops));
          if (targetEnt) parts.push(`vers ${targetEnt.name}`);
        }
        dom.inspectorSwatch.style.background = hoveredShip.palette.hex;
        dom.inspectorName.textContent = hoveredShip.ownerName;
        dom.inspectorStats.textContent = parts.join(' · ');
        dom.inspectorStats.classList.remove('is-hidden');
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
      const hoveredAid = engine.getContingentAt(world.x, world.y, 3.2);
      if (hoveredAid) {
        const modeLabel =
          hoveredAid.mode === 'sea'
            ? 'Transport naval'
            : hoveredAid.mode === 'embarking'
              ? 'Embarquement'
              : hoveredAid.mode === 'disembarking'
                ? 'Débarquement'
                : 'Contingent';
        const isFriendly =
          playerId !== 0 &&
          (hoveredAid.fromId === playerId ||
            hoveredAid.toId === playerId ||
            engine.areAlliedWithPlayer(hoveredAid.fromId));
        const parts = [modeLabel];
        if (isFriendly) parts.push(formatTroops(hoveredAid.troops));
        if (hoveredAid.underFire > 0) parts.push('Sous le feu');
        if (isFriendly) parts.push(`vers ${hoveredAid.toName}`);
        dom.inspectorSwatch.style.background = hoveredAid.palette.hex;
        dom.inspectorName.textContent = hoveredAid.fromName;
        dom.inspectorStats.textContent = parts.join(' · ');
        dom.inspectorStats.classList.remove('is-hidden');
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
    }

    const idx = world.y * engine.map.width + world.x;
    const meta = getTerrainMeta(engine.map.terrain[idx]);
    const ownerId = engine.ownerGrid ? engine.ownerGrid[idx] : 0;
    const ownerEnt = ownerId !== 0 ? engine.getEntity(ownerId) : null;

    if (ownerEnt && ownerEnt.alive) {
      dom.inspectorSwatch.style.background = ownerEnt.palette.hex;
      dom.inspectorName.textContent = ownerEnt.name;
      const parts = [formatTroops(ownerEnt.troops)];
      if (engine.state === 'PLAYING' && ownerEnt.type !== 'bot') {
        if (ownerEnt.isPlayer) {
          const tRem = engine.getTraitorRemaining(ownerEnt.id);
          if (tRem > 0) parts.push(`Traître ${Math.ceil(tRem)}s`);
        } else {
          const dip = engine.inspectDiplomacyTarget(ownerEnt.id);
          if (dip.eligible) {
            if (dip.allied) parts.push(`Allié ${formatClock(dip.allianceRemaining)}`);
            else if (dip.truceRemaining > 0) parts.push(`Trêve ${Math.ceil(dip.truceRemaining)}s`);
            else parts.push(dip.attitudeLabel);
            if (dip.betrayalMarkKind === 'betrayal') parts.push('Vous a trahi');
            else if (dip.betrayalMarkKind === 'conflict') parts.push('Alliance rompue');
            else if (dip.targetIsTraitor) parts.push('Traître');
          }
        }
      }
      parts.push(meta.name);
      dom.inspectorStats.textContent = parts.join(' · ');
      dom.inspectorStats.classList.remove('is-hidden');
    } else {
      dom.inspectorSwatch.style.background = meta.swatch;
      dom.inspectorName.textContent = meta.name;
      dom.inspectorStats.textContent = '';
      dom.inspectorStats.classList.add('is-hidden');
    }

    dom.terrainInspector.classList.add('is-visible');
  }

  function updateTerrainInspector(clientX, clientY) {
    if (engine.state === 'MENU' || !engine.map || clientX == null || clientY == null) {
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
    renderInspectorForTile(world);
    updateCanvasCursor();
  }

  function updateHudMetrics() {
    if (!engine.map) return;
    popovers.updateRankingUI();
    if (diplomacyUI) diplomacyUI.sync();
    if (engine.state !== 'PLAYING' || !engine.player) return;

    const p = engine.player;
    dom.timerReadout.textContent = formatClock(engine.elapsedSeconds);
    dom.dockTroops.textContent = formatTroops(p.troops);
    dom.dockCap.textContent = `/ ${formatTroops(p.maxTroops)}`;

    const pct = engine.map.totalPassableLand > 0 ? (p.tileCount / engine.map.totalPassableLand) * 100 : 0;
    dom.dockTerritory.textContent = `${pct.toFixed(1)}%`;

    const ratioPct = Math.round(engine.attackRatio * 100);
    const sendPreview = Math.floor(p.troops * engine.attackRatio);
    dom.dockRatioText.textContent = `${ratioPct}% · ${formatTroops(sendPreview)}`;

    const capRatio = p.maxTroops > 0 ? p.troops / p.maxTroops : 0;
    const inSweetSpot = capRatio >= 0.3 && capRatio <= 0.65 && p.troops < p.maxTroops;
    const activeCount = Math.max(1, Math.min(5, Math.round(p.growthEfficiency * 5)));

    dom.growthSegments.forEach((seg, idx) => {
      seg.classList.remove('is-blue', 'is-amber');
      if (idx < activeCount && p.troops < p.maxTroops && p.alive) {
        seg.classList.add(inSweetSpot ? 'is-amber' : 'is-blue');
      }
    });

    if (app.hoverTile) renderInspectorForTile(app.hoverTile);
  }

  function showOutcome(outcome) {
    const isWin = outcome === 'victory';
    dom.outcomeTitle.textContent = isWin ? 'Victoire' : 'Défaite';
    dom.btnOutcomeContinue.textContent = isWin ? 'Continuer' : 'Observer';

    const pct =
      engine.map && engine.map.totalPassableLand > 0
        ? (engine.player.tileCount / engine.map.totalPassableLand) * 100
        : 0;
    const elim = engine.eliminatedByPlayer;
    const elimLabel = elim > 1 ? `${elim} annexions` : `${elim} annexion`;
    dom.outcomeSummary.textContent = `${formatClock(engine.elapsedSeconds)} · ${pct.toFixed(1)}% du territoire · ${elimLabel}`;
    dom.hudDock.classList.add('is-hidden');
    if (matchLog) matchLog.setVisible(false);
    dom.outcomeOverlay.classList.remove('is-hidden');
  }

  function centerCameraOnPlayer() {
    if (engine.player && engine.player.alive && engine.player.tileCount > 0) {
      camera.flyTo(engine.player.labelX, engine.player.labelY, Math.max(camera.zoom, 2.6), 0.52);
    } else if (engine.map) {
      camera.fitMap(engine.map.width, engine.map.height, app.viewport.width, app.viewport.height, false, false, 0.65);
    }
  }

  dom.btnPause.addEventListener('click', () => {
    engine.paused = !engine.paused;
    syncUIState();
  });

  dom.btnSpeed.addEventListener('click', () => {
    const idx = SPEED_STEPS.indexOf(engine.speed);
    engine.speed = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    syncUIState();
  });

  dom.viewToggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.setViewMode(btn.dataset.view);
      renderer.updateTerritoryOverlay(engine);
      syncUIState();
    });
  });

  dom.attackSlider.addEventListener('input', () => {
    engine.attackRatio = Number(dom.attackSlider.value) / 100;
    updateHudMetrics();
  });

  dom.btnCenter.addEventListener('click', centerCameraOnPlayer);
  dom.btnNewMap.addEventListener('click', onStartNewSpawnMap);
  dom.btnOutcomeNew.addEventListener('click', onStartNewSpawnMap);

  dom.btnOutcomeContinue.addEventListener('click', () => {
    engine.outcomeDismissed = true;
    dom.outcomeOverlay.classList.add('is-hidden');
    if (engine.state === 'PLAYING') {
      dom.hudDock.classList.remove('is-hidden');
      if (matchLog) matchLog.setVisible(true);
    }
  });

  dom.btnOutcomeHome.addEventListener('click', () => {
    dom.outcomeOverlay.classList.add('is-hidden');
    onReturnToMenu();
  });

  return {
    syncUIState,
    updateCanvasCursor,
    updateTerrainInspector,
    updateHudMetrics,
    showOutcome,
    centerCameraOnPlayer,
  };
}

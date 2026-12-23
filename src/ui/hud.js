/**
 * Rôle : Synchronisation du HUD en partie, inspecteur contextuel (unités, en-tête du territoire, ligne propre à la vue via tile-readout) et contrôles de dock.
 * Exports : createHudController.
 * Dépendances : src/config/constants.js, src/config/seasons.js, src/config/terrain.js, src/core/format.js, src/game/intel.js, src/game/seasons.js, src/ui/screen-mode.js, src/ui/tile-readout.js.
 */

import { ATTACK_RATIO_MAX, ATTACK_RATIO_MIN, ATTACK_RATIO_STEP, SPEED_STEPS } from '../config/constants.js';
import { SEASONS } from '../config/seasons.js';
import { getClimateColor, getTerrainMeta } from '../config/terrain.js';
import { formatClock, formatTroops } from '../core/format.js';
import { troopsLabel } from '../game/intel.js';
import { computeSeasonState } from '../game/seasons.js';
import { isCompactScreen } from './screen-mode.js';
import { describeFreeTile, describeOwnedTile } from './tile-readout.js';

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
      if (p.founded) text = `${isCompact ? 'En attente' : 'En attente des autres joueurs'} · ${p.ready} / ${p.total}`;
      text += ` · ${Math.ceil(p.remaining)} s`;
    }
    const label = dom.spawnPrompt.firstElementChild;
    if (label.textContent !== text) label.textContent = text;
  }

  // À plusieurs : coupure, reprise en cours ou calcul différent des autres joueurs
  function syncLinkStatus() {
    const { shared } = engine;
    let text = '';
    if (shared?.trouble === 'cut') text = 'Connexion perdue, nouvel essai…';
    else if (shared?.isReplaying) text = `Reprise de la partie · ${Math.floor(shared.replayProgress * 100)} %`;
    else if (shared?.trouble === 'astray') text = 'Votre partie s’écarte de celle des autres joueurs';
    dom.linkStatus.hidden = text === '';
    if (dom.linkStatus.textContent !== text) dom.linkStatus.textContent = text;
  }

  function syncUIState() {
    const inMenu = engine.state === 'MENU';
    dom.menuOverlay.classList.toggle('is-hidden', !inMenu);
    // L'écran de fin efface le HUD comme le menu : il revient avec l'animation du lancement
    dom.gameHud.classList.toggle('is-hidden', inMenu || app.outcomeOpen);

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

  // Une info par bloc, séparés par l'espacement seul (aucun signe), réécrits seulement s'ils changent
  let lastStatsKey = '';
  function setInspectorStats(parts) {
    const items = parts.filter(Boolean);
    const key = items.join('\n');
    dom.inspectorStats.classList.toggle('is-hidden', items.length === 0);
    if (key === lastStatsKey) return;
    lastStatsKey = key;
    dom.inspectorStats.replaceChildren(
      ...items.map((text) => {
        const span = document.createElement('span');
        span.className = 'inspector-stat';
        span.textContent = text;
        return span;
      })
    );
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
          if (hoveredShip.icebound) parts.push('pris dans les glaces');
          else if (hoveredShip.returning) parts.push('retour au port');
          else if (targetEnt) parts.push(`vers ${targetEnt.name}`);
        }
        dom.inspectorSwatch.style.background = hoveredShip.palette.hex;
        dom.inspectorName.textContent = hoveredShip.ownerName;
        setInspectorStats(parts);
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
        if (isFriendly) parts.push(hoveredAid.returning ? `retour vers ${hoveredAid.fromName}` : `vers ${hoveredAid.toName}`);
        dom.inspectorSwatch.style.background = hoveredAid.palette.hex;
        dom.inspectorName.textContent = hoveredAid.fromName;
        setInspectorStats(parts);
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
      // Émissaire : seul l'envoyeur est révélé, jamais la destination ; le joueur voit l'escorte des siens (et ses espions).
      const hoveredEnvoy = engine.getEmissaryAt(world.x, world.y, 3.6);
      if (hoveredEnvoy) {
        const isSpy = hoveredEnvoy.kind === 'spy';
        const envoyParts = [isSpy ? 'Espion' : 'Émissaire'];
        if (playerId !== 0 && hoveredEnvoy.fromId === playerId) {
          const men = formatTroops(hoveredEnvoy.troops);
          envoyParts.push(isSpy ? `${men} hommes` : `escorte ${men}`);
        }
        if (hoveredEnvoy.returning) envoyParts.push('Retour');
        dom.inspectorSwatch.style.background = hoveredEnvoy.palette.hex;
        dom.inspectorName.textContent = hoveredEnvoy.fromName;
        setInspectorStats(envoyParts);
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
      const parts = [troopsLabel(engine.world, ownerEnt)];
      if (engine.state === 'PLAYING' && ownerEnt.type !== 'bot') {
        if (ownerEnt.isPlayer) {
          const tRem = engine.getTraitorRemaining(ownerEnt.id);
          if (tRem > 0) parts.push(`Traître ${Math.ceil(tRem)}s`);
        } else {
          const dip = engine.inspectDiplomacyTarget(ownerEnt.id);
          if (dip.eligible) {
            if (dip.allied) parts.push(Number.isFinite(dip.allianceRemaining) ? `Allié ${formatClock(dip.allianceRemaining)}` : 'Allié');
            else if (dip.truceRemaining > 0) parts.push(`Trêve ${Math.ceil(dip.truceRemaining)}s`);
            else parts.push(dip.attitudeLabel);
            if (dip.betrayalMarkKind === 'betrayal') parts.push('Vous a trahi');
            else if (dip.betrayalMarkKind === 'conflict') parts.push('Alliance rompue');
            else if (dip.targetIsTraitor) parts.push('Traître');
          }
        }
      }
      parts.push(...describeOwnedTile(engine, ownerEnt, idx, meta));
      setInspectorStats(parts);
    } else {
      const climateView = engine.viewMode === 'climate';
      const freeLand = engine.viewMode === 'political' && meta.passable;
      const line = describeFreeTile(engine, idx, meta);
      dom.inspectorSwatch.style.background = climateView ? `rgb(${getClimateColor(meta.id).join(',')})` : meta.swatch;
      dom.inspectorName.textContent = freeLand ? 'Terres libres' : meta.name;
      setInspectorStats(line);
    }

    dom.terrainInspector.classList.add('is-visible');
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
    renderInspectorForTile(world);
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
    dom.seasonReadout.style.setProperty('--season-progress', season.progress.toFixed(3));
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

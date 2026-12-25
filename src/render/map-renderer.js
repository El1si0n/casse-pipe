/**
 * Rôle : Orchestrateur Canvas 2D gérant les calques hors écran, transition de brume, spawn organique et rendu principal.
 * Exports : MapRenderer.
 * Dépendances : map/atlas-service.js, terrain-layers.js, fog-transition.js, pixel-overlays.js, diplomacy-overlay.js, political-marks.js, spawn-reveal.js, season-overlay.js, fog-of-war.js, old-map.js, country-labels.js, label-fonts.js, hud-canvas.js, rival-flags.js, frontline-pills.js, climate-overlay.js.
 */

import { AtlasService } from '../map/atlas-service.js';
import { AllyHighlightLayer } from './diplomacy-overlay.js';
import { FogOfWar } from './fog-of-war.js';
import { FogTransitionFX } from './fog-transition.js';
import { OldMap } from './old-map.js';
import { renderFrontlineReadouts } from './frontline-pills.js';
import { renderContextReticle, renderSpawnPreview, renderSurveyZone } from './hud-canvas.js';
import { createUnitTrace, paintTerritoryOverlay, paintUnitOverlay } from './pixel-overlays.js';
import { RivalFlags } from './rival-flags.js';
import { SeasonOverlay } from './season-overlay.js';
import { SpawnRevealFX } from './spawn-reveal.js';
import { ClimateOverlay } from './climate-overlay.js';
import { renderLabels } from './country-labels.js';
import { loadLabelFonts } from './label-fonts.js';
import { BASE_LAYERS, baseLayerKey, uploadBaseLayer } from './terrain-layers.js';
import { politicalMarksKey } from './political-marks.js';

export class MapRenderer {
  constructor() {
    this.map = null;
    // Un canvas de fond par vue (Paysage, Politique, Géographie) ; la carte ne change que sous une brume couvrante
    this.baseCanvases = {};
    this._layerUploaded = {};
    for (const layer of BASE_LAYERS) {
      this.baseCanvases[layer] = document.createElement('canvas');
      this._layerUploaded[layer] = false;
    }

    this.territoryCanvas = document.createElement('canvas');
    this.territoryCtx = this.territoryCanvas.getContext('2d');
    this.territoryImageData = null;
    this.territoryU32 = null;

    this.unitCanvas = document.createElement('canvas');
    this.unitCtx = this.unitCanvas.getContext('2d');
    this.unitImageData = null;
    this.unitU32 = null;
    this._unitTrace = createUnitTrace();
    this._overlaysReady = false;
    this.frontPosCache = new Map();
    this.frontPillHits = [];
    this.allyHighlight = new AllyHighlightLayer();
    this.spawnReveal = new SpawnRevealFX();
    this.rivalFlags = new RivalFlags();
    this.seasonOverlay = new SeasonOverlay();
    this.climateOverlay = new ClimateOverlay();
    this.fogOfWar = new FogOfWar();
    this.oldMap = new OldMap();
    this.atlas = new AtlasService();
    this.fogTransition = new FogTransitionFX();
    this._politicalKey = '';
    this._politicalCheckAt = 0;
    loadLabelFonts();
  }

  beginMapLoading(sizeKey) {
    this.fogTransition.beginLoading(sizeKey);
  }

  /** Applique une carte générée seulement quand le banc de brume couvre tout l'écran. */
  whenFogCovers(apply) {
    this.fogTransition.runWhenCovered(apply);
  }

  _ensureCanvasSize(canvas, width, height) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  _ensureBaseCanvas(layer) {
    if (!this.map) return null;
    const key = BASE_LAYERS.includes(layer) ? layer : 'landscape';
    const bitmap = this.map[`${key}Bitmap`];
    if (bitmap) return bitmap;

    const canvas = this.baseCanvases[key];
    if (!this._layerUploaded[key]) {
      this._ensureCanvasSize(canvas, this.map.width, this.map.height);
      uploadBaseLayer(this.map, key, canvas);
      this._layerUploaded[key] = true;
    }
    return canvas;
  }

  _disposeMapBitmaps(oldMap) {
    if (!oldMap) return;
    for (const bmp of [oldMap.landscapeBitmap, oldMap.politicalBitmap]) {
      if (bmp && typeof bmp.close === 'function') {
        bmp.close();
      }
    }
  }

  _ensureGameplayOverlays() {
    if (this._overlaysReady || !this.map) return;
    const { width, height } = this.map;

    if (this.territoryCanvas.width !== width || this.territoryCanvas.height !== height || !this.territoryImageData) {
      this.territoryCanvas.width = width;
      this.territoryCanvas.height = height;
      this.territoryImageData = this.territoryCtx.createImageData(width, height);
      this.territoryU32 = new Uint32Array(this.territoryImageData.data.buffer);
    } else {
      this.territoryU32.fill(0);
    }

    if (this.unitCanvas.width !== width || this.unitCanvas.height !== height || !this.unitImageData) {
      this.unitCanvas.width = width;
      this.unitCanvas.height = height;
      this.unitImageData = this.unitCtx.createImageData(width, height);
      this.unitU32 = new Uint32Array(this.unitImageData.data.buffer);
    } else {
      this.unitU32.fill(0);
      this.unitCtx.clearRect(0, 0, width, height);
    }

    this._unitTrace = createUnitTrace();
    if (this.allyHighlight.width !== width || this.allyHighlight.height !== height) {
      this.allyHighlight.resize(width, height);
    } else {
      this.allyHighlight.clear();
      this.allyHighlight.invalidate();
    }
    this._overlaysReady = true;
  }

  setMap(mapData, layer = 'landscape') {
    const prevMap = this.map;
    this.map = mapData;
    this.frontPosCache.clear();
    this.frontPillHits.length = 0;

    for (const key of BASE_LAYERS) this._layerUploaded[key] = false;

    this._disposeMapBitmaps(prevMap);
    this._overlaysReady = false;
    this.spawnReveal.reset();

    this._ensureBaseCanvas(layer);
    this.fogTransition.onMapReady();
  }

  /** Prépare les calques de la partie pendant les temps morts : calques de jeu et neige, lectures de l'Atlas une fois la partie ouverte. */
  prepareAhead(engine, budgetMs) {
    if (!this.map) return;
    if (!this._overlaysReady) {
      this._ensureGameplayOverlays();
      return;
    }
    if (engine.state !== 'MENU') this.atlas.prepare(this.map);
    this.seasonOverlay.prepare(this.map, engine.rules.seaIce && this.map.ice, budgetMs);
  }

  /** Pastille de front sous le point d'écran (x, y), ou null. */
  // slack : marge (px) autour de la pastille, pour un doigt
  getFrontPillAt(x, y, slack = 0) {
    for (let i = this.frontPillHits.length - 1; i >= 0; i--) {
      const h = this.frontPillHits[i];
      if (x >= h.x - slack && x <= h.x + h.w + slack && y >= h.y - slack && y <= h.y + h.h + slack) return h;
    }
    return null;
  }

  triggerSpawnReveal(engine) {
    this._ensureGameplayOverlays();
    this.spawnReveal.start(
      this.map,
      engine,
      this.territoryCtx,
      this.territoryImageData,
      this.territoryU32
    );
  }

  resetLaunchFx() {
    this.spawnReveal.reset();
  }

  updateTerritoryOverlay(engine) {
    this._ensureGameplayOverlays();
    this._paintTerritories(engine, null);
  }

  // Repeinte depuis la boucle : limitée aux blocs marqués quand la simulation le permet.
  refreshTerritoryOverlay(engine) {
    const fresh = !this._overlaysReady;
    this._ensureGameplayOverlays();
    this._paintTerritories(engine, fresh ? null : engine.getTerritoryDirtyRegion());
  }

  _paintTerritories(engine, region) {
    paintTerritoryOverlay(
      this.map,
      engine,
      this.territoryCtx,
      this.territoryImageData,
      this.territoryU32,
      region
    );
    this.allyHighlight.invalidate();
    this.spawnReveal.refreshCapturedColors(this.map, engine, this.territoryU32);
  }

  // Vue Politique : fin de trêve ou de statut de traître sans changement de frontière, repeinte complète au besoin
  _syncPoliticalMarks(engine, now) {
    if (now - this._politicalCheckAt < 300) return;
    this._politicalCheckAt = now;
    const key = politicalMarksKey(engine);
    if (key === this._politicalKey) return;
    this._politicalKey = key;
    this._paintTerritories(engine, null);
  }

  _drawWorldOverlays(ctx, viewWidth, viewHeight, camera, engine, hoverTile, focusEntityId, now) {
    if (engine.state === 'MENU') {
      this.oldMap.draw(ctx, viewWidth, viewHeight, camera, engine, now);
      return;
    }
    this._ensureGameplayOverlays();
    ctx.save();
    ctx.translate(
      viewWidth * 0.5 - camera.x * camera.zoom,
      viewHeight * 0.5 - camera.y * camera.zoom
    );
    ctx.scale(camera.zoom, camera.zoom);
    ctx.imageSmoothingEnabled = camera.zoom < 1.8;

    // Neige, glaces et terres détrempées de la mousson, sous les couleurs des nations : dès le choix de la capitale,
    // pour que chacun sache dans quelle saison il s'installe
    const platesLens = engine.viewMode === 'climate' && engine.climateLens === 'plates';
    if (!platesLens) this.seasonOverlay.draw(ctx, this.map, engine);
    // Atlas : vents et courants ou mouvement des plaques selon la lecture, sous les couleurs des nations
    this.climateOverlay.draw(ctx, this.map, engine, camera, viewWidth, viewHeight);
    ctx.drawImage(this.territoryCanvas, 0, 0);

    if (engine.state === 'PLAYING') {
      this.allyHighlight.draw(ctx, engine, hoverTile, focusEntityId);
      paintUnitOverlay(
        this.map,
        engine.ships,
        engine.contingents,
        engine.emissaries,
        this.unitCtx,
        this.unitImageData,
        this.unitU32,
        this._unitTrace,
        engine.elapsedSeconds
      );
      if (this._unitTrace.pixels.length > 0) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.unitCanvas, 0, 0);
      }
    }

    ctx.restore();
    this.oldMap.draw(ctx, viewWidth, viewHeight, camera, engine, now);
    this.fogOfWar.draw(ctx, viewWidth, viewHeight, camera, engine, now);
  }

  render(
    ctx,
    viewWidth,
    viewHeight,
    dpr,
    camera,
    engine,
    hoverTile,
    contextMarker = null,
    focusEntityId = 0,
    now = performance.now(),
    pillHold = null,
    surveyPreview = null
  ) {
    const isPolitical = engine.viewMode === 'political';

    this.fogTransition.flushPending();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (isPolitical && engine.state === 'PLAYING' && this._overlaysReady) this._syncPoliticalMarks(engine, now);

    if (!this.map) {
      this.fogTransition.stepAndRender(ctx, viewWidth, viewHeight, camera, null, isPolitical, now);
      return;
    }

    const revealAlphas = this.spawnReveal.active
      ? this.spawnReveal.step(engine, this.territoryCtx, this.territoryImageData, this.territoryU32, now)
      : null;

    const baseCanvas = this._ensureBaseCanvas(baseLayerKey(engine.viewMode, engine.climateLens));
    const drawExtras = () => this._drawWorldOverlays(ctx, viewWidth, viewHeight, camera, engine, hoverTile, focusEntityId, now);

    const handled = this.fogTransition.stepAndRender(
      ctx,
      viewWidth,
      viewHeight,
      camera,
      baseCanvas,
      isPolitical,
      now,
      drawExtras
    );

    if (!handled) {
      ctx.fillStyle = isPolitical ? '#0e1520' : '#172940';
      ctx.fillRect(0, 0, viewWidth, viewHeight);

      ctx.save();
      ctx.translate(
        viewWidth * 0.5 - camera.x * camera.zoom,
        viewHeight * 0.5 - camera.y * camera.zoom
      );
      ctx.scale(camera.zoom, camera.zoom);
      ctx.imageSmoothingEnabled = camera.zoom < 1.8;
      ctx.drawImage(baseCanvas, 0, 0);
      ctx.restore();

      drawExtras();
    }

    if (engine.state !== 'MENU') {
      const clipX = this.fogTransition.active ? this.fogTransition.revealClipX : viewWidth;
      if (clipX > 2) {
        ctx.save();
        if (this.fogTransition.active) {
          ctx.beginPath();
          ctx.rect(0, 0, clipX, viewHeight);
          ctx.clip();
        }
        renderLabels(ctx, viewWidth, viewHeight, camera, engine, revealAlphas);
        if (engine.state === 'SPAWN') {
          // Dans le brouillard, chacun choisit sans savoir où vont les autres
          if (engine.isMultiplayer && !engine.fog) this.rivalFlags.draw(ctx, viewWidth, viewHeight, camera, engine);
          if (hoverTile) renderSpawnPreview(ctx, viewWidth, viewHeight, camera, engine, hoverTile);
        } else if (engine.state === 'PLAYING') {
          if (surveyPreview) renderSurveyZone(ctx, viewWidth, viewHeight, camera, surveyPreview);
          // Une seule croix : le but de l'expédition survolée, sinon la côte visée par un bateau
          const marker = surveyPreview || contextMarker;
          if (marker) renderContextReticle(ctx, viewWidth, viewHeight, camera, marker);
          renderFrontlineReadouts(
            ctx,
            viewWidth,
            viewHeight,
            camera,
            engine,
            this.frontPosCache,
            this.frontPillHits,
            pillHold
          );
        }
        ctx.restore();
      }
    }
  }
}

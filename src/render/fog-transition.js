/**
 * Rôle : Bancs de nuages liés à la génération : vitesse variable (entrée vive, attente lente, sortie accélérée), longueur calée sur la durée prévue, sans jamais s'arrêter.
 * Exports : FogTransitionFX.
 * Dépendances : fog-textures.js.
 */

import { CLOUD_LAYOUTS, drawCloudLayers, fillSwirlingCloudCore, getFogAssets } from './fog-textures.js';

// Vitesse de référence : temps pour que le front traverse l'écran à 1x.
const CROSS_TIME = 1.5;
// Multiplicateurs de vitesse : entrée vive qui s'adoucit en couvrant, attente lente, hâte quand la carte est prête, sortie accélérée.
const ENTRY_FAST = 1.75;
const ENTRY_SLOW = 0.85;
const WAIT_SPEED = 0.22;
const HURRY_SPEED = 1.5;
const EXIT_SPEED = 2.4;
// Durée de génération supposée avant la première mesure (ms) et marge de sécurité sur la prévision.
const DEFAULT_GEN_MS = 1500;
const PREDICT_MARGIN = 1.1;

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Sans aucune image pendant ce temps, l'onglet est tenu pour invisible
const NO_FRAME_MS = 1000;

export class FogTransitionFX {
  constructor() {
    this.waitingForMap = true;
    this._banks = [];
    this._spawn = 'boot';
    this._flowX = 0;
    this._speedK = 1;
    this._covered = true;
    this._pendingApply = null;
    this._lastTime = null;
    this._bootAt = performance.now();
    this._justReady = false;
    this._lastRevealX = 0;
    this._layoutIdx = Math.floor(Math.random() * CLOUD_LAYOUTS.length);
    this._genKey = 'default';
    this._genStart = null;
    this._genPredict = new Map();

    this._cloudCanvas = document.createElement('canvas');
    this._cloudCtx = this._cloudCanvas.getContext('2d');
    this._pattern = null;
  }

  get active() {
    return this._banks.length > 0 || this._spawn !== null || this.waitingForMap || Boolean(this._pendingApply);
  }

  get revealClipX() {
    return this._lastRevealX;
  }

  _pickNextLayout() {
    const count = CLOUD_LAYOUTS.length;
    if (count <= 1) return this._layoutIdx;
    let next = Math.floor(Math.random() * (count - 1));
    if (next >= this._layoutIdx) next++;
    this._layoutIdx = next;
    return next;
  }

  /** Banc le plus récent dont la carte n'a pas encore été appliquée (il couvre ou va couvrir l'écran). */
  _coveringBank() {
    const last = this._banks[this._banks.length - 1];
    return last && !last.released ? last : null;
  }

  /** Nouvelle carte demandée (clé = taille de carte) : le banc en cours garde la main, sinon un nouveau banc entre. */
  beginLoading(key = 'default') {
    this.waitingForMap = true;
    this._genKey = key;
    this._genStart = performance.now();
    this._pendingApply = null;
    if (!this._coveringBank() && this._spawn === null) {
      this._spawn = 'enter';
    }
  }

  /** Différée jusqu'à ce qu'un banc couvre tout l'écran : la carte n'apparaît jamais à découvert. */
  runWhenCovered(apply) {
    if (this._genStart !== null) {
      const took = performance.now() - this._genStart;
      const prev = this._genPredict.get(this._genKey);
      this._genPredict.set(this._genKey, prev === undefined ? took : prev * 0.4 + took * 0.6);
      this._genStart = null;
    }
    this._pendingApply = apply;
    if (!this.active) this._applyNow();
    else this._watchFrames(apply);
  }

  // Onglet en arrière-plan : aucune image ne fait avancer la brume et personne ne regarde, la carte s'applique sans l'attendre
  _watchFrames(apply) {
    const frame = this._lastTime;
    setTimeout(() => {
      if (this._pendingApply !== apply) return;
      if (this._lastTime === frame) this._applyNow();
      else this._watchFrames(apply);
    }, NO_FRAME_MS);
  }

  // Le banc qui couvrait l'écran est libéré avec la carte, même appliquée sans image : sinon il resterait posé pour toujours
  _applyNow() {
    const apply = this._pendingApply;
    this._pendingApply = null;
    this._spawn = null;
    const cover = this._coveringBank();
    if (cover) cover.released = true;
    if (apply) apply();
  }

  flushPending() {
    if (!this._pendingApply || !this._covered) return;
    this._applyNow();
  }

  onMapReady() {
    this.waitingForMap = false;
    this._justReady = true;
  }

  _getPattern(ctx) {
    if (!this._pattern) {
      this._pattern = ctx.createPattern(getFogAssets().coreTile, 'repeat');
    }
    return this._pattern;
  }

  _prepareCloudCanvas(viewW, viewH) {
    const scale = Math.min(0.5, 960 / Math.max(1, viewW), 540 / Math.max(1, viewH));
    const cw = Math.max(64, Math.round(viewW * scale));
    const ch = Math.max(64, Math.round(viewH * scale));
    if (this._cloudCanvas.width !== cw || this._cloudCanvas.height !== ch) {
      this._cloudCanvas.width = cw;
      this._cloudCanvas.height = ch;
      this._pattern = null;
    }
    const cctx = this._cloudCtx;
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, cw, ch);
    cctx.setTransform(cw / viewW, 0, 0, ch / viewH, 0, 0);
    return cctx;
  }

  _drawWorldCanvas(ctx, viewW, viewH, camera, canvas) {
    ctx.save();
    ctx.translate(viewW * 0.5 - camera.x * camera.zoom, viewH * 0.5 - camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.imageSmoothingEnabled = camera.zoom < 1.8;
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  }

  /**
   * Géométrie dépendant de la vue : portée des panaches avant (leadReach) et arrière (trailReach),
   * position de retenue de l'arrière (assez loin pour que l'arrêt soit invisible) et bornes de longueur d'un banc.
   */
  _geometry(viewW, viewH) {
    const edgeW = Math.max(220, viewW * 0.28);
    const leadReach = edgeW * 0.96 + viewH * 0.46;
    const trailReach = edgeW * 0.4 + viewH * 0.95 + 120;
    const holdB = -trailReach;
    return {
      edgeW,
      leadReach,
      holdB,
      minLen: viewW + edgeW * 0.4,
      maxLen: viewW - holdB + edgeW * 0.4,
      exitX: viewW + edgeW * 1.8 + viewH * 0.95 + 120,
      speed: (viewW + leadReach) / CROSS_TIME,
    };
  }

  _spawnBank(g, viewW) {
    const layoutIdx = this._pickNextLayout();
    if (this._spawn === 'boot') {
      this._banks.push({ F: viewW + g.edgeW * 0.5, B: g.holdB, released: false, layoutIdx });
    } else {
      // Longueur pile poil : de quoi couvrir l'écran plus la distance parcourue à vitesse d'attente
      // pendant le reste prévu de la génération ; au-delà, l'arrière se retient hors champ.
      const predictMs = this._genPredict.get(this._genKey) ?? DEFAULT_GEN_MS;
      const entryS = (viewW + g.leadReach) / (g.speed * (ENTRY_FAST + ENTRY_SLOW) * 0.5);
      const waitS = Math.max(0, (predictMs * PREDICT_MARGIN) / 1000 - entryS);
      const len = Math.min(g.maxLen, g.minLen + waitS * g.speed * WAIT_SPEED);
      const F = -g.leadReach;
      this._banks.push({ F, B: F - len, released: false, layoutIdx });
    }
    this._spawn = null;
  }

  /** Multiplicateur de vitesse visé et réactivité, selon l'avancement du banc et l'état de la carte. */
  _speedTarget(covering, noMapYet, g, viewW) {
    if (!covering) return [EXIT_SPEED, 3.0];
    if (!noMapYet) return [HURRY_SPEED, 4.0];
    if (covering.F < viewW) {
      return [ENTRY_FAST + (ENTRY_SLOW - ENTRY_FAST) * smoothstep(-g.leadReach, viewW, covering.F), 5.0];
    }
    return [WAIT_SPEED, 2.5];
  }

  _advance(dt, g, viewW) {
    if (this._spawn) this._spawnBank(g, viewW);
    const covering = this._coveringBank();
    const noMapYet = this.waitingForMap && !this._pendingApply;
    const [target, ease] = this._speedTarget(covering, noMapYet, g, viewW);
    this._speedK += (target - this._speedK) * (1 - Math.exp(-ease * dt));
    const step = g.speed * this._speedK * dt;
    this._flowX += step;

    // Banc rigide ; si la carte manque encore, l'arrière se retient hors champ, ou à défaut freine en douceur avant le bord.
    for (const bank of this._banks) {
      bank.F += step;
      if (bank !== covering) {
        bank.B += step;
      } else if (!noMapYet) {
        bank.B = Math.min(bank.B + step, 0);
      } else if (bank.B <= g.holdB) {
        bank.B = Math.min(bank.B + step, g.holdB);
      } else {
        const room = Math.max(0, -g.edgeW * 0.15 - bank.B);
        bank.B += Math.min(step, room * (1 - Math.exp(-3 * dt)));
      }
    }
    this._banks = this._banks.filter((bank) => bank.B < g.exitX);
    const cover = this._coveringBank();
    this._covered = Boolean(cover && cover.B <= 0 && cover.F >= viewW) || (this._banks.length === 0 && !this._lastMap);
  }

  stepAndRender(ctx, viewW, viewH, camera, baseCanvas, isPolitical, now, drawWorldExtras = null) {
    let dt = this._lastTime === null ? 1 / 60 : Math.min(0.033, Math.max(0, (now - this._lastTime) * 0.001));
    if (this._justReady) {
      dt = Math.min(dt, 0.016);
      this._justReady = false;
    }
    this._lastTime = now;
    this._lastMap = baseCanvas;

    if (!this.active) {
      this._lastRevealX = viewW;
      return false;
    }

    const timeSec = now * 0.001;
    const g = this._geometry(viewW, viewH);
    this._advance(dt, g, viewW);

    if (!this.active) {
      this._lastRevealX = viewW;
      return false;
    }

    // Carte courante dessinée sous les bancs : elle ne change que lorsqu'un banc couvre tout l'écran.
    ctx.fillStyle = isPolitical ? '#0e1520' : '#172940';
    ctx.fillRect(0, 0, viewW, viewH);
    if (baseCanvas) {
      this._drawWorldCanvas(ctx, viewW, viewH, camera, baseCanvas);
      if (drawWorldExtras) drawWorldExtras();
    }

    let revealX = viewW;
    const cctx = this._prepareCloudCanvas(viewW, viewH);
    const detailAlpha = Math.min(1, 0.55 + (now - this._bootAt) / 220);
    for (const bank of this._banks) {
      if (bank.F < -g.leadReach - 20 || bank.B > viewW + g.edgeW * 2 + viewH) continue;
      revealX = Math.min(revealX, Math.max(0, bank.B - g.edgeW * 0.3));
      const visL = Math.max(0, bank.B);
      const visR = Math.min(viewW, bank.F);
      if (visR > visL) {
        fillSwirlingCloudCore(cctx, this._getPattern(cctx), visL, 0, visR - visL, viewH, this._flowX, timeSec, detailAlpha);
      }
      const motionT = 0.5 + (bank.F - viewW) / (viewW * 4);
      drawCloudLayers(cctx, bank.layoutIdx, bank.B, bank.F, g.edgeW, viewW, viewH, timeSec, motionT, detailAlpha);
    }
    this._lastRevealX = baseCanvas ? revealX : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this._cloudCanvas, 0, 0, viewW, viewH);
    ctx.restore();
    return true;
  }
}

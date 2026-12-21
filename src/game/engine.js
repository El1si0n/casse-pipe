/**
 * Rôle : Façade coordinatrice GameEngine orchestrant la simulation à 15 ticks/s sur GameState (dont vue et lecture de l'Atlas affichées).
 * Exports : GameEngine.
 * Dépendances : constants, state/*, world-setup, labels, player-fronts, player-alerts, match-report, orders, enclaves, combat*, diplomacy*, emissaries, emissary-transit, truces, contingent-fate, naval-*, ships, seasons, sea-ice, ai.
 */

import { TICK_STEP } from '../config/constants.js';
import {
  areAllied, getActiveBetrayalTruceIds, getAllyIds, getPendingDiplomacyOffers,
  getPlayerBetrayalMark, getTraitorRemaining, getTruceRemaining,
} from '../state/diplomacy-store.js';
import { cleanStaleAlerts, recomputeEntityStats } from '../state/entity-store.js';
import { GameState } from '../state/game-state.js';
import { normalizeRules } from '../state/match-rules.js';
import { AIController } from './ai.js';
import { decayFrontHeat, resolveFrontlineClashes } from './combat-clash.js';
import { advanceAllWaves } from './combat.js';
import { getContingentAt, inspectReinforceTarget, sendContingent, updateContingents } from './diplomacy-aid.js';
import { inspectDiplomacyTarget, listExpiringPlayerAlliances, updateDiplomacy } from './diplomacy-events.js';
import { betrayAlliance, isActivelyAtWar, respondToDiplomacyOffer } from './diplomacy.js';
import { getEmissaryAt, proposeAlliance, proposeTruce } from './emissaries.js';
import { toggleEmissaryCourse, updateEmissaries } from './emissary-transit.js';
import { toggleContingentCourse } from './contingent-fate.js';
import { checkMatchOutcome } from './enclaves.js';
import { refreshDirtyLabels } from './labels.js';
import { toggleShipCourse } from './naval-arrival.js';
import { NavalNavigator } from './naval-pathfinder.js';
import { buildMatchReport, sampleMatchRecord } from './match-report.js';
import { cancelPlayerWave, launchPlayerExpansion } from './orders.js';
import { respondToTruceOffer } from './truces.js';
import { updatePlayerAlerts } from './player-alerts.js';
import { getPlayerFronts } from './player-fronts.js';
import { updateSeason } from './seasons.js';
import { resetSeaIce, updateSeaIce } from './sea-ice.js';
import { getShipAt, inspectNavalTarget, launchNavalInvasion, updateShips } from './ships.js';
import { isValidSpawnTile, populateWorldFactions, spawnPlayerAt, spawnPlayerAtRandom } from './world-setup.js';

const CLIMATE_LENSES = ['biomes', 'altitude', 'temperature', 'moisture', 'winds', 'plates'];

export class GameEngine {
  constructor() {
    this.world = new GameState();
    this.ai = new AIController();
    this._onToast = null;
    this._onOutcome = null;
    this._toastFn = (msg, opts) => this.toast(msg, opts);
  }

  get state() { return this.world.state; }
  set state(v) { this.world.state = v; }
  get viewMode() { return this.world.viewMode; }
  set viewMode(v) { this.world.viewMode = v; }
  get climateLens() { return this.world.climateLens; }
  get difficulty() { return this.world.difficulty; }
  get sizeKey() { return this.world.sizeKey; }
  set sizeKey(v) { this.world.sizeKey = v; }
  get rules() { return this.world.rules; }
  set rules(v) { this.world.rules = normalizeRules(v); }
  get map() { return this.world.map; }
  get ownerGrid() { return this.world.ownerGrid; }
  get frontHeat() { return this.world.frontHeat; }
  get clashGrid() { return this.world.clashGrid; }
  get entities() { return this.world.entities; }
  get player() { return this.world.player; }
  get leaderId() { return this.world.leaderId; }
  get paused() { return this.world.paused; }
  set paused(v) { this.world.paused = v; }
  get speed() { return this.world.speed; }
  set speed(v) { this.world.speed = v; }
  get elapsedSeconds() { return this.world.elapsedSeconds; }
  get season() { return this.world.season; }
  get attackRatio() { return this.world.attackRatio; }
  set attackRatio(v) { this.world.attackRatio = v; }
  get matchOutcome() { return this.world.matchOutcome; }
  get outcomeDismissed() { return this.world.outcomeDismissed; }
  set outcomeDismissed(v) { this.world.outcomeDismissed = v; }
  get eliminatedByPlayer() { return this.world.eliminatedByPlayer; }
  get territoryDirty() { return this.world.territoryDirty; }
  set territoryDirty(v) { this.world.territoryDirty = v; }
  get territoryNeedsPaint() { return this.world.territoryDirty || this.world.territoryPartialDirty; }
  getTerritoryDirtyRegion() { return this.world.getDirtyRegion(); }
  clearTerritoryDirty() { this.world.clearTerritoryDirty(); }
  get ships() { return this.world.ships; }
  get contingents() { return this.world.diplomacy.contingents; }
  get emissaries() { return this.world.diplomacy.emissaries; }

  setToastHandler(fn) {
    this._onToast = fn;
  }

  setOutcomeHandler(fn) {
    this._onOutcome = fn;
  }

  toast(msg, opts = null) {
    if (this._onToast) this._onToast(msg, opts);
  }

  setDifficulty(difficulty) {
    this.world.difficulty = difficulty;
  }

  setPlayerColor(colorId) {
    this.world.setPlayerColor(colorId);
  }

  getEntity(id) {
    return this.world.getEntity(id);
  }

  _ensureNaval() {
    if (!this.world.naval && this.world.map) {
      this.world.naval = new NavalNavigator(this.world.map);
    }
  }

  loadMap(mapData, nextState = null, sizeKey = 'standard', difficulty = 'normal', playerColorId = this.world.playerColorId) {
    resetSeaIce(mapData);
    const deferPlayBuffers = nextState === 'MENU' || (!nextState && this.world.state === 'MENU');
    this.world.initMapBuffers(mapData, sizeKey, difficulty, playerColorId, deferPlayBuffers);
    this.world.naval = null;

    if (nextState) {
      this.world.state = nextState;
      if (nextState !== 'MENU') {
        this.world.ensurePlayBuffers();
        this._ensureNaval();
      }
      if (nextState === 'SPAWN') {
        populateWorldFactions(this.world);
      }
    }
  }

  setState(nextState) {
    const prev = this.world.state;
    this.world.state = nextState;
    if (nextState === 'SPAWN' && prev === 'MENU') {
      this.world.ensurePlayBuffers();
      this._ensureNaval();
      populateWorldFactions(this.world);
    } else if (nextState === 'PLAYING') {
      this.world.ensurePlayBuffers();
      this._ensureNaval();
    } else if (nextState === 'MENU') {
      if (resetSeaIce(this.world.map)) this.world.naval = null;
      this.world.resetToMenuState();
    }
  }

  // Cycle des vues : Paysage, Politique, Géographie (clé interne 'climate')
  toggleViewMode() {
    const order = ['landscape', 'political', 'climate'];
    this.world.viewMode = order[(order.indexOf(this.world.viewMode) + 1) % order.length];
    this.world.territoryDirty = true;
    return this.world.viewMode;
  }

  setViewMode(mode) {
    if (mode === 'landscape' || mode === 'political' || mode === 'climate') {
      this.world.viewMode = mode;
      this.world.territoryDirty = true;
    }
  }

  // Lectures de l'Atlas (clé interne 'climate') : choix direct ou cycle (Maj+V), l'Atlas s'ouvre si besoin
  setClimateLens(lens) {
    if (!CLIMATE_LENSES.includes(lens)) return;
    this.world.climateLens = lens;
    this.setViewMode('climate');
  }

  cycleClimateLens() {
    if (this.world.viewMode !== 'climate') {
      this.setViewMode('climate');
      return this.world.climateLens;
    }
    const i = CLIMATE_LENSES.indexOf(this.world.climateLens);
    this.setClimateLens(CLIMATE_LENSES[(i + 1) % CLIMATE_LENSES.length]);
    return this.world.climateLens;
  }

  isValidSpawnTile(tx, ty) {
    return isValidSpawnTile(this.world, tx, ty);
  }

  spawnAt(tx, ty) {
    this._ensureNaval();
    return spawnPlayerAt(this.world, tx, ty, this._toastFn);
  }

  spawnAtRandom() {
    this._ensureNaval();
    return spawnPlayerAtRandom(this.world, this._toastFn);
  }

  launchExpansion(targetX, targetY) {
    return launchPlayerExpansion(this.world, targetX, targetY, this._toastFn);
  }

  /** Arrête les offensives du joueur d'un front (clic long sur sa pastille) ; renvoie true si au moins une est annulée. */
  stopPlayerFront(waveIds) {
    let stopped = false;
    for (let i = 0; i < waveIds.length; i++) {
      if (cancelPlayerWave(this.world, waveIds[i])) stopped = true;
    }
    return stopped;
  }

  inspectNavalTarget(rawX, rawY) {
    return inspectNavalTarget(this.world, rawX, rawY);
  }

  launchNavalInvasion(attacker, targetOwnerId, targetX, targetY, ratio) {
    return launchNavalInvasion(this.world, attacker, targetOwnerId, targetX, targetY, ratio, this._toastFn);
  }

  getShipAt(wx, wy, maxDist = 3.2) {
    return getShipAt(this.world, wx, wy, maxDist);
  }

  getContingentAt(wx, wy, maxDist = 3.2) {
    return getContingentAt(this.world, wx, wy, maxDist);
  }

  getEmissaryAt(wx, wy, maxDist = 3.6) {
    return getEmissaryAt(this.world, wx, wy, maxDist);
  }

  /**
   * Clic gauche sur un bateau, un contingent ou un émissaire du joueur : demi-tour vers sa terre la plus proche,
   * ou reprise de la route d'origine au clic suivant. Retourne true si le clic a visé une unité du joueur.
   */
  recallPlayerUnitAt(wx, wy) {
    const p = this.world.player;
    if (!this.isMatchInProgress()) return false;
    const feedback = (res) => {
      const messages = { return: 'Demi-tour', resume: 'Reprise de la route', icebound: 'Pris dans les glaces' };
      this.toast(messages[res] || 'Retour imposé', { tone: 'neutral', feedback: true });
    };
    const ship = getShipAt(this.world, wx, wy, 3.2);
    if (ship && ship.ownerId === p.id) {
      feedback(toggleShipCourse(this.world, ship, this._toastFn));
      return true;
    }
    const c = getContingentAt(this.world, wx, wy, 3.2);
    if (c && c.fromId === p.id) {
      feedback(toggleContingentCourse(this.world, c, this._toastFn));
      return true;
    }
    const envoy = getEmissaryAt(this.world, wx, wy, 3.6);
    if (envoy && envoy.fromId === p.id) {
      feedback(toggleEmissaryCourse(this.world, envoy));
      return true;
    }
    return false;
  }

  getMatchReport() {
    return buildMatchReport(this.world);
  }

  getPlayerFronts() {
    return getPlayerFronts(this.world);
  }

  getLeaderboard() {
    return this.world.getLeaderboard();
  }

  inspectDiplomacyTarget(targetId) {
    return inspectDiplomacyTarget(this.world, targetId);
  }

  proposePlayerAlliance(targetId) {
    const target = this.world.getEntity(targetId);
    return proposeAlliance(this.world, this.world.player, target, this._toastFn);
  }

  requestPlayerTruce(targetId) {
    const target = this.world.getEntity(targetId);
    return proposeTruce(this.world, this.world.player, target, this._toastFn);
  }

  betrayPlayerAlliance(targetId) {
    const target = this.world.getEntity(targetId);
    return betrayAlliance(this.world, this.world.player, target, this._toastFn);
  }

  respondToDiplomacyOffer(offerId, accepted) {
    const offer = this.world.diplomacy.offers.find((o) => o.id === offerId);
    if (offer && offer.kind === 'truce') return respondToTruceOffer(this.world, offerId, accepted, this._toastFn);
    return respondToDiplomacyOffer(this.world, offerId, accepted, this._toastFn);
  }

  getPendingDiplomacyOffers() {
    return getPendingDiplomacyOffers(this.world);
  }

  getExpiringPlayerAlliances() {
    return listExpiringPlayerAlliances(this.world);
  }

  getPlayerBetrayalMark(entityId) {
    return getPlayerBetrayalMark(this.world.diplomacy, entityId, this.world.elapsedSeconds);
  }

  getActiveBetrayalTruceIds() {
    return getActiveBetrayalTruceIds(this.world);
  }

  isMatchInProgress() {
    const p = this.world.player;
    return this.world.state === 'PLAYING' && Boolean(p && p.alive) && !this.world.matchOutcome;
  }

  isAtWarWithPlayer(entityId) {
    const p = this.world.player;
    if (!p || !p.alive || entityId === p.id) return false;
    const ent = this.world.getEntity(entityId);
    return Boolean(ent && ent.alive && isActivelyAtWar(p, ent));
  }

  getEntityAllyIds(entityId) {
    return getAllyIds(this.world.diplomacy, entityId);
  }

  areAlliedWithPlayer(entityId) {
    return Boolean(this.world.player && areAllied(this.world.diplomacy, this.world.player.id, entityId));
  }

  getTruceRemainingWithPlayer(entityId) {
    if (!this.world.player) return 0;
    return getTruceRemaining(this.world.diplomacy, this.world.player.id, entityId, this.world.elapsedSeconds);
  }

  getTraitorRemaining(entityId) {
    return getTraitorRemaining(this.world.diplomacy, entityId, this.world.elapsedSeconds);
  }

  inspectReinforceTarget(targetId) {
    const target = this.world.getEntity(targetId);
    return inspectReinforceTarget(this.world, this.world.player, target, this.world.attackRatio);
  }

  sendPlayerContingent(targetId) {
    const target = this.world.getEntity(targetId);
    return sendContingent(this.world, this.world.player, target, this.world.attackRatio, this._toastFn);
  }

  update(dt) {
    if (this.world.state !== 'PLAYING' || this.world.paused || !this.world.map) return;

    const scaledDt = dt * this.world.speed;
    this.world.elapsedSeconds += scaledDt;
    this.world._tickAccum += scaledDt;

    while (this.world._tickAccum >= TICK_STEP) {
      this.world._tickAccum -= TICK_STEP;
      this.stepSimulation(TICK_STEP);
    }
  }

  stepSimulation(stepDt) {
    const w = this.world;
    w._simTick++;
    updateSeason(w, this._toastFn);
    const iceChanged = updateSeaIce(w, this._toastFn);

    let heatChanged = decayFrontHeat(w);

    for (let i = 0; i < w.entities.length; i++) {
      const ent = w.entities[i];
      if (!ent.alive) continue;
      recomputeEntityStats(w, ent);
      ent.troops = Math.min(ent.maxTroops, ent.troops + ent.growthPerSec * stepDt);
    }

    this.ai.update(w, stepDt, this._toastFn);
    let anyTileChanged = updateShips(w, stepDt, this._toastFn) || iceChanged;

    if (resolveFrontlineClashes(w)) heatChanged = true;
    if (advanceAllWaves(w, this._toastFn)) anyTileChanged = true;

    updateDiplomacy(w, stepDt, this._toastFn);
    updateContingents(w, stepDt, this._toastFn);
    updateEmissaries(w, stepDt, this._toastFn);
    cleanStaleAlerts(w);
    updatePlayerAlerts(w, this._toastFn);

    // Les blocs touchés sont déjà marqués par assignTile et les écritures de chaleur.
    if (anyTileChanged || heatChanged) w.territoryPartialDirty = true;
    if (anyTileChanged) w.updateLeader();
    checkMatchOutcome(w, anyTileChanged, this._onOutcome);

    refreshDirtyLabels(w);
    sampleMatchRecord(w);
  }
}

/**
 * Rôle : Façade coordinatrice GameEngine orchestrant la simulation à 15 ticks/s sur GameState.
 * Exports : GameEngine.
 * Dépendances : constants, state/*, world-setup, labels, player-fronts, orders, enclaves, combat*, diplomacy*, naval-pathfinder, ships, ai.
 */

import { TICK_STEP } from '../config/constants.js';
import {
  areAllied, getActiveBetrayalTruceIds, getAllyIds, getPendingDiplomacyOffers,
  getPlayerBetrayalMark, getTraitorRemaining, getTruceRemaining,
} from '../state/diplomacy-store.js';
import { cleanStaleAlerts, recomputeEntityStats } from '../state/entity-store.js';
import { GameState } from '../state/game-state.js';
import { AIController } from './ai.js';
import { decayFrontHeat, resolveFrontlineClashes } from './combat-clash.js';
import { advanceAllWaves } from './combat.js';
import { getContingentAt, inspectReinforceTarget, sendContingent, updateContingents } from './diplomacy-aid.js';
import { inspectDiplomacyTarget, updateDiplomacy } from './diplomacy-events.js';
import {
  betrayAlliance,
  isActivelyAtWar,
  proposeAlliance,
  respondToDiplomacyOffer,
} from './diplomacy.js';
import { checkMatchOutcome } from './enclaves.js';
import { refreshDirtyLabels } from './labels.js';
import { NavalNavigator } from './naval-pathfinder.js';
import { launchPlayerExpansion } from './orders.js';
import { getPlayerFronts } from './player-fronts.js';
import { getShipAt, inspectNavalTarget, launchNavalInvasion, updateShips } from './ships.js';
import { isValidSpawnTile, populateWorldFactions, spawnPlayerAt } from './world-setup.js';

export class GameEngine {
  constructor() {
    this.world = new GameState();
    this.ai = new AIController('normal');
    this._onToast = null;
    this._onOutcome = null;
    this._toastFn = (msg, opts) => this.toast(msg, opts);
  }

  get state() { return this.world.state; }
  set state(v) { this.world.state = v; }
  get viewMode() { return this.world.viewMode; }
  set viewMode(v) { this.world.viewMode = v; }
  get difficulty() { return this.world.difficulty; }
  get sizeKey() { return this.world.sizeKey; }
  set sizeKey(v) { this.world.sizeKey = v; }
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
  get attackRatio() { return this.world.attackRatio; }
  set attackRatio(v) { this.world.attackRatio = v; }
  get matchOutcome() { return this.world.matchOutcome; }
  get outcomeDismissed() { return this.world.outcomeDismissed; }
  set outcomeDismissed(v) { this.world.outcomeDismissed = v; }
  get eliminatedByPlayer() { return this.world.eliminatedByPlayer; }
  get territoryDirty() { return this.world.territoryDirty; }
  set territoryDirty(v) { this.world.territoryDirty = v; }
  get ships() { return this.world.ships; }
  get contingents() { return this.world.diplomacy.contingents; }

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
    this.ai.setDifficulty(difficulty);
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
    const deferPlayBuffers = nextState === 'MENU' || (!nextState && this.world.state === 'MENU');
    this.world.initMapBuffers(mapData, sizeKey, difficulty, playerColorId, deferPlayBuffers);
    this.ai.setDifficulty(difficulty);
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
      this.world.resetToMenuState();
    }
  }

  toggleViewMode() {
    this.world.viewMode = this.world.viewMode === 'relief' ? 'tactical' : 'relief';
    this.world.territoryDirty = true;
    return this.world.viewMode;
  }

  setViewMode(mode) {
    if (mode === 'relief' || mode === 'tactical') {
      this.world.viewMode = mode;
      this.world.territoryDirty = true;
    }
  }

  isValidSpawnTile(tx, ty) {
    return isValidSpawnTile(this.world, tx, ty);
  }

  spawnAt(tx, ty) {
    this._ensureNaval();
    return spawnPlayerAt(this.world, tx, ty, this._toastFn);
  }

  launchExpansion(targetX, targetY) {
    return launchPlayerExpansion(this.world, targetX, targetY, this._toastFn);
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

  betrayPlayerAlliance(targetId) {
    const target = this.world.getEntity(targetId);
    return betrayAlliance(this.world, this.world.player, target, this._toastFn);
  }

  respondToDiplomacyOffer(offerId, accepted) {
    return respondToDiplomacyOffer(this.world, offerId, accepted, this._toastFn);
  }

  getPendingDiplomacyOffers() {
    return getPendingDiplomacyOffers(this.world);
  }

  getPlayerBetrayalMark(entityId) {
    return getPlayerBetrayalMark(this.world.diplomacy, entityId, this.world.elapsedSeconds);
  }

  getActiveBetrayalTruceIds() {
    return getActiveBetrayalTruceIds(this.world);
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

    let heatChanged = decayFrontHeat(w);

    for (let i = 0; i < w.entities.length; i++) {
      const ent = w.entities[i];
      if (!ent.alive) continue;
      recomputeEntityStats(w, ent);
      ent.troops = Math.min(ent.maxTroops, ent.troops + ent.growthPerSec * stepDt);
    }

    this.ai.update(w, stepDt, this._toastFn);
    let anyTileChanged = updateShips(w, stepDt, this._toastFn);

    if (resolveFrontlineClashes(w)) heatChanged = true;
    if (advanceAllWaves(w, this._toastFn)) anyTileChanged = true;

    updateDiplomacy(w, stepDt, this._toastFn);
    updateContingents(w, stepDt, this._toastFn);
    cleanStaleAlerts(w);

    if (anyTileChanged || heatChanged) w.territoryDirty = true;
    if (anyTileChanged) {
      w.updateLeader();
      checkMatchOutcome(w, this._onOutcome);
    }

    refreshDirtyLabels(w);
  }
}

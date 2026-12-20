/**
 * Rôle : Conteneur central de l'état mutable d'une partie (cartes, grilles, entités, navires, diplomatie).
 * Exports : GameState.
 * Dépendances : constants.js, factions.js, noise.js, entity-store.js, diplomacy-store.js.
 */

import { MAX_INLAND_ENCLAVE } from '../config/constants.js';
import { getPlayerPalette } from '../config/factions.js';
import { createRng, hashSeed } from '../core/noise.js';
import { createDiplomacyState } from './diplomacy-store.js';
import { createEntityRecord, resetEntityState } from './entity-store.js';

export class GameState {
  constructor() {
    this.state = 'MENU';
    this.viewMode = 'relief';
    this.difficulty = 'normal';
    this.sizeKey = 'standard';
    this.playerColorId = 'blue';

    this.map = null;
    this.ownerGrid = null;
    this.frontHeat = null;
    this.clashGrid = null;

    this.entities = [];
    this.entityById = new Map();
    this.player = null;
    this.leaderId = 0;

    this.paused = false;
    this.speed = 1;
    this.elapsedSeconds = 0;
    this.attackRatio = 0.25;
    this.matchOutcome = null;
    this.outcomeDismissed = false;
    this.eliminatedByPlayer = 0;

    this.territoryDirty = false;
    this._tickAccum = 0;
    this._simTick = 0;
    this._nextWaveId = 1;
    this._enclaveVisit = null;
    this._enclaveStamp = 1;
    this._enclaveQueue = new Int32Array(MAX_INLAND_ENCLAVE + 8);
    this._playBuffersDirty = true;

    this.rng = createRng('FRONT');
    this.naval = null;
    this.ships = [];
    this._nextShipId = 1;
    this.diplomacy = createDiplomacyState();
  }

  getEntity(id) {
    return this.entityById.get(id) || null;
  }

  setPlayerColor(colorId) {
    const pal = getPlayerPalette(colorId);
    this.playerColorId = pal.id;
    if (this.player) {
      this.player.palette = {
        fill: pal.fill,
        border: pal.border,
        wave: pal.wave,
        hex: pal.hex,
      };
      this.territoryDirty = true;
    }
  }

  ensurePlayBuffers() {
    if (!this._playBuffersDirty || !this.map) return;
    const size = this.map.width * this.map.height;
    if (this.ownerGrid && this.ownerGrid.length === size) {
      this.ownerGrid.fill(0);
      this.frontHeat.fill(0);
      this.clashGrid.fill(0);
      this._enclaveVisit.fill(0);
    } else {
      this.ownerGrid = new Uint16Array(size);
      this.frontHeat = new Uint8Array(size);
      this.clashGrid = new Uint8Array(size);
      this._enclaveVisit = new Uint32Array(size);
    }
    this._enclaveStamp = 1;
    this._playBuffersDirty = false;
  }

  initMapBuffers(
    mapData,
    sizeKey = 'standard',
    difficulty = 'normal',
    playerColorId = this.playerColorId,
    deferPlayBuffers = false
  ) {
    this.map = mapData;
    this.sizeKey = sizeKey;
    this.difficulty = difficulty;
    const playerPal = getPlayerPalette(playerColorId);
    this.playerColorId = playerPal.id;
    this.rng = createRng(hashSeed(mapData.seed) ^ 0x517cc1b7);

    this._playBuffersDirty = true;
    if (!deferPlayBuffers) {
      this.ensurePlayBuffers();
    }

    this.entities = [];
    this.entityById.clear();
    this.leaderId = 0;
    this.matchOutcome = null;
    this.outcomeDismissed = false;
    this.eliminatedByPlayer = 0;
    this._nextWaveId = 1;
    this._simTick = 0;
    this.ships = [];
    this._nextShipId = 1;
    this.diplomacy = createDiplomacyState();

    this.player = createEntityRecord(this, {
      id: 1,
      name: 'VOUS',
      type: 'player',
      isPlayer: true,
      palette: playerPal,
    });

    this.elapsedSeconds = 0;
    this.paused = false;
    this._tickAccum = 0;
    this.territoryDirty = true;
  }

  resetToMenuState() {
    if (!this.map) return;
    if (this.ownerGrid) {
      this.ownerGrid.fill(0);
      this.frontHeat.fill(0);
      this.clashGrid.fill(0);
    }
    this._playBuffersDirty = true;
    this.ships = [];
    this.diplomacy = createDiplomacyState();
    this.entities = [this.player];
    this.entityById.clear();
    this.entityById.set(1, this.player);
    resetEntityState(this.player, this.map.width, this.map.height);
    this.territoryDirty = true;
  }

  updateLeader() {
    let bestId = 0;
    let bestTiles = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.alive && e.tileCount > bestTiles) {
        bestTiles = e.tileCount;
        bestId = e.id;
      }
    }
    this.leaderId = bestId;
  }

  getLeaderboard() {
    const alive = this.entities.filter((e) => e.alive && e.tileCount > 0);
    alive.sort((a, b) => b.tileCount - a.tileCount);
    return alive;
  }
}

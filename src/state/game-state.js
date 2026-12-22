/**
 * Rôle : Conteneur central de l'état mutable d'une partie (cartes, grilles, entités, navires, diplomatie, compte rendu, fronts suivis, blocs à repeindre, vue affichée).
 * Exports : GameState.
 * Dépendances : constants.js, factions.js, noise.js, entity-store.js, diplomacy-store.js, heat-field.js, match-record.js, match-rules.js.
 */

import { MAX_INLAND_ENCLAVE } from '../config/constants.js';
import { getPlayerPalette } from '../config/factions.js';
import { createRng, hashSeed } from '../core/noise.js';
import { createDiplomacyState } from './diplomacy-store.js';
import { createEntityRecord, resetEntityState } from './entity-store.js';
import { HeatField } from './heat-field.js';
import { createMatchRecord } from './match-record.js';
import { defaultRules } from './match-rules.js';

// Blocs de 32 px pour la repeinte partielle du calque des territoires.
const DIRTY_BLOCK_SHIFT = 5;

export class GameState {
  constructor() {
    this.state = 'MENU';
    this.viewMode = 'landscape';
    // Lecture de l'Atlas (viewMode 'climate') : biomes, altitude, temperature, moisture, winds ou plates
    this.climateLens = 'biomes';
    this.difficulty = 'normal';
    this.sizeKey = 'standard';
    this.playerColorId = 'blue';
    // Paramètres de partie, remplacés en bloc au chargement d'une carte ou au lancement, jamais modifiés en cours de jeu
    this.rules = defaultRules();

    this.map = null;
    this.ownerGrid = null;
    // Traces de combat ; frontHeat et clashGrid en sont les deux tableaux, à lire directement mais à écrire par heat
    this.heat = null;
    this.frontHeat = null;
    this.clashGrid = null;

    this.entities = [];
    this.entityById = new Map();
    this.player = null;
    this.leaderId = 0;

    this.paused = false;
    this.speed = 1;
    this.elapsedSeconds = 0;
    // Saison courante (calculée par game/seasons.js), phase d'ouverture, dernière saison annoncée et parts climatiques de la carte
    this.season = null;
    this.seasonStartPhase = null;
    this.seasonAnnounced = -1;
    this.seasonShares = null;
    this.attackRatio = 0.25;
    this.matchOutcome = null;
    this.endReason = null;
    this.outcomeDismissed = false;
    this.eliminatedByPlayer = 0;

    // territoryDirty : repeinte complète ; territoryPartialDirty : seuls les blocs marqués.
    this.territoryDirty = false;
    this.territoryPartialDirty = false;
    this.dirtyBlocks = null;
    this.dirtyBlockCols = 0;
    this.dirtyBlockRows = 0;
    this._dirtyRegion = { blocks: null, cols: 0, rows: 0, shift: DIRTY_BLOCK_SHIFT };
    this._tickAccum = 0;
    this._simTick = 0;
    this._nextWaveId = 1;
    // Fronts en cours par paire d'entités (game/front-sectors.js) : identité stable des secteurs d'un tick à l'autre
    this.frontTracks = new Map();
    this._nextFrontId = 1;
    this._enclaveVisit = null;
    this._enclaveStamp = 1;
    this._enclaveQueue = new Int32Array(MAX_INLAND_ENCLAVE + 8);
    this._playBuffersDirty = true;

    this.rng = createRng('FRONT');
    this.naval = null;
    // Navigation en cours de préparation pendant les temps morts (game/match-prep.js)
    this.navalDraft = null;
    this.ships = [];
    this._nextShipId = 1;
    this.diplomacy = createDiplomacyState();
    this.record = createMatchRecord();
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
      this.heat.clear();
      this._enclaveVisit.fill(0);
    } else {
      this.ownerGrid = new Uint16Array(size);
      this.heat = new HeatField(size);
      this.frontHeat = this.heat.front;
      this.clashGrid = this.heat.clash;
      this._enclaveVisit = new Uint32Array(size);
    }
    this._enclaveStamp = 1;
    this._playBuffersDirty = false;

    const cols = (this.map.width + (1 << DIRTY_BLOCK_SHIFT) - 1) >> DIRTY_BLOCK_SHIFT;
    const rows = (this.map.height + (1 << DIRTY_BLOCK_SHIFT) - 1) >> DIRTY_BLOCK_SHIFT;
    if (!this.dirtyBlocks || this.dirtyBlockCols !== cols || this.dirtyBlockRows !== rows) {
      this.dirtyBlocks = new Uint8Array(cols * rows);
      this.dirtyBlockCols = cols;
      this.dirtyBlockRows = rows;
    }
    this.territoryDirty = true;
  }

  // Changement de propriétaire en (x, y) : le pixel et le liseré de ses 4 voisins peuvent changer.
  markDirtyTile(x, y) {
    const blocks = this.dirtyBlocks;
    if (!blocks) return;
    const w = this.map.width;
    const h = this.map.height;
    const bx0 = (x > 0 ? x - 1 : 0) >> DIRTY_BLOCK_SHIFT;
    const bx1 = (x < w - 1 ? x + 1 : x) >> DIRTY_BLOCK_SHIFT;
    const by0 = (y > 0 ? y - 1 : 0) >> DIRTY_BLOCK_SHIFT;
    const by1 = (y < h - 1 ? y + 1 : y) >> DIRTY_BLOCK_SHIFT;
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) blocks[by * this.dirtyBlockCols + bx] = 1;
    }
    this.territoryPartialDirty = true;
  }

  // Changement de chaleur seul : seul le pixel lui-même change.
  markDirtyIndex(idx) {
    const blocks = this.dirtyBlocks;
    if (!blocks) return;
    const w = this.map.width;
    const x = idx % w;
    const y = (idx / w) | 0;
    blocks[(y >> DIRTY_BLOCK_SHIFT) * this.dirtyBlockCols + (x >> DIRTY_BLOCK_SHIFT)] = 1;
    this.territoryPartialDirty = true;
  }

  // Région à repeindre : null pour une repeinte complète, sinon la grille de blocs marqués.
  getDirtyRegion() {
    if (this.territoryDirty || !this.dirtyBlocks) return null;
    const r = this._dirtyRegion;
    r.blocks = this.dirtyBlocks;
    r.cols = this.dirtyBlockCols;
    r.rows = this.dirtyBlockRows;
    return r;
  }

  clearTerritoryDirty() {
    this.territoryDirty = false;
    this.territoryPartialDirty = false;
    if (this.dirtyBlocks) this.dirtyBlocks.fill(0);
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
    this.frontTracks.clear();
    this.ships = [];
    this._nextShipId = 1;
    this.diplomacy = createDiplomacyState();
    this.record = createMatchRecord();

    this.player = createEntityRecord(this, {
      id: 1,
      name: 'VOUS',
      type: 'player',
      isPlayer: true,
      palette: playerPal,
    });

    this.elapsedSeconds = 0;
    this.season = null;
    this.seasonStartPhase = null;
    this.seasonShares = null;
    this.paused = false;
    this._tickAccum = 0;
    this.territoryDirty = true;
  }

  resetToMenuState() {
    if (!this.map) return;
    if (this.ownerGrid) {
      this.ownerGrid.fill(0);
      this.heat.clear();
    }
    this._playBuffersDirty = true;
    this.frontTracks.clear();
    this.ships = [];
    this.diplomacy = createDiplomacyState();
    this.record = createMatchRecord();
    this.entities = [this.player];
    this.entityById.clear();
    this.entityById.set(1, this.player);
    resetEntityState(this.player, this.map.width, this.map.height);
    // Nouvelle partie sur la même carte : nouvelle saison d'ouverture
    this.season = null;
    this.seasonStartPhase = null;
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

/**
 * Rôle : Conteneur central de l'état mutable d'une partie (cartes, grilles, entités, humains à la table, navires, diplomatie, compte rendu, fronts suivis, blocs à repeindre, vue affichée, brouillard).
 * Exports : GameState.
 * Dépendances : constants.js, factions.js, noise.js, entity-store.js, diplomacy-store.js, heat-field.js, match-record.js, match-rules.js, pocket-store.js.
 */

import { MAX_INLAND_ENCLAVE } from '../config/constants.js';
import { getPlayerPalette, PLAYER_COLOR_PRESETS } from '../config/factions.js';
import { createRng, hashSeed } from '../core/noise.js';
import { createDiplomacyState } from './diplomacy-store.js';
import { createEntityRecord } from './entity-store.js';
import { HeatField } from './heat-field.js';
import { createMatchRecord } from './match-record.js';
import { defaultRules } from './match-rules.js';
import { PocketStore } from './pocket-store.js';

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
    this.playerName = ''; // nom choisi par le joueur de cet écran, utilisé en solo (à plusieurs : celui de sa place)
    // Paramètres de partie, remplacés en bloc au chargement d'une carte ou au lancement, jamais modifiés en cours de jeu
    this.rules = defaultRules();

    this.map = null;
    this.ownerGrid = null;
    // Pas de simulation où chaque case a changé de mains (vitesse maximale des fronts, game/front-pace.js)
    this.heldSince = null;
    // Traces de combat ; frontHeat et clashGrid en sont les deux tableaux, à lire directement mais à écrire par heat
    this.heat = null;
    this.frontHeat = null;
    this.clashGrid = null;
    // Ce que voit le joueur de cet écran dans le brouillard de guerre (game/vision.js), null sans brouillard : aucune règle ne doit le lire
    this.vision = null;
    // Morceaux de pays encerclés et leurs garnisons (game/siege.js)
    this.pockets = null;

    this.entities = [];
    this.entityById = new Map();
    // Partie à plusieurs : { matchSeed, seats: [{ name, color }], seat }, la même partout sauf seat (place de cet écran) ; null en solo
    this.table = null;
    // Humains de la partie, d'identifiants 1 à N ; player est celui de cet écran, aucune règle du jeu ne doit le lire
    this.humans = [];
    this.player = null;
    this.placementTicks = 0; // pas écoulés dans la pose des capitales, à plusieurs seulement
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
    // Graine du hasard de la partie en cours (game/world-setup.js), distincte de celle de la carte
    this.matchSeed = 0;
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
      this.heldSince.fill(0);
      this.heat.clear();
      this.pockets.clear();
      this._enclaveVisit.fill(0);
    } else {
      this.ownerGrid = new Uint16Array(size);
      this.heldSince = new Float32Array(size);
      this.heat = new HeatField(size);
      this.frontHeat = this.heat.front;
      this.clashGrid = this.heat.clash;
      this.pockets = new PocketStore(size);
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
    this.playerColorId = getPlayerPalette(playerColorId).id;

    this._playBuffersDirty = true;
    if (!deferPlayBuffers) {
      this.ensurePlayBuffers();
    }

    this.leaderId = 0;
    this.vision = null;
    this.matchOutcome = null;
    this.outcomeDismissed = false;
    this.eliminatedByPlayer = 0;
    this.resetCounters();
    this.ships = [];
    this.diplomacy = createDiplomacyState();
    this.record = createMatchRecord();

    this.seatHumans();

    this.season = null;
    this.seasonStartPhase = null;
    this.seasonShares = null;
    this.paused = false;
    this.territoryDirty = true;
  }

  /**
   * Remplace toutes les entités par les seuls humains, dans l'ordre de la table. Leurs traits viennent de la graine de la
   * carte : toutes les machines assoient les mêmes. Une couleur déjà prise cède la place à la première libre.
   */
  seatHumans() {
    const seats = this.table ? this.table.seats : [{ name: this.playerName || 'VOUS', color: this.playerColorId }];
    const mine = this.table ? this.table.seat : 0;
    const taken = new Set();
    this.rng = createRng(hashSeed(this.map.seed) ^ 0x517cc1b7);
    this.entities = [];
    this.entityById.clear();
    this.humans = seats.map((seat, i) => {
      let palette = getPlayerPalette(seat.color);
      if (taken.has(palette.id)) palette = PLAYER_COLOR_PRESETS.find((p) => !taken.has(p.id)) || palette;
      taken.add(palette.id);
      const isPlayer = i === mine;
      return createEntityRecord(this, { id: i + 1, name: seat.name, type: 'player', isPlayer, palette });
    });
    this.player = this.humans[mine];
  }

  // Horloge, identifiants et suivi des fronts à zéro : deux parties de même graine se déroulent pareil, quoi qu'on ait joué avant
  resetCounters() {
    this.elapsedSeconds = 0;
    this._tickAccum = 0;
    this._simTick = 0;
    this.placementTicks = 0;
    this._nextWaveId = 1;
    this._nextShipId = 1;
    this._nextFrontId = 1;
    this._frontCache = null;
    this.frontTracks.clear();
  }

  resetToMenuState() {
    if (!this.map) return;
    this.vision = null;
    if (this.ownerGrid) {
      this.ownerGrid.fill(0);
      this.heat.clear();
      this.pockets.clear();
    }
    this._playBuffersDirty = true;
    this.frontTracks.clear();
    this.ships = [];
    this.diplomacy = createDiplomacyState();
    this.record = createMatchRecord();
    this.table = null;
    this.seatHumans();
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

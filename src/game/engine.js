/**
 * Rôle : Façade coordinatrice GameEngine : cadence de la simulation (15 pas/s en solo, tours du relais à plusieurs), passage unique des ordres de tous les humains, vue et lecture de l'Atlas affichées.
 * Exports : GameEngine.
 * Dépendances : constants, state/*, tick, capitals, world-setup, commands, enclaves, match-prep, match-report, player-fronts, shared-match, ships, sea-ice, diplomacy*, emissaries, espionage, unit-recall, ai.
 */

import { TICK_STEP } from '../config/constants.js';
import {
  areAllied, getActiveBetrayalTruceIds, getAllyIds, getPendingDiplomacyOffers,
  getPlayerBetrayalMark, getTraitorRemaining, getTruceRemaining,
} from '../state/diplomacy-store.js';
import { GameState } from '../state/game-state.js';
import { normalizeRules } from '../state/match-rules.js';
import { cycleClimateLens, cycleViewMode, setClimateLens, setViewMode } from '../state/view-mode.js';
import { AIController } from './ai.js';
import { foundCapitalsAtRandom, inspectPlacement, isValidSpawnTile } from './capitals.js';
import { applyCommand, cleanCommand, readMapClick } from './commands.js';
import { getContingentAt, inspectReinforceTarget } from './diplomacy-aid.js';
import { inspectDiplomacyTarget, listExpiringPlayerAlliances } from './diplomacy-events.js';
import { isActivelyAtWar } from './diplomacy.js';
import { getEmissaryAt } from './emissaries.js';
import { endMatch } from './enclaves.js';
import { inspectSpyTarget, visibleEmissaries } from './espionage.js';
import { ensureNaval, prepareAhead } from './match-prep.js';
import { buildMatchReport } from './match-report.js';
import { getPlayerFronts } from './player-fronts.js';
import { resetSeaIce } from './sea-ice.js';
import { SharedMatch } from './shared-match.js';
import { getShipAt, inspectNavalTarget } from './ships.js';
import { advanceTick } from './tick.js';
import { findPlayerUnitAt } from './unit-recall.js';
import { populateWorldFactions } from './world-setup.js';

export class GameEngine {
  constructor() {
    this.world = new GameState();
    this.ai = new AIController();
    this._onToast = null;
    this._onOutcome = null;
    this._onCommand = null;
    this._onStart = null;
    this.shared = null; // cadence d'une partie à plusieurs (SharedMatch), null en solo
    this._toastFn = (msg, opts) => this.toast(msg, opts);
  }

  get state() { return this.world.state; }
  set state(v) { this.world.state = v; }
  get viewMode() { return this.world.viewMode; }
  set viewMode(v) { this.world.viewMode = v; }
  get climateLens() { return this.world.climateLens; }
  get sizeKey() { return this.world.sizeKey; }
  set sizeKey(v) { this.world.sizeKey = v; }
  get rules() { return this.world.rules; }
  set rules(v) { this.world.rules = normalizeRules(v); }
  get map() { return this.world.map; }
  get ownerGrid() { return this.world.ownerGrid; }
  get frontHeat() { return this.world.frontHeat; }
  get clashGrid() { return this.world.clashGrid; }
  get pockets() { return this.world.pockets; }
  get entities() { return this.world.entities; }
  get player() { return this.world.player; }
  get humans() { return this.world.humans; }
  get isMultiplayer() { return this.world.table !== null; }
  get leaderId() { return this.world.leaderId; }
  get paused() { return this.world.paused; }
  get speed() { return this.world.speed; }
  get elapsedSeconds() { return this.world.elapsedSeconds; }
  get season() { return this.world.season; }
  get attackRatio() { return this.world.attackRatio; }
  set attackRatio(v) { this.world.attackRatio = v; }
  get matchOutcome() { return this.world.matchOutcome; }
  get outcomeDismissed() { return this.world.outcomeDismissed; }
  set outcomeDismissed(v) { this.world.outcomeDismissed = v; }
  get territoryDirty() { return this.world.territoryDirty; }
  set territoryDirty(v) { this.world.territoryDirty = v; }
  get territoryNeedsPaint() { return this.world.territoryDirty || this.world.territoryPartialDirty; }
  getTerritoryDirtyRegion() { return this.world.getDirtyRegion(); }
  clearTerritoryDirty() { this.world.clearTerritoryDirty(); }
  get ships() { return this.world.ships; }
  get contingents() { return this.world.diplomacy.contingents; }
  get emissaries() { return visibleEmissaries(this.world); }

  setToastHandler(fn) {
    this._onToast = fn;
  }

  setOutcomeHandler(fn) {
    this._onOutcome = fn;
  }

  /** fn(ordre, résultat) après chaque ordre du joueur appliqué : l'interface réagit là, jamais au retour de l'appel. */
  setCommandHandler(fn) {
    this._onCommand = fn;
  }

  /** fn() à l'ouverture de la partie, quand tous les humains ont leur capitale. */
  setStartHandler(fn) {
    this._onStart = fn;
  }

  /**
   * Prochaine partie à plusieurs, à rejoindre avant d'ouvrir la pose des capitales ; le retour au menu la défait.
   * table : { matchSeed, seats: [{ name, color }], seat }, la même partout sauf seat, la place de cet écran.
   * link : { sendOrder(ordre), sendPace(rythme), sendCheck(pas, empreinte), isHost() }. Les ordres reviennent du relais par shared.receiveTurn.
   */
  joinTable(table, link) {
    this.world.table = table;
    this.shared = new SharedMatch(this, link);
    this.applyPace({ paused: false, speed: 1 });
  }

  get canSetPace() {
    return !this.shared || this.shared.link.isHost();
  }

  /** Pause ou vitesse voulues par le joueur : immédiates en solo ; à plusieurs, l'hôte seul les demande au relais. */
  requestPace(patch) {
    const pace = { paused: this.paused, speed: this.speed, ...patch };
    if (!this.shared) this.applyPace(pace);
    else if (this.canSetPace) this.shared.link.sendPace(pace);
  }

  applyPace({ paused, speed }) {
    this.world.paused = paused;
    this.world.speed = speed;
  }

  /** Passage obligé de toute action du joueur de cet écran ; renvoie true si l'ordre a pris effet, ou s'il est parti au relais. */
  command(raw) {
    const command = cleanCommand(raw);
    if (!command || !this.world.player) return false;
    if (!this.shared) return this.receiveCommand(this.world.player.id, command);
    if (!this.shared.acceptsOrders) return false;
    this.shared.link.sendOrder(command);
    return true;
  }

  /** Applique l'ordre d'un humain, d'ici ou d'ailleurs. À plusieurs : au même pas de simulation et dans le même ordre partout. */
  receiveCommand(humanId, raw) {
    const command = cleanCommand(raw);
    const human = this.world.getEntity(humanId);
    if (!command || !human) return false;
    const before = this.world.state;
    const res = applyCommand(this.world, human, command, this._toastFn);
    if (command.type === 'surrender' && res.ok && human.isPlayer) endMatch(this.world, 'defeat', this._onOutcome, 'surrender');
    if (this._onCommand && human.isPlayer) this._onCommand(command, res);
    this._announceStart(before);
    return res.ok;
  }

  _announceStart(before) {
    if (before === 'SPAWN' && this.world.state === 'PLAYING' && this._onStart) this._onStart();
  }

  toast(msg, opts = null) {
    // Après un abandon, le pays n'est plus le nôtre : seules les nouvelles du monde nous parviennent
    if (this.world.player?.hasResigned && opts?.scope !== 'world') return;
    const options = this.shared ? this.shared.filterNotice(opts) : opts;
    if (this._onToast && (options || !this.shared)) this._onToast(msg, options);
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

  /** Prépare la partie à venir pendant les temps morts ; true quand il ne reste rien à faire. */
  prepareAhead(budgetMs) {
    return prepareAhead(this.world, budgetMs);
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
        ensureNaval(this.world);
      }
      if (nextState === 'SPAWN') {
        populateWorldFactions(this.world, this.world.table?.matchSeed);
      }
    }
  }

  setState(nextState) {
    const prev = this.world.state;
    this.world.state = nextState;
    if (nextState === 'SPAWN' && prev === 'MENU') {
      this.world.ensurePlayBuffers();
      ensureNaval(this.world);
      populateWorldFactions(this.world, this.world.table?.matchSeed);
    } else if (nextState === 'PLAYING') {
      this.world.ensurePlayBuffers();
      ensureNaval(this.world);
    } else if (nextState === 'MENU') {
      if (resetSeaIce(this.world.map)) this.world.naval = null;
      if (this.shared) this.applyPace({ paused: false, speed: 1 });
      this.shared = null;
      this.world.resetToMenuState();
    }
  }

  toggleViewMode() { return cycleViewMode(this.world); }
  setViewMode(mode) { setViewMode(this.world, mode); }
  setClimateLens(lens) { setClimateLens(this.world, lens); }
  cycleClimateLens() { return cycleClimateLens(this.world); }

  isValidSpawnTile(tx, ty) {
    return !this.world.player.alive && isValidSpawnTile(this.world, tx, ty);
  }

  spawnAt(x, y) {
    ensureNaval(this.world);
    return this.command({ type: 'capital', x, y });
  }

  /** Capitale au hasard en solo ; à plusieurs, la simulation l'attribue elle-même à tous (inspectPlacement en suit l'avancement). */
  spawnAtRandom() {
    if (this.isMultiplayer) return false;
    ensureNaval(this.world);
    const before = this.world.state;
    const ok = foundCapitalsAtRandom(this.world, this._toastFn);
    this._announceStart(before);
    return ok;
  }

  inspectPlacement() {
    return inspectPlacement(this.world);
  }

  launchExpansion(targetX, targetY) {
    return this.command(readMapClick(this.world, targetX, targetY, this.world.attackRatio, this._toastFn));
  }

  /** Arrête les offensives du joueur d'un front (clic long sur sa pastille) ; renvoie true si au moins une est annulée. */
  stopPlayerFront(waveIds) {
    return this.command({ type: 'haltFront', waveIds });
  }

  inspectNavalTarget(rawX, rawY) {
    return inspectNavalTarget(this.world, rawX, rawY);
  }

  sendPlayerBoat(targetId, x, y) {
    return this.command({ type: 'boat', targetId, x, y, ratio: this.world.attackRatio });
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

  /** Clic gauche sur une unité du joueur en route : demi-tour, ou reprise de la route ; true si le clic en a visé une. */
  recallPlayerUnitAt(wx, wy, reach = 0) {
    const hit = this.isMatchInProgress() ? findPlayerUnitAt(this.world, wx, wy, reach) : null;
    if (hit) this.command({ type: 'recall', unit: hit.unit, id: hit.id });
    return Boolean(hit);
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
    return this.command({ type: 'alliance', targetId });
  }

  requestPlayerTruce(targetId) {
    return this.command({ type: 'truce', targetId });
  }

  betrayPlayerAlliance(targetId) {
    return this.command({ type: 'betray', targetId });
  }

  inspectSpyTarget(targetId) {
    return inspectSpyTarget(this.world, this.world.player, this.world.getEntity(targetId));
  }

  sendPlayerSpy(targetId) {
    return this.command({ type: 'spy', targetId });
  }

  respondToDiplomacyOffer(offerId, accepted) {
    return this.command({ type: 'answer', offerId, accepted });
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

  // tile : case visée chez l'allié ; dans une poche encerclée, c'est elle qui reçoit les renforts
  inspectReinforceTarget(targetId, tile) {
    const target = this.world.getEntity(targetId);
    return inspectReinforceTarget(this.world, this.world.player, target, this.world.attackRatio, tile);
  }

  sendPlayerContingent(targetId, { x, y }) {
    return this.command({ type: 'contingent', x, y, targetId, ratio: this.world.attackRatio });
  }

  update(dt) {
    if (this.shared) {
      this.shared.advance(dt);
      return;
    }
    const w = this.world;
    // En solo, le temps attend que la capitale soit posée ; à plusieurs, ce choix a un délai
    if (w.state !== 'PLAYING' || w.paused || !w.map) return;

    w._tickAccum += dt * w.speed;

    while (w._tickAccum >= TICK_STEP) {
      w._tickAccum -= TICK_STEP;
      this.stepSimulation();
    }
  }

  /** Un pas de simulation, de durée fixe. */
  stepSimulation() {
    const before = this.world.state;
    advanceTick(this.world, this.ai, this._toastFn, this._onOutcome);
    this._announceStart(before);
  }
}

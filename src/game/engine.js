/**
 * Rôle : Façade coordinatrice GameEngine : cadence de la simulation (15 pas/s en solo, tours du relais à plusieurs), passage unique des ordres de tous les humains, vue et lecture de l'Atlas affichées.
 * Exports : GameEngine.
 * Dépendances : constants, state/view-mode, player-view (lecture de la partie), tick, capitals, world-setup, commands, outcome, match-prep, shared-match, sea-ice, unit-recall, vision, ai.
 */

import { TICK_STEP } from '../config/constants.js';
import { cycleClimateLens, cycleViewMode, setClimateLens, setViewMode } from '../state/view-mode.js';
import { AIController } from './ai.js';
import { foundCapitalsAtRandom } from './capitals.js';
import { applyCommand, cleanCommand, readMapClick } from './commands.js';
import { ensureNaval, prepareAhead } from './match-prep.js';
import { endMatch } from './outcome.js';
import { PlayerView } from './player-view.js';
import { resetSeaIce } from './sea-ice.js';
import { SharedMatch } from './shared-match.js';
import { advanceTick } from './tick.js';
import { findPlayerUnitAt } from './unit-recall.js';
import { refreshShown } from './vision.js';
import { populateWorldFactions } from './world-setup.js';

export class GameEngine extends PlayerView {
  constructor() {
    super();
    this.ai = new AIController();
    this._onToast = null;
    this._onOutcome = null;
    this._onCommand = null;
    this._onStart = null;
    this.shared = null; // cadence d'une partie à plusieurs (SharedMatch), null en solo
    this._toastFn = (msg, opts) => this.toast(msg, opts);
  }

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
    // Dans le brouillard, on n'apprend rien de factions jamais rencontrées
    if (opts?.about && !opts.about.every((ent) => this.hasMetPlayer(ent))) return;
    const options = this.shared ? this.shared.filterNotice(opts) : opts;
    if (this._onToast && (options || !this.shared)) this._onToast(msg, options);
  }

  setDifficulty(difficulty) {
    this.world.difficulty = difficulty;
  }

  setPlayerColor(colorId) {
    this.world.setPlayerColor(colorId);
  }

  /** Nom du joueur en solo, pris à l'ouverture de la prochaine partie ; '' : « VOUS ». */
  setPlayerName(name) {
    this.world.playerName = name;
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

  launchExpansion(targetX, targetY) {
    return this.command(readMapClick(this.world, targetX, targetY, this.world.attackRatio, this._toastFn));
  }

  /** Arrête les offensives du joueur d'un front (clic long sur sa pastille) ; renvoie true si au moins une est annulée. */
  stopPlayerFront(waveIds) {
    return this.command({ type: 'haltFront', waveIds });
  }

  sendPlayerBoat(targetId, x, y) {
    return this.command({ type: 'boat', targetId, x, y, ratio: this.world.attackRatio });
  }

  /** Clic gauche sur une unité du joueur en route : demi-tour, ou reprise de la route ; true si le clic en a visé une. */
  recallPlayerUnitAt(wx, wy, reach = 0) {
    const hit = this.isMatchInProgress() ? findPlayerUnitAt(this.world, wx, wy, reach) : null;
    if (hit) this.command({ type: 'recall', unit: hit.unit, id: hit.id });
    return Boolean(hit);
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

  sendPlayerSpy(targetId) {
    return this.command({ type: 'spy', targetId });
  }

  respondToDiplomacyOffer(offerId, accepted) {
    return this.command({ type: 'answer', offerId, accepted });
  }

  sendPlayerContingent(targetId, { x, y }) {
    return this.command({ type: 'contingent', x, y, targetId, ratio: this.world.attackRatio });
  }

  update(dt) {
    if (this.shared) this.shared.advance(dt);
    else this._advanceAlone(dt);
    refreshShown(this.world);
  }

  _advanceAlone(dt) {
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

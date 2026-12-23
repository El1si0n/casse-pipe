/**
 * Rôle : Cadence d'une partie à plusieurs : tours reçus du relais mis en file, joués au rythme de l'horloge locale avec une petite avance contre les à-coups du réseau ; reprise d'une partie manquée.
 * Exports : SharedMatch.
 * Dépendances : src/config/constants.js, network.js, state-hash.js (reçoit le moteur).
 */

import { TICK_STEP } from '../config/constants.js';
import { CHECK_TICKS } from '../config/network.js';
import { hashState } from './state-hash.js';

// Avance gardée en réserve : un tour du relais (2 pas, 133 ms) absorbe ses retards ordinaires
const RESERVE_TICKS = 2;
// Au-delà de la réserve et de cette marge, la partie accélère un peu pour rattraper les autres
const SLACK_TICKS = 2;
const CATCH_UP_PER_TICK = 0.08;
// Gros retard : temps de calcul accordé par image pour le résorber sans figer l'écran, plus long si les images se font rares
const FRAME_BUDGET_MS = 24;
const FRAME_SHARE = 0.6;
// Sans aucune image pendant ce temps, l'onglet est en arrière-plan : la partie avance au rythme des tours reçus
const NO_FRAME_MS = 1000;
// Temps de calcul par tour reçu, dans ce cas : le relais en envoie un toutes les 133 ms
const HIDDEN_BUDGET_MS = 90;
// Reprise d'une partie : au-delà de ce retard (10 s), elle est rejouée aussi vite que possible, sans ses dépêches
const REPLAY_TICKS = 150;
// L'essentiel du temps va alors au calcul : l'écran, réduit à quelques images par seconde, ne montre que l'avancement
const REPLAY_BUDGET_MS = 150;
const REPLAY_BUDGET_MAX_MS = 400;
const REPLAY_SHARE = 0.75;
// Pendant une reprise, une empreinte sur dix suffit
const REPLAY_CHECK_TICKS = CHECK_TICKS * 10;

export class SharedMatch {
  constructor(engine, link) {
    this.engine = engine;
    this.link = link;
    this.turns = [];
    this.pending = 0; // pas reçus et pas encore joués
    this.accum = 0;
    this.isBuffering = true;
    this.lastFrame = performance.now();
    // Tout ce qui a été reçu : le relais renvoie la suite à partir de là après une coupure
    this.received = { ticks: 0, orders: 0 };
    this.replayTotal = 0; // non nul pendant une reprise
    this.trouble = ''; // 'cut' : connexion perdue ; 'astray' : calcul différent des autres joueurs
  }

  get isReplaying() {
    return this.replayTotal > 0;
  }

  /** Un ordre donné maintenant se perdrait (coupure), ou viserait une situation dépassée (reprise). */
  get acceptsOrders() {
    return !this.isReplaying && this.trouble !== 'cut';
  }

  /** Part de la reprise déjà rejouée, de 0 à 1. */
  get replayProgress() {
    return this.isReplaying ? Math.min(1, Math.max(0, 1 - this.pending / this.replayTotal)) : 1;
  }

  /** Historique manqué : orders ([[pas, place, ordre], …]) jusqu'au pas endTick, à la suite de ce qui est déjà reçu. */
  receivePast(endTick, orders) {
    let due = [];
    const pushTo = (tick) => {
      const ticks = Math.max(0, tick - this.received.ticks);
      this.turns.push({ ticks, orders: due });
      this.pending += ticks;
      this.received.ticks += ticks;
      this.received.orders += due.length;
      due = [];
    };
    for (const [tick, seat, command] of orders) {
      if (tick > this.received.ticks) pushTo(tick);
      due.push([seat, command]);
    }
    pushTo(endTick);
    if (this.pending > REPLAY_TICKS) this.replayTotal = this.pending;
  }

  /** Tour du relais : orders ([[place, ordre], …]) s'appliquent avant ses pas, dans cet ordre, sur toutes les machines. */
  receiveTurn(ticks, orders = []) {
    this.turns.push({ ticks, orders });
    this.pending += ticks;
    this.received.ticks += ticks;
    this.received.orders += orders.length;
    if (performance.now() - this.lastFrame > NO_FRAME_MS) this.drain(HIDDEN_BUDGET_MS);
  }

  /** Une image affichée. */
  advance(dt) {
    const now = performance.now();
    const sinceFrame = now - this.lastFrame;
    this.lastFrame = now;
    if (!this.isReady()) return;
    if (this.isReplaying) {
      this.drain(Math.max(REPLAY_BUDGET_MS, Math.min(REPLAY_BUDGET_MAX_MS, sinceFrame * REPLAY_SHARE)));
      return;
    }
    const { paused, speed } = this.engine;
    if (this.isBuffering && !paused && this.pending <= RESERVE_TICKS) return;
    this.isBuffering = false;

    const late = Math.max(0, this.pending - RESERVE_TICKS - SLACK_TICKS);
    this.accum += dt * speed * (1 + late * CATCH_UP_PER_TICK);
    const deadline = now + Math.max(FRAME_BUDGET_MS, Math.min(NO_FRAME_MS, sinceFrame) * FRAME_SHARE);
    while (this.accum >= TICK_STEP && this.pending > 0 && performance.now() < deadline) {
      this.accum -= TICK_STEP;
      this.playTick();
    }
    if (this.pending === 0) {
      this.accum = 0;
      this.isBuffering = true;
    } else {
      this.accum = Math.min(this.accum, TICK_STEP);
    }
    this.openIdleTurns();
  }

  /** Joue d'affilée ce qui est arrivé, dans la limite d'un temps de calcul. */
  drain(budgetMs) {
    if (!this.isReady()) return;
    const deadline = performance.now() + budgetMs;
    while (this.pending > 0 && performance.now() < deadline) this.playTick();
    if (this.pending > RESERVE_TICKS) return;
    if (this.isReplaying) {
      this.replayTotal = 0;
      this.engine.territoryDirty = true;
    }
    this.openIdleTurns();
  }

  // La carte de la partie peut encore être en cours de génération : les tours attendent
  isReady() {
    return this.engine.state !== 'MENU' && this.engine.map !== null;
  }

  playTick() {
    this.openIdleTurns();
    const turn = this.turns[0];
    this.applyOrders(turn);
    turn.ticks--;
    this.pending--;
    if (turn.ticks === 0) this.turns.shift();
    this.engine.stepSimulation();
    this.reportHash();
  }

  // Empreinte régulière, que le relais compare à celles des autres machines
  reportHash() {
    const { world } = this.engine;
    const tick = world._simTick;
    if (world.state !== 'PLAYING' || tick === 0 || tick % (this.isReplaying ? REPLAY_CHECK_TICKS : CHECK_TICKS) !== 0) return;
    this.link.sendCheck(tick, hashState(world));
  }

  /** Options d'un message du jeu : pendant une reprise, tout va au journal sans dépêche ; null s'il n'a plus lieu d'être. */
  filterNotice(opts) {
    if (!this.isReplaying) return opts || {};
    return opts?.feedback ? null : { ...opts, logOnly: true };
  }

  // Tours sans aucun pas : ordres donnés pendant une pause
  openIdleTurns() {
    while (this.turns.length > 0 && this.turns[0].ticks === 0) this.applyOrders(this.turns.shift());
  }

  applyOrders(turn) {
    const { orders } = turn;
    turn.orders = [];
    for (const [seat, command] of orders) {
      const human = this.engine.humans[seat];
      if (human) this.engine.receiveCommand(human.id, command);
    }
  }
}

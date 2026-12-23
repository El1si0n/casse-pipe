/**
 * Rôle : Cadence d'une partie à plusieurs : tours reçus du relais mis en file, joués au rythme de l'horloge locale avec une petite avance contre les à-coups du réseau.
 * Exports : SharedMatch.
 * Dépendances : src/config/constants.js (reçoit le moteur).
 */

import { TICK_STEP } from '../config/constants.js';

// Avance gardée en réserve : un tour du relais (2 pas, 133 ms) absorbe ses retards ordinaires
const RESERVE_TICKS = 2;
// Au-delà de la réserve et de cette marge, la partie accélère un peu pour rattraper les autres
const SLACK_TICKS = 2;
const CATCH_UP_PER_TICK = 0.08;
// Gros retard (onglet resté caché) : temps de calcul accordé par image pour le résorber sans figer l'écran
const FRAME_BUDGET_MS = 24;
// Sans aucune image pendant ce temps, l'onglet est en arrière-plan : la partie avance au rythme des tours reçus
const NO_FRAME_MS = 1000;

export class SharedMatch {
  constructor(engine, link) {
    this.engine = engine;
    this.link = link;
    this.turns = [];
    this.pending = 0; // pas reçus et pas encore joués
    this.accum = 0;
    this.isBuffering = true;
    this.lastFrame = performance.now();
  }

  /** Tour du relais : orders ([[place, ordre], …]) s'appliquent avant ses pas, dans cet ordre, sur toutes les machines. */
  receiveTurn(ticks, orders = []) {
    this.turns.push({ ticks, orders });
    this.pending += ticks;
    if (performance.now() - this.lastFrame > NO_FRAME_MS) this.drain();
  }

  /** Une image affichée. */
  advance(dt) {
    this.lastFrame = performance.now();
    if (!this.isReady()) return;
    const { paused, speed } = this.engine;
    if (this.isBuffering && !paused && this.pending <= RESERVE_TICKS) return;
    this.isBuffering = false;

    const late = Math.max(0, this.pending - RESERVE_TICKS - SLACK_TICKS);
    this.accum += dt * speed * (1 + late * CATCH_UP_PER_TICK);
    const deadline = performance.now() + FRAME_BUDGET_MS;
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

  /** Joue d'un coup tout ce qui est arrivé. */
  drain() {
    if (!this.isReady()) return;
    while (this.pending > 0) this.playTick();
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

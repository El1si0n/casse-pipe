/**
 * Rôle : Une partie en cours vue du relais : tours d'ordres au bon rythme, pause, historique des ordres pour un joueur qui revient, comparaison des empreintes envoyées par les machines.
 * Exports : Partie.
 * Dépendances : aucune ; salon.js fournit l'horloge, l'envoi et la liste des joueurs présents.
 */

const MAX_ORDERS_PER_TURN = 16;

// Un tour porte 2 pas de simulation (1/15 s chacun) : les ordres partent toutes les 133 ms à vitesse normale
const TURN_TICKS = 2;
const TURN_MS = (TURN_TICKS * 1000) / 15;
const SPEEDS = [0.5, 1, 2];
// Retard rattrapé au plus après un blocage du relais : au-delà, la partie reprend simplement plus tard
const MAX_LATE_MS = 1000;

const IDLE_BEAT_MS = 5000;
const MAX_PAUSE_MS = 30 * 60000;
const MAX_MATCH_MS = 6 * 3600000;

// Historique : au-delà de ce volume (jamais atteint en jouant), il est abandonné et plus personne ne peut revenir
const MAX_LOG_CHARS = 8000000;
const LOG_CHUNK = 400;
// Contrôles gardés en attente des machines en retard avant d'être tranchés sans elles
const MAX_PENDING_CHECKS = 6;
const REPLAY_WAIT_MS = 10000;

export class Partie {
  /**
   * seats : [{ id, name, color, key }], dans l'ordre de la table ; l'identifiant change quand un joueur revient, jamais le rang.
   * on : { send(message) à tous les présents, sweep(maintenant) à chaque battement, isEmpty(), isHere(id), isHost(id), expire() }.
   */
  constructor({ seats, setup, now, after, on }) {
    this.seats = seats;
    this.setup = setup;
    this.now = now;
    this.after = after;
    this.on = on;
    this.matchSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.ticks = 0;
    this.orders = [];
    this.counts = new Map();
    this.log = []; // [pas écoulés, place, ordre] de tout ce qui a été envoyé
    this.logChars = 0;
    this.paused = false;
    this.speed = 1;
    this.startedAt = this.due = now();
    this.pausedAt = 0;
    this.cancel = null;
    this.isOver = false;
    this.pendingChecks = new Map();
    this.agreed = new Map();
    this.replayedAt = new Map();
  }

  get opening() {
    const seats = this.seats.map(({ id, name, color }) => ({ id, name, color }));
    return { t: 'start', matchSeed: this.matchSeed, setup: this.setup, seats };
  }

  seatOf(id) {
    return this.seats.findIndex((s) => s.id === id);
  }

  start() {
    this.on.send(this.opening);
    this.beat();
  }

  stop() {
    this.isOver = true;
    this.cancel?.();
  }

  /** Ordre d'un joueur ; ceux du relais lui-même (départ, retour) ne sont pas comptés. */
  receiveOrder(id, command) {
    const count = this.counts.get(id) || 0;
    if (count >= MAX_ORDERS_PER_TURN) return;
    this.counts.set(id, count + 1);
    this.addOrder(this.seatOf(id), command);
  }

  addOrder(seat, command) {
    this.orders.push([seat, command]);
    // En pause, l'ordre s'applique quand même tout de suite, comme en solo : un tour sans aucun pas
    if (this.paused) this.sendTurn(0);
  }

  sendTurn(ticks) {
    const turn = { t: 'turn', k: ticks };
    if (this.orders.length > 0) turn.o = this.orders;
    for (const [seat, command] of this.orders) this.remember(seat, command);
    this.ticks += ticks;
    this.orders = [];
    this.counts.clear();
    this.on.send(turn);
  }

  remember(seat, command) {
    if (!this.log) return;
    this.log.push([this.ticks, seat, command]);
    this.logChars += JSON.stringify(command).length + 16;
    if (this.logChars > MAX_LOG_CHARS) this.log = null;
  }

  setPace(paused, speed) {
    const now = this.now();
    if (paused && !this.paused) this.pausedAt = now;
    this.paused = paused;
    if (SPEEDS.includes(speed)) this.speed = speed;
    this.on.send(this.pace);
    // Un intervalle entier avant le tour suivant : changer de rythme n'avance jamais la partie
    this.wake();
  }

  get pace() {
    return { t: 'pace', paused: this.paused, speed: this.speed };
  }

  /** Relance le battement après un changement de rythme, ou quand un joueur revient dans une partie désertée. */
  wake() {
    const now = this.now();
    this.due = now + (this.paused ? IDLE_BEAT_MS : TURN_MS / this.speed);
    this.schedule(now);
  }

  schedule(now) {
    this.cancel?.();
    this.cancel = this.after(Math.max(0, this.due - now), () => this.beat());
  }

  // Battement de la partie. Il continue pendant une pause : un relais sans rien de programmé s'endort et oublie tout
  beat() {
    const now = this.now();
    this.on.sweep(now);
    if (this.isOver) return;
    if (now - this.startedAt > MAX_MATCH_MS || (this.paused && now - this.pausedAt > MAX_PAUSE_MS)) {
      this.on.expire();
      return;
    }
    // Plus personne de connecté : la partie attend, le temps que quelqu'un revienne
    if (this.paused || this.on.isEmpty()) {
      this.due = now + IDLE_BEAT_MS;
    } else {
      this.sendTurn(TURN_TICKS);
      this.due = Math.max(this.due, now - MAX_LATE_MS) + TURN_MS / this.speed;
    }
    this.schedule(now);
  }

  /**
   * Messages qui remettent un joueur à jour : seulement ce qu'il a manqué s'il a gardé sa partie (ticks pas et orders ordres reçus),
   * sinon la partie depuis son ouverture. À n'appeler qu'avec un historique (log) intact.
   */
  catchUp(ticks, orders) {
    const isIntact = Number.isInteger(ticks) && Number.isInteger(orders)
      && ticks >= 0 && ticks <= this.ticks && orders >= 0 && orders <= this.log.length;
    const messages = isIntact ? [this.pace] : [this.opening, this.pace];
    let from = isIntact ? orders : 0;
    for (; this.log.length - from > LOG_CHUNK; from += LOG_CHUNK) {
      const part = this.log.slice(from, from + LOG_CHUNK);
      messages.push({ t: 'past', k: part[LOG_CHUNK - 1][0], o: part });
    }
    messages.push({ t: 'past', k: this.ticks, o: this.log.slice(from) });
    return messages;
  }

  /** Partie entière redemandée par un joueur dont le calcul s'est écarté ; rien si la demande est trop rapprochée ou l'historique perdu. */
  replayFor(id) {
    const now = this.now();
    if (!this.log || now - (this.replayedAt.get(id) ?? -Infinity) < REPLAY_WAIT_MS) return [];
    this.replayedAt.set(id, now);
    return this.catchUp(-1, -1);
  }

  /** Empreinte de la partie d'un joueur à un pas donné ; renvoie les places dont le calcul s'est écarté des autres. */
  check(id, tick, hash) {
    if (!Number.isInteger(tick) || !Number.isInteger(hash) || tick <= 0 || tick > this.ticks) return [];
    const seat = this.seatOf(id);
    if (this.agreed.has(tick)) return this.agreed.get(tick) === hash ? [] : [seat];
    let votes = this.pendingChecks.get(tick);
    if (!votes) this.pendingChecks.set(tick, (votes = new Map()));
    votes.set(seat, hash);
    if (this.seats.every((s, i) => votes.has(i) || !this.on.isHere(s.id))) return this.settle(tick);
    return this.pendingChecks.size > MAX_PENDING_CHECKS ? this.settle(this.pendingChecks.keys().next().value) : [];
  }

  // La majorité fait foi ; à égalité, le groupe de l'hôte
  settle(tick) {
    const votes = this.pendingChecks.get(tick);
    this.pendingChecks.delete(tick);
    const weights = new Map();
    for (const [seat, hash] of votes) {
      weights.set(hash, (weights.get(hash) || 0) + (this.on.isHost(this.seats[seat].id) ? 1.5 : 1));
    }
    const [best] = [...weights].reduce((a, b) => (b[1] > a[1] ? b : a));
    this.agreed.set(tick, best);
    return [...votes].filter(([, hash]) => hash !== best).map(([seat]) => seat);
  }
}

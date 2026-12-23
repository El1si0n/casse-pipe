/**
 * Rôle : Client d'un salon : messages échangés avec le relais, dernier état connu du salon, surveillance et rétablissement de la connexion.
 * Exports : RoomClient.
 * Dépendances : src/config/constants.js, network.js, relay-socket.js, room-setup.js.
 */

import { GAME_VERSION, SPEED_STEPS } from '../config/constants.js';
import { HEARTBEAT_MS, IDLE_SILENCE_MS, MATCH_SILENCE_MS, RETRY_FOR_MS, RETRY_MS, WATCH_MS } from '../config/network.js';
import { openRelaySocket } from './relay-socket.js';
import { cleanPlayerName, cleanSetup } from './room-setup.js';

const isSeat = (v) => v !== null && typeof v === 'object' && typeof v.id === 'string';

function readSeats(list) {
  return Array.isArray(list)
    ? list.filter(isSeat).map((p) => ({ id: p.id, name: cleanPlayerName(p.name), color: String(p.color), ready: p.ready === true, away: p.away === true }))
    : [];
}

export class RoomClient {
  /**
   * on.room(salon), on.start(table, réglages), on.turn(pas, ordres), on.pace(rythme) suivent le relais ;
   * on.past(pas, ordres) apporte l'historique manqué, on.desync(pas) signale une partie qui s'écarte des autres.
   * on.aim(rang, x, y) donne la case visée par un autre joueur pendant le choix des capitales.
   * on.cut() annonce une coupure en pleine partie, que ce client tente de réparer ; on.lost(raison) une fin que le joueur n'a pas demandée.
   * on.position() donne { ticks, orders } déjà reçus si la partie est toujours là, sinon null.
   */
  constructor(on) {
    this.on = on;
    this.socket = null;
    this.room = null;
    this.watch = 0;
    this.retry = 0;
    this.retryUntil = 0; // non nul : coupure en cours de réparation
    this.lastHeard = 0;
    this.lastBeat = 0;
    this.isPaused = false;
  }

  /** Salon rejoint, demandé, ou en train d'être retrouvé après une coupure. */
  get isConnected() {
    return this.socket !== null || this.retryUntil !== 0;
  }

  get isHost() {
    return this.room !== null && this.room.hostId === this.room.you;
  }

  create(profile) {
    this.enter('/nouveau', profile);
  }

  join(code, profile) {
    this.enter(`/rejoindre/${encodeURIComponent(code)}`, profile);
  }

  /** Revient dans une partie quittée sans adieu (page rechargée) ; seat : { code, key }. */
  comeBack({ code, key }, profile) {
    this.enter(`/rejoindre/${encodeURIComponent(code)}`, profile, key);
  }

  enter(path, profile, key = '') {
    this.leave();
    this.profile = profile;
    this.open(path, key);
  }

  open(path, key) {
    const socket = openRelaySocket(path);
    this.socket = socket;
    this.lastHeard = this.lastBeat = performance.now();
    socket.onopen = () => {
      if (this.socket === socket) this.send({ t: 'hello', version: GAME_VERSION, ...this.profile, ...(key && { key, ...this.on.position() }) });
    };
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.receive(data);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.drop();
    };
    clearInterval(this.watch);
    this.watch = setInterval(() => this.beat(), WATCH_MS);
  }

  hangUp() {
    const { socket } = this;
    this.socket = null;
    clearInterval(this.watch);
    clearTimeout(this.retry);
    socket?.close();
  }

  /** Départ voulu : le relais n'attendra pas de retour. */
  leave() {
    if (this.room) this.send({ t: 'bye' });
    this.hangUp();
    this.room = null;
    this.retryUntil = 0;
    this.isPaused = false;
  }

  lose(reason) {
    this.hangUp();
    this.leave();
    this.on.lost(reason);
  }

  // Connexion tombée : en pleine partie, on essaie de la rétablir
  drop() {
    if (this.room === null || this.room.phase !== 'match') {
      this.lose(this.room ? 'lost' : 'unreachable');
      return;
    }
    const now = performance.now();
    this.hangUp();
    if (this.retryUntil === 0) {
      this.retryUntil = now + RETRY_FOR_MS;
      this.on.cut();
    } else if (now > this.retryUntil) {
      this.lose('lost');
      return;
    }
    const { code, key } = this.room;
    this.retry = setTimeout(() => this.open(`/rejoindre/${code}`, key), RETRY_MS);
  }

  beat() {
    const now = performance.now();
    const inMatch = this.room !== null && this.room.phase === 'match';
    const isUrgent = this.room === null || this.retryUntil !== 0 || (inMatch && !this.isPaused);
    if (now - this.lastHeard > (isUrgent ? MATCH_SILENCE_MS : IDLE_SILENCE_MS)) {
      this.drop();
      return;
    }
    if (this.room === null || now - this.lastBeat < HEARTBEAT_MS) return;
    this.lastBeat = now;
    this.sendText('ping');
    // Le battement simple ne réveille pas le relais : en partie, il doit savoir qui est encore là
    if (inMatch) this.send({ t: 'alive' });
  }

  send(msg) {
    this.sendText(JSON.stringify(msg));
  }

  sendText(text) {
    try {
      this.socket?.send(text);
    } catch {} // connexion pas encore ouverte ou déjà fermée
  }

  sendProfile(profile) { this.send({ t: 'me', ...profile }); }
  sendSetup(setup) { this.send({ t: 'setup', setup }); }
  sendReady() { this.send({ t: 'ready', rev: this.room.rev }); }
  sendStart() { this.send({ t: 'start' }); }
  sendOrder(command) { this.send({ t: 'order', c: command }); }
  sendPace({ paused, speed }) { this.send({ t: 'pace', paused, speed }); }
  sendLobby() { this.send({ t: 'lobby' }); }
  sendCheck(tick, hash) { this.send({ t: 'check', k: tick, h: hash }); }
  sendAim(x, y) { this.send({ t: 'aim', x, y }); }
  askReplay() { this.send({ t: 'replay' }); }

  receive(data) {
    this.lastHeard = performance.now();
    if (data === 'pong') return;
    let msg = null;
    try {
      msg = JSON.parse(data);
    } catch {}
    if (!msg) return;

    if (msg.t === 'turn') {
      this.on.turn(msg.k === 0 ? 0 : 2, Array.isArray(msg.o) ? msg.o : []);
    } else if (msg.t === 'aim') {
      if ([msg.s, msg.x, msg.y].every(Number.isInteger)) this.on.aim(msg.s, msg.x, msg.y);
    } else if (msg.t === 'past') {
      this.on.past(msg.k >>> 0, Array.isArray(msg.o) ? msg.o : []);
    } else if (msg.t === 'desync') {
      this.on.desync(msg.k >>> 0);
    } else if (msg.t === 'room') {
      this.retryUntil = 0;
      this.room = {
        you: msg.you,
        key: String(msg.key ?? ''),
        code: String(msg.code),
        hostId: msg.hostId,
        rev: msg.rev,
        phase: msg.phase,
        setup: msg.setup ? cleanSetup(msg.setup) : null,
        players: readSeats(msg.players),
      };
      if (msg.phase !== 'match') this.isPaused = false;
      this.on.room(this.room);
    } else if (msg.t === 'start') {
      const seats = readSeats(msg.seats);
      const seat = seats.findIndex((p) => p.id === this.room.you);
      if (seat === -1) return;
      this.room.phase = 'match';
      this.on.start({ matchSeed: msg.matchSeed >>> 0, seats, seat }, cleanSetup(msg.setup));
    } else if (msg.t === 'pace') {
      this.isPaused = msg.paused === true;
      this.on.pace({ paused: this.isPaused, speed: SPEED_STEPS.includes(msg.speed) ? msg.speed : 1 });
    } else if (msg.t === 'refuse') {
      this.lose(String(msg.reason));
    }
  }
}

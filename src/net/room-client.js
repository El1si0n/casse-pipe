/**
 * Rôle : Client d'un salon : messages échangés avec le relais, dernier état connu du salon, surveillance de la connexion.
 * Exports : RoomClient.
 * Dépendances : src/config/constants.js, network.js, relay-socket.js, room-setup.js.
 */

import { GAME_VERSION, SPEED_STEPS } from '../config/constants.js';
import { HEARTBEAT_MS, IDLE_SILENCE_MS, MATCH_SILENCE_MS } from '../config/network.js';
import { openRelaySocket } from './relay-socket.js';
import { cleanPlayerName, cleanSetup } from './room-setup.js';

const isSeat = (v) => v !== null && typeof v === 'object' && typeof v.id === 'string';

function readSeats(list) {
  return Array.isArray(list)
    ? list.filter(isSeat).map((p) => ({ id: p.id, name: cleanPlayerName(p.name), color: String(p.color), ready: p.ready === true }))
    : [];
}

export class RoomClient {
  /**
   * on.room(salon), on.start(table, réglages), on.turn(pas, ordres), on.pace(rythme) suivent le relais ;
   * on.lost(raison) annonce une fin que le joueur n'a pas demandée.
   */
  constructor(on) {
    this.on = on;
    this.socket = null;
    this.room = null;
    this.heartbeat = 0;
    this.lastHeard = 0;
    this.isPaused = false;
  }

  get isConnected() {
    return this.socket !== null;
  }

  get isHost() {
    return this.room !== null && this.room.hostId === this.room.you;
  }

  create(profile) {
    this.connect('/nouveau', profile);
  }

  join(code, profile) {
    this.connect(`/rejoindre/${encodeURIComponent(code)}`, profile);
  }

  connect(path, profile) {
    this.leave();
    const socket = openRelaySocket(path);
    this.socket = socket;
    this.lastHeard = performance.now();
    socket.onopen = () => this.send({ t: 'hello', version: GAME_VERSION, ...profile });
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.receive(data);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.lose(this.room ? 'lost' : 'unreachable');
    };
    this.heartbeat = setInterval(() => this.beat(), HEARTBEAT_MS);
  }

  leave() {
    const { socket } = this;
    this.socket = null;
    this.room = null;
    this.isPaused = false;
    clearInterval(this.heartbeat);
    socket?.close();
  }

  lose(reason) {
    this.leave();
    this.on.lost(reason);
  }

  beat() {
    const inMatch = this.room !== null && this.room.phase === 'match';
    const limit = inMatch && !this.isPaused ? MATCH_SILENCE_MS : IDLE_SILENCE_MS;
    if (performance.now() - this.lastHeard > limit) {
      this.lose(this.room ? 'lost' : 'unreachable');
      return;
    }
    if (this.room === null) return;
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
    } else if (msg.t === 'room') {
      this.room = {
        you: msg.you,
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

/**
 * Rôle : Logique d'un salon privé, sans rien de propre à Cloudflare : joueurs, hôte, réglages partagés, coupures, retours et départs.
 * Exports : Salon, drawCode, readCode.
 * Dépendances : partie.js ; l'hôte technique (index.js en ligne, local.js en local) fournit l'envoi, la sauvegarde et l'horloge.
 */

import { Partie } from './partie.js';

const MAX_PLAYERS = 8;
const NAME_MAX = 28; // même valeur que PLAYER_NAME_MAX dans src/config/network.js
const MAX_MESSAGE = 4096;
const MAX_MESSAGES_PER_SECOND = 40;

const SILENCE_MS = 90000; // joueur muet : sa connexion est tenue pour morte
// Coupure en pleine partie : délai avant que l'IA ne gouverne à la place du joueur. Court, car son pays reste sans défense
// en attendant, et qu'il lui revient de toute façon à son retour
const RETURN_MS = 20000;

// Sans 0, O, 1, I ni L, faciles à confondre à la lecture
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

export function drawCode() {
  const values = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(values, (v) => CODE_LETTERS[v % CODE_LETTERS.length]).join('');
}

/** Code remis en forme, ou '' s'il ne peut désigner aucun salon. */
export function readCode(raw) {
  const code = String(raw).toUpperCase();
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : '';
}

function cleanName(raw) {
  const name = String(raw ?? '').replace(/[^\p{L}\p{N} '._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return !name || name.toUpperCase() === 'VOUS' ? 'Joueur' : name;
}

const cleanWord = (raw) => String(raw ?? '').slice(0, 24);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export class Salon {
  /**
   * post(id, texte) envoie à un joueur, kick(id, raison) coupe sa connexion, save(état) garde le salon (null : l'efface),
   * now() donne l'heure en ms, after(ms, fn) programme un appel et renvoie de quoi l'annuler.
   */
  constructor({ post, kick, save, now, after }) {
    this.host = { post, kick, save, now, after };
    this.state = null;
    this.match = null;
    this.traffic = new Map();
    this.seen = new Map(); // dernier message de chaque connexion
  }

  get isOpen() {
    return this.state !== null;
  }

  open(code) {
    this.state = { code, version: '', hostId: '', setup: null, rev: 0, phase: 'lobby', players: [] };
  }

  /** Reprise après une mise en veille : seuls les joueurs encore connectés restent. Une partie en cours, elle, est perdue. */
  restore(state, connectedIds) {
    if (!state) return;
    this.state = state;
    if (state.phase === 'match') {
      this.dissolve('interrupted');
      return;
    }
    for (const player of [...state.players]) {
      if (!connectedIds.includes(player.id)) this.part(player);
    }
  }

  /** Raison de refuser d'emblée une connexion, ou ''. En pleine partie, seul son premier message dira si c'est un joueur qui revient. */
  refusal() {
    if (!this.state) return 'unknown';
    return this.state.phase === 'lobby' && this.state.players.length >= MAX_PLAYERS ? 'full' : '';
  }

  receive(id, text) {
    if (!this.state) return;
    if (typeof text !== 'string' || text.length > MAX_MESSAGE || this.isFlooding(id)) {
      this.expel(id, 'invalid');
      return;
    }
    let msg = null;
    try {
      msg = JSON.parse(text);
    } catch {}
    if (!isObject(msg)) return;

    const player = this.state.players.find((p) => p.id === id);
    if (!player) {
      if (msg.t === 'hello') this.welcome(id, msg);
      return;
    }
    this.seen.set(id, this.host.now());
    if (msg.t === 'bye') this.part(player, true);
    else if (this.match) this.receiveInMatch(player, msg);
    else this.receiveInLobby(player, msg);
  }

  isFlooding(id) {
    const now = this.host.now();
    let t = this.traffic.get(id);
    if (!t || now - t.since >= 1000) this.traffic.set(id, (t = { since: now, count: 0 }));
    return ++t.count > MAX_MESSAGES_PER_SECOND;
  }

  welcome(id, msg) {
    const { state } = this;
    const version = cleanWord(msg.version);
    // Deux versions du jeu ne calculeraient pas la même partie
    const refusal = this.refusal() || (state.players.length > 0 && version !== state.version ? 'version' : '');
    if (refusal) {
      this.expel(id, refusal);
      return;
    }
    if (this.match) {
      this.bringBack(id, msg);
      return;
    }
    if (state.players.length === 0) {
      state.version = version;
      state.hostId = id;
    }
    // key : secret remis à ce seul joueur, qui prouve que la place est la sienne quand il revient
    state.players.push({
      id, key: crypto.randomUUID(), name: this.freeName(id, msg.name), color: cleanWord(msg.color), ready: false, away: 0,
    });
    this.shareRoom();
  }

  /** Joueur de cette partie qui se reconnecte : il reprend sa place, et son pays si l'IA le gouvernait. */
  bringBack(id, msg) {
    const { state, match } = this;
    const seat = match.seats.find((s) => s.key && s.key === msg.key);
    if (!seat || !match.log) {
      this.expel(id, 'started');
      return;
    }
    const oldId = seat.id;
    let player = state.players.find((p) => p.id === oldId);
    const wasReplaced = !player;
    const wasHere = Boolean(player) && !player.away;
    if (wasReplaced) state.players.push((player = { key: seat.key, name: seat.name, color: seat.color, ready: true }));
    player.id = seat.id = id;
    player.away = 0;
    if (state.hostId === oldId) state.hostId = id;
    this.seen.set(id, this.host.now());
    this.forget(oldId);
    // Ancienne connexion restée ouverte (coupure pas encore constatée, ou partie reprise dans un autre onglet)
    if (wasHere) {
      this.post(oldId, { t: 'refuse', reason: 'replaced' });
      this.host.kick(oldId, 'replaced');
    }
    this.shareRoom();
    for (const message of match.catchUp(msg.ticks, msg.orders)) this.post(id, message);
    if (wasReplaced) match.addOrder(match.seatOf(id), { type: 'back' });
    match.wake();
  }

  freeName(id, raw) {
    const name = cleanName(raw);
    const isTaken = (n) => this.state.players.some((p) => p.id !== id && p.name.toUpperCase() === n.toUpperCase());
    let free = name;
    for (let i = 2; isTaken(free); i++) free = `${name.slice(0, NAME_MAX - 2)} ${i}`;
    return free;
  }

  receiveInLobby(player, msg) {
    const { state } = this;
    const isHost = player.id === state.hostId;
    if (msg.t === 'me') {
      player.name = this.freeName(player.id, msg.name);
      player.color = cleanWord(msg.color);
    } else if (msg.t === 'setup' && isHost && isObject(msg.setup)) {
      state.setup = msg.setup;
      state.rev++;
      for (const p of state.players) p.ready = false;
    } else if (msg.t === 'ready' && msg.rev === state.rev && !player.ready) {
      player.ready = true;
    } else if (msg.t === 'start' && isHost && this.canStart()) {
      this.startMatch();
      return;
    } else {
      return;
    }
    this.shareRoom();
  }

  canStart() {
    const { players, setup } = this.state;
    return setup !== null && players.length >= 2 && players.every((p) => p.ready);
  }

  startMatch() {
    const { state } = this;
    const now = this.host.now();
    state.phase = 'match';
    for (const { id } of state.players) this.seen.set(id, now);
    this.match = new Partie({
      seats: state.players.map(({ id, key, name, color }) => ({ id, key, name, color })),
      setup: state.setup,
      now: this.host.now,
      after: this.host.after,
      on: {
        send: (msg) => this.broadcast(msg),
        sweep: (at) => this.sweep(at),
        isEmpty: () => this.present.length === 0,
        isHere: (id) => this.present.some((p) => p.id === id),
        isHost: (id) => id === state.hostId,
        expire: () => this.dissolve('idle'),
      },
    });
    this.host.save(state);
    this.match.start();
  }

  receiveInMatch(player, msg) {
    const { match, state } = this;
    const isHost = player.id === state.hostId;
    if (msg.t === 'order' && isObject(msg.c)) {
      match.receiveOrder(player.id, msg.c);
    } else if (msg.t === 'pace' && isHost) {
      match.setPace(msg.paused === true, msg.speed);
    } else if (msg.t === 'aim' && Number.isInteger(msg.x) && Number.isInteger(msg.y)) {
      // Case visée pendant le choix des capitales : simple affichage chez les autres, hors des tours et de l'historique
      this.broadcast({ t: 'aim', s: match.seatOf(player.id), x: msg.x, y: msg.y }, player.id);
    } else if (msg.t === 'check') {
      for (const seat of match.check(player.id, msg.k, msg.h)) this.post(match.seats[seat].id, { t: 'desync', k: msg.k });
    } else if (msg.t === 'replay') {
      for (const message of match.replayFor(player.id)) this.post(player.id, message);
    } else if (msg.t === 'lobby' && isHost) {
      this.stopMatch();
      state.phase = 'lobby';
      state.players = this.present;
      for (const p of state.players) p.ready = false;
      this.shareRoom();
    }
  }

  get present() {
    return this.state.players.filter((p) => !p.away);
  }

  // À chaque battement d'une partie : connexions mortes sans le dire, et joueurs coupés depuis trop longtemps
  sweep(now) {
    for (const player of [...this.state.players]) {
      if (!this.state) return;
      if (player.away) {
        if (now - player.away > RETURN_MS) this.part(player);
      } else if (now - this.seen.get(player.id) > SILENCE_MS) {
        this.host.kick(player.id, 'silent');
        this.cut(player.id);
      }
    }
  }

  stopMatch() {
    this.match?.stop();
    this.match = null;
  }

  /** Connexion fermée sans adieu : en pleine partie, la place reste gardée un moment. */
  cut(id) {
    const { state } = this;
    const player = state?.players.find((p) => p.id === id);
    if (!player) {
      this.forget(id);
      if (state?.players.length === 0) this.close();
    } else if (!this.match) {
      this.part(player);
    } else if (!player.away) {
      player.away = this.host.now();
      this.shareRoom();
    }
  }

  /** Départ d'un joueur : son pays passe à l'IA, l'hôte est remplacé, un salon vide disparaît. Un départ voulu (isFinal) est sans retour. */
  part(player, isFinal = false) {
    const { state, match } = this;
    this.forget(player.id);
    state.players.splice(state.players.indexOf(player), 1);
    if (state.players.length === 0) {
      this.close();
      return;
    }
    if (state.hostId === player.id) state.hostId = (this.present[0] || state.players[0]).id;
    if (match) {
      const seat = match.seatOf(player.id);
      if (isFinal) match.seats[seat].key = '';
      match.addOrder(seat, { type: 'leave' });
    }
    this.shareRoom();
  }

  forget(id) {
    this.traffic.delete(id);
    this.seen.delete(id);
  }

  expel(id, reason) {
    this.post(id, { t: 'refuse', reason });
    this.host.kick(id, reason);
    const player = this.state?.players.find((p) => p.id === id);
    if (player) this.part(player, true);
    else this.cut(id);
  }

  dissolve(reason) {
    const { players } = this.state;
    this.close();
    for (const { id } of players) this.expel(id, reason);
  }

  close() {
    this.stopMatch();
    this.state = null;
    this.host.save(null);
  }

  shareRoom() {
    const { code, hostId, setup, rev, phase, players } = this.state;
    this.host.save(this.state);
    const list = players.map(({ id, name, color, ready, away }) => ({ id, name, color, ready, away: away > 0 }));
    for (const { id, key } of this.present) this.post(id, { t: 'room', you: id, key, code, hostId, setup, rev, phase, players: list });
  }

  post(id, msg) {
    this.host.post(id, JSON.stringify(msg));
  }

  broadcast(msg, exceptId = '') {
    const text = JSON.stringify(msg);
    for (const { id } of this.present) {
      if (id !== exceptId) this.host.post(id, text);
    }
  }
}

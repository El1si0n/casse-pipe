/**
 * Rôle : Logique d'un salon privé, sans rien de propre à Cloudflare : joueurs, hôte, réglages partagés, tours d'ordres numérotés par leur rang d'envoi, pause et départs.
 * Exports : Salon, drawCode, readCode.
 * Dépendances : aucune ; l'hôte technique (index.js en ligne, local.js en local) fournit l'envoi, la sauvegarde et l'horloge.
 */

const MAX_PLAYERS = 8;
const MAX_MESSAGE = 4096;
const MAX_MESSAGES_PER_SECOND = 40;
const MAX_ORDERS_PER_TURN = 16;

// Un tour porte 2 pas de simulation (1/15 s chacun) : les ordres partent toutes les 133 ms à vitesse normale
const TURN_TICKS = 2;
const TURN_MS = (TURN_TICKS * 1000) / 15;
const SPEEDS = [0.5, 1, 2];
// Retard rattrapé au plus après un blocage du relais : au-delà, la partie reprend simplement plus tard
const MAX_LATE_MS = 1000;

const PAUSE_BEAT_MS = 5000;
const SILENCE_MS = 90000; // joueur muet : sa connexion est tenue pour morte
const MAX_PAUSE_MS = 30 * 60000;
const MAX_MATCH_MS = 6 * 3600000;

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
  const name = String(raw ?? '').replace(/[^\p{L}\p{N} '._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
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
  }

  get isOpen() {
    return this.state !== null;
  }

  open(code) {
    this.state = { code, version: '', hostId: '', setup: null, rev: 0, phase: 'lobby', players: [] };
  }

  /** Reprise après une mise en veille : seuls les joueurs encore connectés restent. Les tours d'une partie en cours, eux, sont perdus. */
  restore(state, connectedIds) {
    if (!state) return;
    this.state = state;
    if (state.phase === 'match') {
      this.dissolve('interrupted');
      return;
    }
    for (const player of [...state.players]) {
      if (!connectedIds.includes(player.id)) this.leave(player.id);
    }
  }

  /** Raison de refuser un nouveau venu, ou ''. */
  refusal() {
    if (!this.state) return 'unknown';
    if (this.state.phase === 'match') return 'started';
    return this.state.players.length >= MAX_PLAYERS ? 'full' : '';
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
    if (this.match) this.match.seen.set(id, this.host.now());
    if (this.state.phase === 'match') this.receiveInMatch(player, msg);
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
    if (state.players.length === 0) {
      state.version = version;
      state.hostId = id;
    }
    state.players.push({ id, name: this.freeName(id, msg.name), color: cleanWord(msg.color), ready: false });
    this.shareRoom();
  }

  freeName(id, raw) {
    const name = cleanName(raw);
    const isTaken = (n) => this.state.players.some((p) => p.id !== id && p.name.toUpperCase() === n.toUpperCase());
    let free = name;
    for (let i = 2; isTaken(free); i++) free = `${name.slice(0, 14)} ${i}`;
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
    this.match = {
      seats: state.players.map((p) => p.id),
      orders: [],
      counts: new Map(),
      seen: new Map(state.players.map((p) => [p.id, now])),
      paused: false,
      speed: 1,
      startedAt: now,
      pausedAt: 0,
      due: now,
      cancel: null,
    };
    this.host.save(state);
    this.broadcast({
      t: 'start',
      matchSeed: crypto.getRandomValues(new Uint32Array(1))[0],
      setup: state.setup,
      seats: state.players.map(({ id, name, color }) => ({ id, name, color })),
    });
    this.beat();
  }

  receiveInMatch(player, msg) {
    const { match, state } = this;
    if (msg.t === 'order' && isObject(msg.c)) {
      const count = match.counts.get(player.id) || 0;
      if (count >= MAX_ORDERS_PER_TURN) return;
      match.counts.set(player.id, count + 1);
      this.addOrder(player.id, msg.c);
    } else if (msg.t === 'pace' && player.id === state.hostId) {
      this.setPace(msg.paused === true, SPEEDS.includes(msg.speed) ? msg.speed : match.speed);
    } else if (msg.t === 'lobby' && player.id === state.hostId) {
      this.stopMatch();
      state.phase = 'lobby';
      for (const p of state.players) p.ready = false;
      this.shareRoom();
    }
  }

  addOrder(playerId, command) {
    this.match.orders.push([this.match.seats.indexOf(playerId), command]);
    // En pause, l'ordre s'applique quand même tout de suite, comme en solo : un tour sans aucun pas
    if (this.match.paused) this.sendTurn(0);
  }

  sendTurn(ticks) {
    const { match } = this;
    const turn = { t: 'turn', k: ticks };
    if (match.orders.length > 0) turn.o = match.orders;
    match.orders = [];
    match.counts.clear();
    this.broadcast(turn);
  }

  setPace(paused, speed) {
    const { match } = this;
    const now = this.host.now();
    if (paused && !match.paused) match.pausedAt = now;
    match.paused = paused;
    match.speed = speed;
    this.broadcast({ t: 'pace', paused, speed });
    // Un intervalle entier avant le tour suivant : changer de rythme n'avance jamais la partie
    match.due = now + (paused ? PAUSE_BEAT_MS : TURN_MS / speed);
    this.schedule(now);
  }

  schedule(now) {
    const { match } = this;
    match.cancel?.();
    match.cancel = this.host.after(Math.max(0, match.due - now), () => this.beat());
  }

  // Battement de la partie. Il continue pendant une pause : un relais sans rien de programmé s'endort et oublie tout
  beat() {
    const { match } = this;
    const now = this.host.now();
    for (const [id, seen] of [...match.seen]) {
      if (now - seen > SILENCE_MS) this.expel(id, 'silent');
    }
    if (this.match !== match) return;
    if (now - match.startedAt > MAX_MATCH_MS || (match.paused && now - match.pausedAt > MAX_PAUSE_MS)) {
      this.dissolve('idle');
      return;
    }
    if (match.paused) {
      match.due = now + PAUSE_BEAT_MS;
    } else {
      this.sendTurn(TURN_TICKS);
      match.due = Math.max(match.due, now - MAX_LATE_MS) + TURN_MS / match.speed;
    }
    this.schedule(now);
  }

  stopMatch() {
    this.match?.cancel?.();
    this.match = null;
  }

  /** Départ d'un joueur, voulu ou non : son pays passe à l'IA, l'hôte est remplacé, un salon vide disparaît. */
  leave(id) {
    this.traffic.delete(id);
    const { state } = this;
    if (!state) return;
    const at = state.players.findIndex((p) => p.id === id);
    if (at === -1) {
      if (state.players.length === 0) this.close();
      return;
    }
    state.players.splice(at, 1);
    if (state.players.length === 0) {
      this.close();
      return;
    }
    if (state.hostId === id) state.hostId = state.players[0].id;
    if (this.match) {
      this.match.seen.delete(id);
      this.addOrder(id, { type: 'leave' });
    }
    this.shareRoom();
  }

  expel(id, reason) {
    this.host.post(id, JSON.stringify({ t: 'refuse', reason }));
    this.host.kick(id, reason);
    this.leave(id);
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
    for (const { id } of players) {
      this.host.post(id, JSON.stringify({ t: 'room', you: id, code, hostId, setup, rev, phase, players }));
    }
  }

  broadcast(msg) {
    const text = JSON.stringify(msg);
    for (const { id } of this.state.players) this.host.post(id, text);
  }
}

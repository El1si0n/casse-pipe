/**
 * Rôle : Chef d'orchestre du jeu à plusieurs côté écran : salon du menu, réglages de l'hôte suivis par les invités, ouverture de la partie, case visée partagée au choix des capitales, retour au salon, coupures et reprises.
 * Exports : createMultiplayer.
 * Dépendances : src/config/factions.js, network.js, src/net/*, src/state/app-store.js, match-rules.js, src/ui/lobby-panel.js (moteur et actions d'écran reçus en paramètres).
 */

import { getPlayerPalette, PLAYER_COLOR_PRESETS } from '../config/factions.js';
import { AIM_MS, AIM_REPEAT_MS } from '../config/network.js';
import { RoomClient } from '../net/room-client.js';
import { cleanPlayerName, cleanSetup, mapKey } from '../net/room-setup.js';
import { hidesStartMap } from '../state/match-rules.js';
import {
  dropSeat, forgetTabSeat, loadPlayerName, loadSeat, savePlayerName, saveSeat,
} from '../state/app-store.js';
import { createLobbyPanel } from './lobby-panel.js';

const REASONS = {
  unknown: 'Aucun salon ouvert avec ce code',
  started: 'La partie de ce salon a déjà commencé',
  full: 'Ce salon est complet',
  version: 'L’hôte joue avec une autre version : rechargez la page',
  unreachable: 'Relais injoignable, réessayez dans un instant',
  idle: 'Salon fermé après une trop longue attente',
  interrupted: 'Le relais a redémarré, la partie est perdue',
  replaced: 'La partie continue dans un autre onglet',
};
// Fins après lesquelles la partie peut encore être retrouvée
const REPAIRABLE = ['lost', 'unreachable', 'version', 'replaced'];
const LOST = 'Connexion au salon perdue';

/**
 * screen : actions de l'écran dont ce module a besoin (buildMap(étatSuivant), openMatch(), backToMenu(), newMenuMap(), syncMenu(),
 * syncHud(), notify(message, options)) ; rivalFlags : drapeaux des autres joueurs (moveTo, clear).
 */
export function createMultiplayer({ dom, app, engine, screen, rivalFlags }) {
  let playerName = loadPlayerName();
  let message = '';
  let loadedKey = '';
  let sentSetup = '';
  let wasHost = false;
  let seatKey = ''; // preuve de notre place, remise par le relais
  let isComingBack = false; // retour demandé dans une partie en cours
  let away = new Set(); // noms des joueurs coupés, au dernier état du salon
  let repair = { seed: -1, isPending: false }; // dernière partie recalculée après un écart
  let aim = null; // dernière case visée envoyée aux autres : { x, y, at }
  const sides = new Map(); // camp donné par l'hôte à un joueur : identifiant -> camp, en partant de 0
  let ownConfig = null; // réglages de l'invité, rendus quand il quitte le salon

  const client = new RoomClient({
    room: onRoom,
    start: onStart,
    turn(ticks, orders) {
      if (engine.shared) engine.shared.receiveTurn(ticks, orders);
    },
    pace: onPace,
    past(tick, orders) {
      if (engine.shared) engine.shared.receivePast(tick, orders);
    },
    position: () => (engine.shared ? engine.shared.received : null),
    desync: onDesync,
    aim: (seat, x, y) => rivalFlags.moveTo(seat, x, y),
    cut() {
      if (engine.shared) engine.shared.trouble = 'cut';
      screen.syncHud();
    },
    lost(reason) {
      message = isComingBack && (reason === 'unknown' || reason === 'started') ? 'Cette partie est terminée' : REASONS[reason] || LOST;
      if (reason === 'replaced') forgetTabSeat();
      else if (!REPAIRABLE.includes(reason)) dropSeat(seatKey);
      exitRoom();
    },
  });

  const panel = createLobbyPanel({
    dom,
    name: playerName,
    on: {
      name(raw) {
        playerName = raw.trim() ? cleanPlayerName(raw) : '';
        savePlayerName(playerName);
      },
      comeBack,
      create: () => enter(() => client.create(profile())),
      join: (code) => enter(() => client.join(code, profile())),
      play: () => dom.btnPlay.click(),
      leave,
      copy: copyCode,
      side: moveToNextCamp,
    },
  });

  const profile = () => ({ name: cleanPlayerName(playerName), color: app.config.playerColor });
  const isGuest = () => client.room !== null && !client.isHost;

  function enter(connect) {
    message = 'Connexion au salon…';
    isComingBack = false;
    sentSetup = '';
    connect();
    render();
  }

  function comeBack() {
    const seat = loadSeat();
    if (!seat) return;
    seatKey = seat.key;
    enter(() => client.comeBack(seat, profile()));
    isComingBack = true;
    message = 'Retour dans la partie…';
    panel.open();
    render();
  }

  function leave() {
    if (!client.isConnected) return;
    message = '';
    dropSeat(seatKey);
    client.leave();
    exitRoom();
  }

  // Le monde d'une partie finie est connu : la vieille carte du menu doit en cacher un autre
  function changeKnownMap() {
    if (hidesStartMap(app.config.rules) && mapKey(app.config) === loadedKey) screen.newMenuMap();
  }

  function exitRoom() {
    const wasPlaying = engine.isMultiplayer;
    if (wasPlaying) screen.backToMenu();
    if (ownConfig) {
      const config = ownConfig;
      ownConfig = null;
      app.isConfigBorrowed = false;
      adoptConfig(config);
    }
    if (wasPlaying) changeKnownMap();
    panel.open();
    render();
  }

  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      return true;
    } catch {
      message = 'Copie refusée par le navigateur';
    }
    render();
    setTimeout(() => {
      message = '';
      render();
    }, 2000);
    return false;
  }

  // Prend des réglages venus d'ailleurs ; la carte n'est recalculée que si elle change
  function adoptConfig(config) {
    Object.assign(app.config, config);
    screen.syncMenu();
    if (engine.state === 'MENU' && mapKey(app.config) !== loadedKey) screen.buildMap('MENU');
  }

  function borrowConfig(setup) {
    if (!ownConfig) {
      ownConfig = { ...app.config };
      app.isConfigBorrowed = true;
    }
    adoptConfig(setup);
  }

  function onRoom(room) {
    announceAbsences(room);
    seatKey = room.key;
    if (room.phase === 'match') saveSeat({ code: room.code, key: seatKey });
    else dropSeat(seatKey);
    if (room.phase === 'lobby') {
      if (engine.isMultiplayer) {
        screen.backToMenu();
        if (client.isHost) changeKnownMap();
      }
      message = '';
      if (isGuest()) {
        if (room.setup) borrowConfig(room.setup);
      } else {
        shareSetup();
      }
      pickFreeColor(room);
      reportReady();
    } else if (engine.shared) {
      if (engine.shared.trouble === 'cut') engine.shared.trouble = '';
      // L'hôte est parti : la pause et la vitesse passent au suivant
      if (client.isHost && !wasHost) screen.notify('Vous réglez maintenant la pause et la vitesse', { skipLog: true });
      screen.syncHud();
    }
    wasHost = client.isHost;
    render();
  }

  // Un joueur coupé garde son pays un moment ; passé ce délai, la simulation annonce elle-même que l'IA le remplace
  function announceAbsences(room) {
    const next = new Set(room.players.filter((p) => p.away).map((p) => p.name));
    if (engine.shared && room.phase === 'match') {
      for (const { name } of room.players) {
        if (next.has(name) && !away.has(name)) screen.notify(`${name} a perdu la connexion`, { icon: 'warning', skipLog: true });
        else if (!next.has(name) && away.has(name)) screen.notify(`${name} est de nouveau connecté`, { skipLog: true });
      }
    }
    away = next;
  }

  // Une couleur par joueur : le dernier arrivé en prend une libre, sans toucher à sa préférence mémorisée
  function pickFreeColor(room) {
    const mine = getPlayerPalette(app.config.playerColor).id;
    const at = room.players.findIndex((p) => p.id === room.you);
    const taken = room.players.filter((p) => p.id !== room.you).map((p) => getPlayerPalette(p.color).id);
    const isBeaten = room.players.slice(0, Math.max(0, at)).some((p) => getPlayerPalette(p.color).id === mine);
    if (!isBeaten) return;
    const free = PLAYER_COLOR_PRESETS.find((p) => !taken.includes(p.id));
    if (!free) return;
    if (!ownConfig) ownConfig = { ...app.config };
    app.config.playerColor = free.id;
    engine.setPlayerColor(free.id);
    screen.syncMenu();
    client.sendProfile(profile());
  }

  const campCount = (rules) => (typeof rules.camps === 'number' ? rules.camps : 0);

  // Camp de chaque joueur dans l'ordre du salon ; sans choix de l'hôte, à tour de rôle
  function hostSides() {
    const count = campCount(app.config.rules);
    return count === 0 ? [] : client.room.players.map((p, i) => (sides.get(p.id) ?? i) % count);
  }

  function moveToNextCamp(playerId) {
    const count = campCount(app.config.rules);
    const at = client.room?.players.findIndex((p) => p.id === playerId) ?? -1;
    if (!client.isHost || count === 0 || at === -1) return;
    // Tous les camps sont figés d'abord : une arrivée ou un départ ne redistribue plus personne
    const current = hostSides();
    client.room.players.forEach((p, i) => sides.set(p.id, current[i]));
    sides.set(playerId, (current[at] + 1) % count);
    shareSetup();
  }

  /** Réglage du menu modifié : l'hôte le partage aussitôt. */
  function shareSetup() {
    if (!client.isHost || client.room.phase !== 'lobby') return;
    const setup = cleanSetup({ ...app.config, sides: hostSides() });
    const text = JSON.stringify(setup);
    if (text === sentSetup) return;
    sentSetup = text;
    client.sendSetup(setup);
  }

  function reportReady() {
    const { room } = client;
    if (!room || room.phase !== 'lobby' || !room.setup || mapKey(room.setup) !== loadedKey) return;
    const me = room.players.find((p) => p.id === room.you);
    if (me && !me.ready) client.sendReady();
  }

  function onStart(table, setup) {
    if (client.isHost) Object.assign(app.config, setup);
    else borrowConfig(setup);
    message = '';
    wasHost = client.isHost;
    repair.isPending = false;
    aim = null;
    rivalFlags.clear();
    saveSeat({ code: client.room.code, key: seatKey });
    if (engine.isMultiplayer) screen.backToMenu(); // partie recalculée depuis son ouverture
    table.seats.forEach((seat, i) => (seat.side = setup.sides[i] ?? i));
    engine.joinTable(table, {
      sendOrder: (command) => client.sendOrder(command),
      sendPace: (pace) => client.sendPace(pace),
      sendCheck: (tick, hash) => client.sendCheck(tick, hash),
      isHost: () => client.isHost,
    });
    if (mapKey(setup) === loadedKey) screen.openMatch();
    else screen.buildMap('SPAWN');
    render();
  }

  // Notre calcul s'est écarté de celui des autres : on le refait une fois ; s'il s'écarte encore, on le dit
  function onDesync(tick) {
    const { shared, world } = engine;
    if (!shared || shared.isReplaying || repair.isPending) return;
    const seed = world.table.matchSeed;
    console.warn(`Partie ${seed} : calcul différent des autres joueurs au pas ${tick}`);
    if (repair.seed === seed) {
      shared.trouble = 'astray';
      return;
    }
    repair = { seed, isPending: true };
    screen.notify('Écart avec les autres joueurs, la partie est recalculée', { icon: 'warning', skipLog: true });
    client.askReplay();
  }

  function onPace(pace) {
    if (!engine.shared) return;
    const { paused, speed } = engine;
    engine.applyPace(pace);
    // Au retour dans une partie, le rythme en cours n'est pas une nouvelle
    if (!client.isHost && engine.shared.received.ticks > 0) {
      if (pace.paused !== paused) screen.notify(pace.paused ? 'L’hôte a mis la partie en pause' : 'La partie reprend', { skipLog: true });
      else if (pace.speed !== speed) screen.notify(`Vitesse réglée sur ${pace.speed}× par l’hôte`, { skipLog: true });
    }
    screen.syncHud();
  }

  /**
   * À chaque image du choix des capitales : les autres voient notre drapeau se déplacer. Hors d'une terre valable, il reste
   * sur la dernière ; immobile, il est rappelé de temps en temps pour ceux qui viennent d'arriver.
   */
  function shareAim(now) {
    if (!engine.shared || engine.state !== 'SPAWN' || engine.player.alive) return;
    if (aim && now - aim.at < AIM_MS) return;
    const tile = app.hoverTile;
    const hasMoved = tile && (!aim || tile.x !== aim.x || tile.y !== aim.y) && engine.isValidSpawnTile(tile.x, tile.y);
    if (hasMoved) aim = { x: tile.x, y: tile.y, at: now };
    else if (aim && now - aim.at >= AIM_REPEAT_MS) aim.at = now;
    else return;
    client.sendAim(aim.x, aim.y);
  }

  function playLabel(room) {
    if (!client.isHost) return 'En attente de l’hôte';
    if (room.players.length < 2) return 'En attente de joueurs';
    return room.players.every((p) => p.ready) ? 'Lancer la partie' : 'Cartes en cours…';
  }

  // Camps montrés au salon : ceux que l'hôte a partagés, les mêmes pour tous
  function campsView(room) {
    const count = room?.setup ? campCount(room.setup.rules) : 0;
    return count === 0 ? null : { sides: room.players.map((p, i) => (room.setup.sides[i] ?? i) % count), canMove: client.isHost };
  }

  function render() {
    const { room } = client;
    const play = {
      label: room ? playLabel(room) : 'Jouer',
      isReady: room === null || (client.isHost && room.players.length >= 2 && room.players.every((p) => p.ready)),
    };
    panel.render({ room, isBusy: client.isConnected && !room, message, canComeBack: !client.isConnected && loadSeat() !== null, play, camps: campsView(room) });
    dom.btnPlay.textContent = play.label;
    dom.btnPlay.disabled = !play.isReady;
    lockSettings(isGuest());
  }

  // Les réglages de la partie appartiennent à l'hôte : lisibles mais inertes chez les invités
  function lockSettings(locked) {
    const controls = [
      ...dom.atlasTabGroups, dom.btnCycleSize, dom.btnCycleDiff, dom.seedChip, dom.btnHeroReroll,
      dom.btnSettingsReset, ...dom.settingsBody.querySelectorAll('.rule-row, .mode-grid'),
    ];
    for (const el of controls) el.inert = locked;
  }

  render();

  return {
    leave,
    shareAim,
    /** Au chargement de la page : une partie en cours dans cet onglet est retrouvée d'elle-même, sinon proposée. */
    resume() {
      const seat = loadSeat();
      if (seat?.isSameTab) comeBack();
      else if (seat) panel.open();
    },
    shareSetup,
    /** Carte affichée, de clé connue : le salon peut compter sur ce joueur. */
    onMapLoaded(key) {
      loadedKey = key;
      reportReady();
    },
    onColorPicked() {
      if (client.room) client.sendProfile(profile());
    },
    /** Bouton Jouer : dans un salon, il lance la partie de tous ; renvoie true si le clic est traité ici. */
    handlePlay() {
      if (!client.isConnected) return false;
      if (client.isHost) client.sendStart();
      return true;
    },
    get isHost() {
      return client.isHost;
    },
    /** L'hôte ramène tout le monde au salon. */
    recallAll: () => client.sendLobby(),
  };
}

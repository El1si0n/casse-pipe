/**
 * Rôle : Chef d'orchestre du jeu à plusieurs côté écran : salon du menu, réglages de l'hôte suivis par les invités, ouverture de la partie, retour au salon et coupures.
 * Exports : createMultiplayer.
 * Dépendances : src/config/factions.js, src/net/*, src/state/app-store.js, src/ui/lobby-panel.js (moteur et actions d'écran reçus en paramètres).
 */

import { getPlayerPalette, PLAYER_COLOR_PRESETS } from '../config/factions.js';
import { RoomClient } from '../net/room-client.js';
import { cleanPlayerName, cleanSetup, mapKey } from '../net/room-setup.js';
import { loadPlayerName, savePlayerName } from '../state/app-store.js';
import { createLobbyPanel } from './lobby-panel.js';

const REASONS = {
  unknown: 'Aucun salon ouvert avec ce code',
  started: 'La partie de ce salon a déjà commencé',
  full: 'Ce salon est complet',
  version: 'L’hôte joue avec une autre version : rechargez la page',
  unreachable: 'Relais injoignable, réessayez dans un instant',
  idle: 'Salon fermé après une trop longue attente',
  interrupted: 'Le relais a redémarré, la partie est perdue',
};
const LOST = 'Connexion au salon perdue';

/**
 * screen : actions de l'écran dont ce module a besoin (buildMap(étatSuivant), openMatch(), backToMenu(), syncMenu(),
 * syncHud(), notify(message, options)).
 */
export function createMultiplayer({ dom, app, engine, screen }) {
  let playerName = loadPlayerName();
  let message = '';
  let loadedKey = '';
  let sentSetup = '';
  let wasHost = false;
  let ownConfig = null; // réglages de l'invité, rendus quand il quitte le salon

  const client = new RoomClient({
    room: onRoom,
    start: onStart,
    turn(ticks, orders) {
      if (engine.shared) engine.shared.receiveTurn(ticks, orders);
    },
    pace: onPace,
    lost(reason) {
      message = REASONS[reason] || LOST;
      exitRoom();
    },
  });

  const panel = createLobbyPanel({
    panel: dom.lobbyPanel,
    openBtn: dom.btnMultiplayer,
    name: playerName,
    on: {
      name(raw) {
        playerName = raw.trim() ? cleanPlayerName(raw) : '';
        savePlayerName(playerName);
      },
      create: () => enter(() => client.create(profile())),
      join: (code) => enter(() => client.join(code, profile())),
      leave,
      copy: copyCode,
    },
  });

  const profile = () => ({ name: cleanPlayerName(playerName), color: app.config.playerColor });
  const isGuest = () => client.room !== null && !client.isHost;

  function enter(connect) {
    message = 'Connexion au salon…';
    sentSetup = '';
    connect();
    render();
  }

  function leave() {
    if (!client.isConnected) return;
    message = '';
    client.leave();
    exitRoom();
  }

  function exitRoom() {
    if (engine.isMultiplayer) screen.backToMenu();
    if (ownConfig) {
      const config = ownConfig;
      ownConfig = null;
      app.isConfigBorrowed = false;
      adoptConfig(config);
    }
    panel.open();
    render();
  }

  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      message = 'Code copié';
    } catch {
      message = 'Copie refusée par le navigateur';
    }
    render();
    setTimeout(() => {
      message = '';
      render();
    }, 2000);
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
    if (room.phase === 'lobby') {
      if (engine.isMultiplayer) screen.backToMenu();
      message = '';
      if (isGuest()) {
        if (room.setup) borrowConfig(room.setup);
      } else {
        shareSetup();
      }
      pickFreeColor(room);
      reportReady();
    } else if (engine.shared) {
      // L'hôte est parti : la pause et la vitesse passent au suivant
      if (client.isHost && !wasHost) screen.notify('Vous réglez maintenant la pause et la vitesse', { skipLog: true });
      screen.syncHud();
    }
    wasHost = client.isHost;
    render();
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

  /** Réglage du menu modifié : l'hôte le partage aussitôt. */
  function shareSetup() {
    if (!client.isHost || client.room.phase !== 'lobby') return;
    const setup = cleanSetup(app.config);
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
    engine.joinTable(table, {
      sendOrder: (command) => client.sendOrder(command),
      sendPace: (pace) => client.sendPace(pace),
      isHost: () => client.isHost,
    });
    if (mapKey(setup) === loadedKey) screen.openMatch();
    else screen.buildMap('SPAWN');
    render();
  }

  function onPace(pace) {
    if (!engine.shared) return;
    const { paused, speed } = engine;
    engine.applyPace(pace);
    if (!client.isHost) {
      if (pace.paused !== paused) screen.notify(pace.paused ? 'L’hôte a mis la partie en pause' : 'La partie reprend', { skipLog: true });
      else if (pace.speed !== speed) screen.notify(`Vitesse réglée sur ${pace.speed}× par l’hôte`, { skipLog: true });
    }
    screen.syncHud();
  }

  function playLabel(room) {
    if (!client.isHost) return 'En attente de l’hôte';
    if (room.players.length < 2) return 'En attente de joueurs';
    return room.players.every((p) => p.ready) ? 'Lancer la partie' : 'Cartes en cours…';
  }

  function render() {
    const { room } = client;
    panel.render({ room, isBusy: client.isConnected && !room, message });
    dom.btnPlay.textContent = room ? playLabel(room) : 'Jouer';
    dom.btnPlay.disabled = room !== null && !(client.isHost && room.players.length >= 2 && room.players.every((p) => p.ready));
    lockSettings(isGuest());
  }

  // Les réglages de la partie appartiennent à l'hôte : lisibles mais inertes chez les invités
  function lockSettings(locked) {
    const controls = [
      ...dom.atlasTabGroups, dom.btnCycleSize, dom.btnCycleDiff, dom.seedChip, dom.btnHeroReroll,
      dom.btnSettingsReset, ...dom.settingsBody.querySelectorAll('.rule-row'),
    ];
    for (const el of controls) el.inert = locked;
  }

  render();

  return {
    leave,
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

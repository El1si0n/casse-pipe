/**
 * Rôle : Ordres d'un humain sous forme de messages (données simples, transmissibles) : lecture d'un clic, contrôle d'un ordre reçu et application au nom de son auteur.
 * Exports : readMapClick, cleanCommand, applyCommand.
 * Dépendances : constants.js, terrain.js, capitals.js, diplomacy.js, diplomacy-aid.js, emissaries.js, espionage.js, expeditions.js, handover.js, orders.js, ships.js, truces.js, unit-recall.js.
 */

import { ATTACK_RATIO_MAX, ATTACK_RATIO_MIN } from '../config/constants.js';
import { EXPEDITIONS } from '../config/fog.js';
import { isPassableTerrain, TERRAIN } from '../config/terrain.js';
import { foundCapital } from './capitals.js';
import { sendContingent } from './diplomacy-aid.js';
import { betrayAlliance, respondToDiplomacyOffer } from './diplomacy.js';
import { proposeAlliance, proposeTruce } from './emissaries.js';
import { inspectSpyTarget, sendSpy } from './espionage.js';
import { sendExpedition } from './expeditions.js';
import { handBackToHuman, handOverToAI, resign } from './handover.js';
import { cancelWaveById, haltExpansion, launchExpansion } from './orders.js';
import { launchNavalInvasion } from './ships.js';
import { respondToTruceOffer } from './truces.js';
import { recallUnit } from './unit-recall.js';

const MAX_WAVES_PER_COMMAND = 64;

// Champs admis par ordre : tout le reste d'un message est ignoré
const FIELDS = {
  capital: ['x', 'y'],
  attack: ['x', 'y', 'targetId', 'ratio'],
  haltExpansion: [],
  haltFront: ['waveIds'],
  boat: ['x', 'y', 'targetId', 'ratio'],
  recall: ['unit', 'id'],
  contingent: ['x', 'y', 'targetId', 'ratio'],
  alliance: ['targetId'],
  truce: ['targetId'],
  spy: ['targetId'],
  explore: ['x', 'y', 'size'],
  betray: ['targetId'],
  answer: ['offerId', 'accepted'],
  surrender: [],
  leave: [], // ajouté par le relais au départ d'un joueur
  back: [], // de même, à son retour
};

const isCount = (v) => Number.isInteger(v) && v >= 0 && v <= 0x7fffffff;

const CHECKS = {
  x: isCount,
  y: isCount,
  targetId: isCount,
  id: isCount,
  offerId: isCount,
  ratio: (v) => typeof v === 'number' && v >= ATTACK_RATIO_MIN && v <= ATTACK_RATIO_MAX,
  unit: (v) => v === 'ship' || v === 'contingent' || v === 'emissary',
  accepted: (v) => typeof v === 'boolean',
  size: (v) => EXPEDITIONS.some((e) => e.id === v),
  waveIds: (v) => Array.isArray(v) && v.length <= MAX_WAVES_PER_COMMAND && v.every(isCount),
};

/** Copie d'un ordre réduite à ses champs valides ; null s'il est inconnu ou mal formé. */
export function cleanCommand(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(FIELDS, raw.type)) return null;
  const command = { type: raw.type };
  for (const key of FIELDS[raw.type]) {
    if (!CHECKS[key](raw[key])) return null;
    command[key] = raw[key];
  }
  return command;
}

/**
 * Ordre voulu par un clic gauche sur la carte, ou null. Le propriétaire de la case est relevé au moment du clic :
 * il peut changer avant que l'ordre ne s'applique.
 */
export function readMapClick(state, x, y, ratio, toast) {
  if (!state.map || state.state !== 'PLAYING' || !state.player || !state.player.alive || !state.player.isHuman) return null;
  const { width, height, terrain } = state.map;
  if (x < 0 || x >= width || y < 0 || y >= height) return null;
  const idx = y * width + x;
  if (state.vision && !state.vision.isExplored(x, y)) {
    toast('Terre inconnue, envoyez une expédition', { tone: 'neutral', feedback: true });
    return null;
  }
  if (!isPassableTerrain(terrain[idx])) {
    // Retour près du curseur pour les barrières terrestres (sommets alpins) ; l'eau reste silencieuse.
    if (terrain[idx] === TERRAIN.PEAK) toast('Zone infranchissable', { tone: 'neutral', feedback: true });
    return null;
  }
  const targetId = state.ownerGrid[idx];
  if (targetId !== state.player.id) return { type: 'attack', x, y, targetId, ratio };
  return state.player.waves.some((w) => w.targetOwnerId === 0) ? { type: 'haltExpansion' } : null;
}

// Case de la carte, visée chez un autre que soi
const isAbroad = (state, human, c) => c.x < state.map.width && c.y < state.map.height && c.targetId !== human.id;

// human : auteur de l'ordre. Les refus et retours d'action ne s'adressent qu'au joueur de cet écran (human.isPlayer)
const APPLY = {
  capital: (state, human, c, toast) => ({ ok: foundCapital(state, human, c.x, c.y, toast) }),

  attack: (state, human, c, toast) => ({
    ok: isAbroad(state, human, c) && launchExpansion(state, human, c.x, c.y, c.targetId, c.ratio, toast),
  }),

  haltExpansion: (state, human, c, toast) => ({ ok: haltExpansion(state, human, toast) }),

  haltFront(state, human, c, toast) {
    let ok = false;
    for (let i = 0; i < c.waveIds.length; i++) {
      if (cancelWaveById(state, human, c.waveIds[i])) ok = true;
    }
    if (ok && human.isPlayer) toast('Offensive arrêtée', { tone: 'neutral', feedback: true });
    return { ok };
  },

  boat(state, human, c, toast) {
    if (!isAbroad(state, human, c)) return { ok: false };
    const res = launchNavalInvasion(state, human, c.targetId, c.x, c.y, c.ratio, toast);
    if (!res.ok && res.reason && human.isPlayer) toast(res.reason, { tone: 'warning', feedback: true });
    return res;
  },

  recall: (state, human, c, toast) => ({ ok: recallUnit(state, human, c.unit, c.id, toast) }),
  contingent: (state, human, c, toast, target) => 
    isAbroad(state, human, c) ? sendContingent(state, human, target, c.ratio, toast, { x: c.x, y: c.y }) : { ok: false },
  alliance: (state, human, c, toast, target) => proposeAlliance(state, human, target, toast),
  truce: (state, human, c, toast, target) => proposeTruce(state, human, target, toast),
  betray: (state, human, c, toast, target) => target && betrayAlliance(state, human, target, toast),
  spy: (state, human, c, toast, target) => ({
    ok: inspectSpyTarget(state, human, target).ok && sendSpy(state, human, target, toast),
  }),

  explore(state, human, c, toast) {
    const res = sendExpedition(state, human, c.size, c.x, c.y, toast);
    if (!res.ok && res.reason && human.isPlayer) toast(res.reason, { tone: 'warning', feedback: true });
    return res;
  },

  surrender: (state, human, c, toast) => ({ ok: resign(state, human, toast) }),

  answer(state, human, c, toast) {
    const offer = state.diplomacy.offers.find((o) => o.id === c.offerId && o.toId === human.id);
    if (!offer) return { ok: false };
    const respond = offer.kind === 'truce' ? respondToTruceOffer : respondToDiplomacyOffer;
    return { ok: respond(state, offer, c.accepted, toast) };
  },
};

/** Applique au nom d'un humain un ordre contrôlé par cleanCommand ; renvoie { ok, reason? }. */
export function applyCommand(state, human, command, toast) {
  if (!state.map || !human) return { ok: false };
  if (command.type === 'back') return { ok: handBackToHuman(state, human, toast) };
  if (!human.isHuman) return { ok: false };
  if (command.type === 'leave') return { ok: handOverToAI(state, human, toast) };
  if (command.type !== 'capital' && (state.state !== 'PLAYING' || !human.alive)) return { ok: false };
  return APPLY[command.type](state, human, command, toast, state.getEntity(command.targetId)) || { ok: false };
}

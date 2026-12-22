/**
 * Rôle : Lassitude de guerre des nations : monte pendant les guerres entre nations (plus vite sur plusieurs fronts ou en recul), retombe en paix.
 * Exports : updateWarFatigue.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js.
 */

import {
  WAR_FATIGUE_FRONT, WAR_FATIGUE_LOSING, WAR_FATIGUE_NOTICE, WAR_FATIGUE_REST, WAR_FATIGUE_RISE,
} from '../config/diplomacy.js';
import { isDiplomaticNation } from '../state/diplomacy-store.js';

// Ennemis nationaux d'ent, dans un sens comme dans l'autre
function countWars(state, ent) {
  const enemies = new Set();
  for (let i = 0; i < ent.waves.length; i++) {
    const id = ent.waves[i].targetOwnerId;
    if (id !== 0 && isDiplomaticNation(state.getEntity(id))) enemies.add(id);
  }
  for (const id of ent.incomingFrom.keys()) {
    if (isDiplomaticNation(state.getEntity(id))) enemies.add(id);
  }
  return enemies.size;
}

// Recul d'ent sur l'ensemble de ses guerres : 0 à l'équilibre ou en avance, vers 1 quand il ne fait que perdre du terrain
function losingShare(state, ent) {
  let lost = 0;
  let won = 0;
  for (const ledger of state.diplomacy.warLedger.values()) {
    if (ledger.a !== ent.id && ledger.b !== ent.id) continue;
    won += ledger.a === ent.id ? ledger.gainA : ledger.gainB;
    lost += ledger.a === ent.id ? ledger.gainB : ledger.gainA;
  }
  return Math.max(0, (lost - won) / (lost + won + 40));
}

/** Appelé une fois par seconde de jeu. */
export function updateWarFatigue(state, toast) {
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!isDiplomaticNation(ent)) continue;
    const wars = countWars(state, ent);
    const before = ent.warFatigue;
    if (wars === 0) {
      ent.warFatigue = Math.max(0, before - 1 / WAR_FATIGUE_REST);
      continue;
    }
    const pace = 1 + (wars - 1) * WAR_FATIGUE_FRONT + losingShare(state, ent) * WAR_FATIGUE_LOSING;
    ent.warFatigue = Math.min(1, before + pace / WAR_FATIGUE_RISE);
    if (toast && ent.isPlayer && before < WAR_FATIGUE_NOTICE && ent.warFatigue >= WAR_FATIGUE_NOTICE) {
      toast('Votre peuple se lasse de la guerre : moins de recrues, défense affaiblie', { logOnly: true });
    }
  }
}

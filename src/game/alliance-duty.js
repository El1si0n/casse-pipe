/**
 * Rôle : Devoir d'assistance entre alliés : appel à l'aide d'un allié agressé, suivi de l'aide apportée et rancune envers l'allié resté inactif.
 * Exports : callAllyToDefense, judgeDefenseCalls.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, camps.js, diplomacy.js, core/french.js.
 */

import { DEFENSE_CALL_DURATION, DEFENSE_EXCUSE_CAP, REL_ALLY_ABSENT } from '../config/diplomacy.js';
import { TheName, theName, toName } from '../core/french.js';
import { adjustRelation, areAllied, isDiplomaticNation } from '../state/diplomacy-store.js';
import { isCampAlly } from './camps.js';
import { isActivelyAtWar } from './diplomacy.js';

/** L'agression de defender par aggressor engage ally. Une nouvelle offensive prolonge l'appel sans repousser son échéance. */
export function callAllyToDefense(state, ally, aggressor, defender, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  let calls = dip.defenseCalls.get(ally.id);
  if (!calls) {
    calls = new Map();
    dip.defenseCalls.set(ally.id, calls);
  }
  const known = calls.get(aggressor.id);
  if (known && known.defenderId === defender.id) {
    known.expiresAt = now + DEFENSE_CALL_DURATION;
    known.answered = false;
    return;
  }
  const sameCamp = isCampAlly(ally, defender);
  calls.set(aggressor.id, {
    defenderId: defender.id,
    expiresAt: now + DEFENSE_CALL_DURATION,
    dueAt: now + DEFENSE_CALL_DURATION,
    answered: false, // l'IA a déjà réagi à cette offensive
    helped: false, // une aide réelle a été vue depuis l'appel
    judged: sameCamp, // un camp ne se brouille pas
  });
  // Tout un camp en guerre lancerait un appel par front : seul celui d'un autre joueur mérite une dépêche
  if (ally.isPlayer && toast && (!sameCamp || defender.isHuman)) {
    toast(`${TheName(aggressor)} attaque votre allié ${theName(defender)}, qui compte sur votre aide`, {
      icon: 'shield',
      tone: 'warning',
      important: true,
      group: `call:${defender.id}`,
      focus: { entityId: defender.id, x: defender.labelX, y: defender.labelY },
    });
  }
}

// Combattre l'agresseur, faire voile contre lui ou envoyer un contingent : tout compte comme une aide
function isHelping(state, ally, aggressor, defender) {
  if (isActivelyAtWar(ally, aggressor)) return true;
  if (state.diplomacy.contingents.some((c) => c.fromId === ally.id && c.toId === defender.id)) return true;
  return state.ships.some((s) => s.ownerId === ally.id && s.targetOwnerId === aggressor.id && !s.returning);
}

// Un allié lui-même agressé ou exsangue ne se voit rien reprocher
function isExcused(state, ally) {
  if (ally.troops < ally.maxTroops * DEFENSE_EXCUSE_CAP) return true;
  for (const id of ally.incomingFrom.keys()) {
    if (isDiplomaticNation(state.getEntity(id))) return true;
  }
  return false;
}

/** Appelé une fois par seconde de jeu : constate l'aide, sanctionne l'inaction à l'échéance et oublie les appels expirés. */
export function judgeDefenseCalls(state, toast) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  for (const [allyId, calls] of dip.defenseCalls) {
    const ally = state.getEntity(allyId);
    for (const [aggressorId, call] of calls) {
      const aggressor = state.getEntity(aggressorId);
      const defender = state.getEntity(call.defenderId);
      if (!isDiplomaticNation(aggressor) || !isDiplomaticNation(defender) || !areAllied(dip, allyId, call.defenderId)) {
        calls.delete(aggressorId);
        continue;
      }
      if (!call.helped) call.helped = isHelping(state, ally, aggressor, defender);
      if (!call.judged && now >= call.dueAt) {
        call.judged = true;
        if (!call.helped && defender.incomingFrom.has(aggressorId) && !isExcused(state, ally)) {
          adjustRelation(dip, allyId, defender.id, REL_ALLY_ABSENT);
          if (ally.isPlayer && toast) {
            toast(`${TheName(defender)} vous reproche votre inaction face ${toName(aggressor)}`, { logOnly: true });
          } else if (defender.isPlayer && toast) {
            toast(`Votre allié ${theName(ally)} n’a rien fait contre ${theName(aggressor)}`, { logOnly: true });
          }
        }
      }
      if (call.expiresAt <= now) calls.delete(aggressorId);
    }
    if (calls.size === 0) dip.defenseCalls.delete(allyId);
  }
}

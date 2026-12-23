/**
 * Rôle : Départ et retour d'un joueur en cours de partie à plusieurs : son pays passe à l'IA, puis lui revient, au même pas de simulation partout.
 * Exports : handOverToAI, handBackToHuman.
 * Dépendances : ai-profiles.js, capitals.js.
 */

import { pickMixedLevel, pickTruceTemper } from './ai-profiles.js';
import { giveUpCapital } from './capitals.js';

/** Joueur parti, ou coupé trop longtemps : terres, troupes, alliances et offensives restent en place ; seul celui qui décide change. */
export function handOverToAI(state, human, toast) {
  if (human.hasLeft) return false;
  if (!human.alive) {
    toast(`${human.name} a quitté la partie`, { logOnly: state.state === 'PLAYING', scope: 'world' });
    if (state.state === 'SPAWN') giveUpCapital(state, human, toast);
    else human.hasLeft = true;
    return true;
  }
  human.hasLeft = true;
  human.isHuman = false;
  human.type = 'nation';
  human.aiLevel = state.rules.mixedLevels ? pickMixedLevel(state.rng, state.difficulty) : null;
  human.truceTemper = pickTruceTemper(state.rng);
  if (human.isPlayer) toast('L’IA gouverne votre pays en votre absence', { scope: 'world' });
  else toast(`${human.name} n’est plus là, l’IA gouverne son pays`, { scope: 'world' });
  return true;
}

/** Joueur revenu après une longue coupure : il reprend son pays tel que l'IA l'a laissé, s'il en reste un. */
export function handBackToHuman(state, human, toast) {
  if (!human.hasLeft) return false;
  human.hasLeft = false;
  human.isHuman = true;
  human.type = 'player';
  human.aiLevel = null;
  human.truceTemper = null;
  if (human.isPlayer) {
    if (human.alive) toast('Vous reprenez votre pays', { tone: 'success' });
  } else {
    toast(human.alive ? `${human.name} est de retour et reprend son pays` : `${human.name} est de retour`, { scope: 'world' });
  }
  return true;
}

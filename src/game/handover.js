/**
 * Rôle : Départ, retour et abandon d'un joueur en cours de partie : son pays passe à l'IA, puis lui revient sauf abandon, au même pas de simulation partout.
 * Exports : handOverToAI, handBackToHuman, resign.
 * Dépendances : ai-profiles.js, capitals.js.
 */

import { pickMixedLevel, pickTruceTemper } from './ai-profiles.js';
import { giveUpCapital } from './capitals.js';

// Ces messages parlent de la personne : son nom de joueur (baseName), sans le titre de son pays

/** Joueur parti, ou coupé trop longtemps : terres, troupes, alliances et offensives restent en place ; seul celui qui décide change. */
export function handOverToAI(state, human, toast) {
  if (human.hasLeft) return false;
  if (!human.alive) {
    toast(`${human.baseName} a quitté la partie`, { logOnly: state.state === 'PLAYING', scope: 'world' });
    if (state.state === 'SPAWN') giveUpCapital(state, human, toast);
    else human.hasLeft = true;
    return true;
  }
  human.hasLeft = true;
  human.isHuman = false;
  human.type = 'nation';
  human.aiLevel = state.rules.mixedLevels ? pickMixedLevel(state.rng, state.difficulty) : null;
  human.truceTemper = pickTruceTemper(state.rng);
  if (human.hasResigned) toast(human.isPlayer ? 'Vous abandonnez, l’IA gouverne votre pays' : `${human.baseName} abandonne, l’IA gouverne son pays`, { scope: 'world', logOnly: human.isPlayer });
  else if (human.isPlayer) toast('L’IA gouverne votre pays en votre absence', { scope: 'world' });
  else toast(`${human.baseName} n’est plus là, l’IA gouverne son pays`, { scope: 'world' });
  return true;
}

/** Abandon volontaire et définitif : le pays reste sur la carte, gouverné par l'IA, et le joueur devient spectateur. */
export function resign(state, human, toast) {
  human.hasResigned = true;
  return handOverToAI(state, human, toast);
}

/** Joueur revenu après une longue coupure : il reprend son pays tel que l'IA l'a laissé, s'il en reste un. */
export function handBackToHuman(state, human, toast) {
  if (!human.hasLeft || human.hasResigned) return false;
  human.hasLeft = false;
  human.isHuman = true;
  human.type = 'player';
  human.aiLevel = null;
  human.truceTemper = null;
  if (human.isPlayer) {
    if (human.alive) toast('Vous reprenez votre pays', { tone: 'success' });
  } else {
    toast(human.alive ? `${human.baseName} est de retour et reprend son pays` : `${human.baseName} est de retour`, { scope: 'world' });
  }
  return true;
}

/**
 * Rôle : Départ d'un joueur en cours de partie à plusieurs : son pays devient une nation tenue par l'IA, au même pas de simulation partout.
 * Exports : handOverToAI.
 * Dépendances : ai-profiles.js, capitals.js.
 */

import { pickMixedLevel, pickTruceTemper } from './ai-profiles.js';
import { giveUpCapital } from './capitals.js';

/** Terres, troupes, alliances et offensives en cours restent en place ; seul celui qui décide change. */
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
  toast(`${human.name} a quitté la partie, l’IA gouverne son pays`, { scope: 'world' });
  return true;
}

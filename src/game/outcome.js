/**
 * Rôle : Fin de partie vue du joueur de cet écran : part des terres, dernier en lice, limite de temps, victoire partagée d'un camp.
 * Exports : endMatch, checkMatchOutcome.
 * Dépendances : camps.js.
 */

import { isCampAlly, isSideAlive, leadingSide, sideTiles } from './camps.js';

/** Verdict du joueur de cet écran. reason : 'time' (temps écoulé), 'rival' (seuil atteint par une autre faction), 'surrender' (abandon) ou null. */
export function endMatch(state, outcome, onOutcome, reason = null) {
  state.matchOutcome = outcome;
  state.endReason = reason;
  if (onOutcome) onOutcome(outcome);
}

// Plus aucun adversaire debout ? Les tribus ne comptent ni en « Dernière nation », ni entre camps (sauf « Dernière faction »),
// à moins que la partie n'ait jamais eu d'autre adversaire
function isLastStanding(state, player, victoryShare) {
  const others = state.entities.filter((e) => e !== player && !isCampAlly(e, player));
  const sparesTribes = victoryShare === 'lastNation' || (player.camp > 0 && victoryShare !== 'last');
  const rivals = sparesTribes ? others.filter((e) => e.type !== 'bot') : [];
  return !(rivals.length > 0 ? rivals : others).some((e) => e.alive);
}

// Verdict pour le joueur de cet écran seulement : la simulation n'en tient pas compte et continue pour les autres humains.
// Part des terres et dernier en lice ne changent qu'avec les tuiles (tilesChanged) ; le chrono se lit à chaque tick
export function checkMatchOutcome(state, tilesChanged, onOutcome) {
  if (state.matchOutcome !== null || state.outcomeDismissed) return;
  const { victoryShare, timeLimit } = state.rules;
  const { player } = state;
  const timeUp = timeLimit !== 'none' && state.elapsedSeconds >= timeLimit * 60;
  if (!tilesChanged && !timeUp) return;

  // Un pays tombé n'a pas perdu tant que son camp se bat
  if (!isSideAlive(state, player)) {
    endMatch(state, 'defeat', onOutcome);
    return;
  }

  const land = state.map.totalPassableLand;
  const holdsShare = (tiles) => typeof victoryShare === 'number' && land > 0 && tiles / land >= victoryShare;
  if (holdsShare(sideTiles(state, player)) || isLastStanding(state, player, victoryShare)) {
    endMatch(state, 'victory', onOutcome);
    return;
  }
  const leader = leadingSide(state);
  const isOurs = leader.ent === player || isCampAlly(leader.ent, player);
  // Joueurs contre tous : la ligue tient presque toute la carte dès le début, elle ne gagne qu'en les éliminant
  if (holdsShare(leader.tiles) && state.rules.camps !== 'versus') endMatch(state, 'defeat', onOutcome, 'rival');
  else if (timeUp) endMatch(state, isOurs ? 'victory' : 'defeat', onOutcome, 'time');
}

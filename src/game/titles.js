/**
 * Rôle : Titre de chaque pays selon sa taille : montée et descente d'une échelle, nom complet recomposé, annonces au journal.
 * Exports : crown, updateTitles.
 * Dépendances : src/config/titles.js, src/core/french.js. Toute la simulation y passe au même pas : les noms sont les mêmes sur toutes les machines.
 */

import { FEMININE_WORDS, LADDERS, NATION_SHARES, TITLE_SLACK, TRIBE_TILES } from '../config/titles.js';
import { joinTitle, lowerTitle, TheName, withArticle } from '../core/french.js';

const TITLE_PERIOD = 15; // en pas : une fois par seconde de partie
const TOP_RANK = NATION_SHARES.length;

// Cases à tenir pour atteindre un rang (de 1 à 7)
function tilesFor(ent, rank, land) {
  const share = NATION_SHARES[rank - 1] * land;
  if (ent.type !== 'bot') return share;
  // Sur une très petite carte, le palier en parts passerait sous le dernier palier en cases
  return rank <= TRIBE_TILES.length ? TRIBE_TILES[rank - 1] : Math.max(share, TRIBE_TILES[TRIBE_TILES.length - 1]);
}

function applyTitle(ent, rank) {
  ent.rank = rank;
  ent.title = LADDERS[ent.ladder][rank];
  ent.isFeminine = FEMININE_WORDS.has(ent.title.split(' ')[0]);
  ent.name = ent.baseName ? joinTitle(ent.title, ent.baseName) : `Votre ${lowerTitle(ent.title)}`;
}

// Rang mérité, en partant du rang tenu : un titre ne se perd que nettement sous son palier
function rankOf(ent, land) {
  let { rank } = ent;
  while (rank < TOP_RANK && ent.tileCount >= tilesFor(ent, rank + 1, land)) rank++;
  while (rank > 0 && ent.tileCount < tilesFor(ent, rank, land) * TITLE_SLACK) rank--;
  return rank;
}

/** Premier titre d'un pays qui vient de naître, sur l'échelle de sa branche. */
export function crown(state, ent, ladder) {
  ent.ladder = ladder;
  ent.rank = 0;
  applyTitle(ent, rankOf(ent, state.map.totalPassableLand));
}

function announce(ent, before, isRise, toast) {
  const now = withArticle(ent.title, ent.isFeminine);
  if (ent.isPlayer) {
    toast(isRise ? `Votre ${lowerTitle(before.title)} devient ${now}` : `Votre ${lowerTitle(before.title)} n’est plus qu’${now}`, { logOnly: true });
  } else if (isRise && ent.rank === TOP_RANK && ent.type !== 'bot') {
    toast(`${TheName(before)} devient ${now}`, { logOnly: true, scope: 'world', about: [ent] });
  }
}

/** Appelé à chaque pas : revoit les titres une fois par seconde de partie. */
export function updateTitles(state, toast) {
  if (state._simTick % TITLE_PERIOD !== 0) return;
  const land = state.map.totalPassableLand;
  for (const ent of state.entities) {
    if (!ent.alive || !ent.ladder) continue;
    const rank = rankOf(ent, land);
    if (rank === ent.rank) continue;
    const before = { name: ent.name, title: ent.title, baseName: ent.baseName, isFeminine: ent.isFeminine };
    const isRise = rank > ent.rank;
    applyTitle(ent, rank);
    if (toast) announce(ent, before, isRise, toast);
  }
}

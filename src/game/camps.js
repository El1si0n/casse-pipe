/**
 * Rôle : Camps d'une partie en coalition : composition au peuplement (équilibrée, ou les joueurs contre toutes les nations), alliance permanente de leurs membres, terres tenues ensemble.
 * Exports : formCamps, isCampAlly, sideTiles, isSideAlive, leadingSide, campName, theCamp.
 * Dépendances : src/state/diplomacy-store.js.
 */

import { pairKey, setRelation } from '../state/diplomacy-store.js';

const CAMP_RELATION = 50; // entente entre membres : ils s'envoient des renforts sans se faire prier

/** Range humains et nations dans leur camp, puis les allie jusqu'à la fin de la partie. Sans effet (ni tirage) hors coalition. */
export function formCamps(state, shuffle) {
  const { camps } = state.rules;
  if (camps === 'none') return;
  const { humans } = state;
  if (camps === 'humans') {
    // Seul, il n'y a personne avec qui s'allier : la partie reste ordinaire
    if (humans.length < 2) return;
    for (const human of humans) human.camp = 1;
  } else if (camps === 'versus') {
    // Tous les joueurs, ou le seul présent, contre les nations liguées
    for (const human of humans) human.camp = 1;
    for (const ent of state.entities) if (ent.type === 'nation') ent.camp = 2;
  } else {
    const sizes = new Array(camps).fill(0);
    humans.forEach((human, i) => {
      const side = (state.table?.seats[i].side ?? i) % camps;
      human.camp = side + 1;
      sizes[side]++;
    });
    const nations = state.entities.filter((e) => e.type === 'nation');
    shuffle(nations);
    for (const nation of nations) {
      const side = sizes.indexOf(Math.min(...sizes));
      nation.camp = side + 1;
      sizes[side]++;
    }
  }

  const dip = state.diplomacy;
  const members = state.entities.filter((e) => e.camp > 0);
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i].id;
      const b = members[j].id;
      if (members[i].camp !== members[j].camp) continue;
      dip.alliances.set(pairKey(a, b), { a: Math.min(a, b), b: Math.max(a, b), expiresAt: Infinity, renewOffered: true, isCamp: true });
      setRelation(dip, a, b, CAMP_RELATION);
    }
  }
}

export function isCampAlly(a, b) {
  return a.camp > 0 && a.camp === b.camp;
}

const isSameSide = (a, b) => a === b || isCampAlly(a, b);

/** Cases tenues par une faction et tout son camp. */
export function sideTiles(state, ent) {
  if (ent.camp === 0) return ent.alive ? ent.tileCount : 0;
  let tiles = 0;
  for (let i = 0; i < state.entities.length; i++) {
    const e = state.entities[i];
    if (e.alive && e.camp === ent.camp) tiles += e.tileCount;
  }
  return tiles;
}

/** Reste-t-il quelqu'un dans le camp de cette faction (elle comprise) ? */
export function isSideAlive(state, ent) {
  return state.entities.some((e) => e.alive && isSameSide(e, ent));
}

/** Faction ou camp en tête de la partie : { ent, tiles }, ent étant la plus grande faction du camp ; null si tout est vide. */
export function leadingSide(state) {
  let best = null;
  for (let i = 0; i < state.entities.length; i++) {
    const ent = state.entities[i];
    if (!ent.alive) continue;
    const tiles = sideTiles(state, ent);
    if (!best || tiles > best.tiles || (tiles === best.tiles && ent.tileCount > best.ent.tileCount)) best = { ent, tiles };
  }
  return best;
}

/** Nom d'un camp, féminin pour la coalition des nations. */
export function campName(camp, rules) {
  if (rules.camps === 'versus') return camp === 1 ? 'Joueurs' : 'Coalition';
  return `Camp ${camp}`;
}

/** Le même, article compris, pour le milieu d'une phrase au singulier. */
export function theCamp(camp, rules) {
  if (rules.camps === 'versus') return camp === 1 ? 'le camp des joueurs' : 'la coalition';
  return `le camp ${camp}`;
}

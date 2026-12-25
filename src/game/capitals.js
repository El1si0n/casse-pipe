/**
 * Rôle : Fondation des capitales des humains (choisie ou au hasard) et ouverture de la partie : aussitôt en solo, une fois tout le monde installé à plusieurs.
 * Exports : isValidSpawnTile, foundCapital, foundCapitalsAtRandom, giveUpCapital, advancePlacement, inspectPlacement.
 * Dépendances : src/config/constants.js, terrain.js, src/state/entity-store.js, match-rules.js, src/core/french.js, camps.js, identities.js, start-sites.js, vision.js, world-setup.js.
 */

import { DX4, DY4, PLACEMENT_SECONDS, TICK_STEP } from '../config/constants.js';
import { isMeltingGround, isPassableTerrain } from '../config/terrain.js';
import { theName } from '../core/french.js';
import { recomputeEntityStats, wipeEntityTiles } from '../state/entity-store.js';
import { hidesStartMap } from '../state/match-rules.js';
import { isCampAlly } from './camps.js';
import { christenHuman } from './identities.js';
import { pickPlayerSite } from './start-sites.js';
import { updateVision } from './vision.js';
import { makeShuffle, seedCluster } from './world-setup.js';

const PLACEMENT_TICKS = Math.round(PLACEMENT_SECONDS / TICK_STEP);

// Terre où fonder une capitale : franchissable, et qui ne fondra pas
const isFirmGround = (tid) => isPassableTerrain(tid) && !isMeltingGround(tid);

function hasMinimumSpawnArea(state, tx, ty, minTiles = 16) {
  const { width, height, terrain } = state.map;
  const seen = [ty * width + tx];
  for (let head = 0; head < seen.length; head++) {
    const idx = seen[head];
    const x = idx % width;
    const y = (idx / width) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX4[d];
      const ny = y + DY4[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (state.ownerGrid[nIdx] !== 0 || !isFirmGround(terrain[nIdx])) continue;
      if (seen.indexOf(nIdx) !== -1) continue;
      seen.push(nIdx);
      if (seen.length >= minTiles) return true;
    }
  }
  return seen.length >= minTiles;
}

export function isValidSpawnTile(state, tx, ty) {
  if (!state.map) return false;
  const { width, height, terrain } = state.map;
  if (tx < 0 || tx >= width || ty < 0 || ty >= height) return false;
  const idx = ty * width + tx;
  if (!isFirmGround(terrain[idx]) || state.ownerGrid[idx] !== 0) return false;
  return hasMinimumSpawnArea(state, tx, ty, 16);
}

/** Capitale d'un humain sur la case choisie ; la partie s'ouvre dès que plus personne n'est attendu. */
export function foundCapital(state, human, tx, ty, toast) {
  if (!state.map || state.state !== 'SPAWN' || human.alive) return false;
  const refuse = (reason) => {
    if (toast && human.isPlayer) toast(reason, { tone: 'warning', feedback: true });
    return false;
  };
  const { width, height, terrain } = state.map;
  if (tx < 0 || tx >= width || ty < 0 || ty >= height) return false;

  const startIdx = ty * width + tx;
  if (isMeltingGround(terrain[startIdx])) return refuse('Cette glace fondra, choisissez la terre ferme');
  if (!isPassableTerrain(terrain[startIdx])) return refuse('Choisissez une terre praticable pour établir votre capitale');
  if (state.ownerGrid[startIdx] !== 0) {
    const occupant = state.getEntity(state.ownerGrid[startIdx]);
    // Dans le brouillard ou sur la vieille carte, on sait que la place est prise, pas par qui
    return refuse(state.rules.fog || hidesStartMap(state.rules) ? 'Des gens vivent déjà ici' : `Territoire déjà occupé par ${occupant ? theName(occupant) : 'une faction'}`);
  }

  const claimed = seedCluster(state, human, tx, ty, state.rules.startLand);
  if (claimed < 16) {
    wipeEntityTiles(state, human);
    return refuse('Zone trop étroite, choisissez un espace plus dégagé');
  }

  human.alive = true;
  human.troops = state.rules.startTroops;
  recomputeEntityStats(state, human);
  christenHuman(state, human, tx, ty);
  state.updateLeader();
  state.territoryDirty = true;
  openWhenSettled(state, toast);
  if (human.isPlayer) updateVision(state);
  return true;
}

function openWhenSettled(state, toast) {
  if (state.humans.every((h) => h.alive || h.hasLeft)) openMatch(state, toast);
}

/** Un joueur parti avant d'avoir une capitale n'aura pas de pays : plus personne ne l'attend. */
export function giveUpCapital(state, human, toast) {
  human.hasLeft = true;
  openWhenSettled(state, toast);
}

// Joueurs d'abord, puis nations : quelques noms, et le nombre des autres
function campMates(state) {
  const mates = state.entities.filter((e) => e.alive && isCampAlly(e, state.player) && !e.isPlayer).map((e) => e.name);
  if (mates.length === 0) return 'vous seul';
  const shown = mates.slice(0, 3).join(', ');
  return mates.length > 3 ? `${shown} et ${mates.length - 3} autre${mates.length > 4 ? 's' : ''}` : shown;
}

function openMatch(state, toast) {
  state.state = 'PLAYING';
  state.elapsedSeconds = 0;
  state.matchOutcome = null;
  state.endReason = null;
  state.outcomeDismissed = false;
  if (toast) toast('Capitale fondée', { logOnly: true });
  if (toast && state.player.camp > 0) toast(`Votre camp : ${campMates(state)}`, { icon: 'alliance', tone: 'success' });
}

/** Installe au hasard les humains encore sans capitale, dans l'ordre de la table ; false si l'un d'eux n'a trouvé aucun site. */
export function foundCapitalsAtRandom(state, toast) {
  if (!state.map || state.state !== 'SPAWN') return false;
  let complete = true;
  for (const human of state.humans) {
    if (human.alive || human.hasLeft) continue;
    const site = pickPlayerSite(state, human, makeShuffle(state), (x, y) => isValidSpawnTile(state, x, y));
    if (!site || !foundCapital(state, human, site.x, site.y, toast)) complete = false;
  }
  return complete;
}

/** Un pas de la pose des capitales, à plusieurs : passé le délai (ou si le hasard est la règle), les retardataires sont installés. */
export function advancePlacement(state, toast) {
  state.placementTicks++;
  if (state.rules.capital !== 'random' && state.placementTicks < PLACEMENT_TICKS) return;
  // Carte saturée : celui qui n'a trouvé aucune terre assiste à la partie
  if (!foundCapitalsAtRandom(state, toast)) openMatch(state, toast);
}

/** Avancement de la pose des capitales vu de cet écran : { founded, ready, total, remaining } ; null en solo ou hors de cette phase. */
export function inspectPlacement(state) {
  if (!state.table || state.state !== 'SPAWN') return null;
  const expected = state.humans.filter((h) => !h.hasLeft);
  return {
    founded: state.player.alive,
    ready: expected.filter((h) => h.alive).length,
    total: expected.length,
    remaining: Math.max(0, (PLACEMENT_TICKS - state.placementTicks) * TICK_STEP),
  };
}

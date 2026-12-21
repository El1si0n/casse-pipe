/**
 * Rôle : Marques de la vue Politique : relation de chaque nation au joueur, alliances voisines, traîtres et couleurs de liseré.
 * Exports : buildPoliticalMarks, politicalMarksKey, politicalBorderColor, POLITICAL_HATCH_STEP.
 * Dépendances : src/core/format.js.
 */

import { packRGBA } from '../core/format.js';

const REL_WAR = 1;
const REL_TRUCE = 2;
const WAR_BORDER = packRGBA(255, 92, 84, 255);
const ALLY_BORDER = packRGBA(245, 245, 247, 240);
const TRUCE_BORDER = packRGBA(214, 216, 222, 226);
// Hachures diagonales des traîtres : une diagonale sur POLITICAL_HATCH_STEP, fondue dans l'aplat de la nation
const HATCH_RED = [255, 69, 58];
const HATCH_MIX = 0.46;
export const POLITICAL_HATCH_STEP = 6;

function pairKey(a, b) {
  return a < b ? a * 65536 + b : b * 65536 + a;
}

// Seules les nations portent la diplomatie ; les alliances sont publiques (déjà révélées au survol d'une nation).
export function buildPoliticalMarks(engine, maxId, fillAlpha) {
  const rel = new Uint8Array(maxId + 1);
  const traitor = new Uint8Array(maxId + 1);
  const hatchLUT = new Uint32Array(maxId + 1);
  const allyPairs = new Set();
  const player = engine.player;
  const playing = engine.state === 'PLAYING';
  const playerId = playing && player && player.alive ? player.id : 0;

  if (playing) {
    for (let i = 0; i < engine.entities.length; i++) {
      const ent = engine.entities[i];
      if (!ent.alive || ent.type === 'bot') continue;
      const allies = engine.getEntityAllyIds(ent.id);
      for (let a = 0; a < allies.length; a++) allyPairs.add(pairKey(ent.id, allies[a]));

      if (engine.getTraitorRemaining(ent.id) > 0) {
        traitor[ent.id] = 1;
        const f = ent.palette.fill;
        hatchLUT[ent.id] = packRGBA(
          Math.round(f[0] + (HATCH_RED[0] - f[0]) * HATCH_MIX),
          Math.round(f[1] + (HATCH_RED[1] - f[1]) * HATCH_MIX),
          Math.round(f[2] + (HATCH_RED[2] - f[2]) * HATCH_MIX),
          Math.min(255, fillAlpha + 24)
        );
      }

      if (playerId && ent.id !== playerId) {
        if (engine.isAtWarWithPlayer(ent.id)) rel[ent.id] = REL_WAR;
        else if (engine.getTruceRemainingWithPlayer(ent.id) > 0) rel[ent.id] = REL_TRUCE;
      }
    }
  }
  return { rel, traitor, hatchLUT, allyPairs, playerId };
}

// Empreinte des marques : une repeinte complète n'est utile que lorsqu'elle change (fin de trêve, statut de traître).
export function politicalMarksKey(engine) {
  if (engine.state !== 'PLAYING') return '';
  const marks = buildPoliticalMarks(engine, 0, 0);
  let key = `${marks.playerId}|${[...marks.allyPairs].sort((a, b) => a - b).join(',')}|`;
  for (let i = 0; i < engine.entities.length; i++) {
    const ent = engine.entities[i];
    if (!ent.alive || ent.type === 'bot') continue;
    const war = marks.playerId && ent.id !== marks.playerId && engine.isAtWarWithPlayer(ent.id) ? 'w' : '';
    const truce = marks.playerId && ent.id !== marks.playerId && engine.getTruceRemainingWithPlayer(ent.id) > 0 ? 't' : '';
    const traitor = engine.getTraitorRemaining(ent.id) > 0 ? 'x' : '';
    if (war || truce || traitor) key += `${ent.id}${war}${truce}${traitor};`;
  }
  return key;
}

// Liseré entre deux territoires voisins : alliance (ivoire), guerre avec le joueur (rouge), trêve avec le joueur (tirets).
export function politicalBorderColor(marks, id, neighborId, x, y, defaultColor) {
  if (marks.allyPairs.has(pairKey(id, neighborId))) return ALLY_BORDER;
  const pid = marks.playerId;
  if (pid && (id === pid || neighborId === pid)) {
    const relation = marks.rel[id === pid ? neighborId : id];
    if (relation === REL_WAR) return WAR_BORDER;
    if (relation === REL_TRUCE) return (x + y) & 2 ? TRUCE_BORDER : defaultColor;
  }
  return defaultColor;
}

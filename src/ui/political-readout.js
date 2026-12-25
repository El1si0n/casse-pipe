/**
 * Rôle : Fiche de la vue Politique d'un pays survolé (part des terres, relation avec le joueur, alliés, guerres en cours, nature) et relation seule, reprise par la vue Paysage.
 * Exports : describeNation, playerRelation.
 * Dépendances : src/config/factions.js, src/core/format.js, src/game/camps.js, src/game/diplomacy.js.
 */

import { TRIBE_TEMPERS } from '../config/factions.js';
import { formatClock, formatDelay } from '../core/format.js';
import { campName, isCampAlly } from '../game/camps.js';
import { isActivelyAtWar } from '../game/diplomacy.js';

const MAX_NAMES = 2;

/** Ce qui lie un pays au joueur (alliance, guerre, trêve : isBinding), sinon son humeur ; null si rien n'est connu. */
export function playerRelation(engine, ent) {
  if (engine.state !== 'PLAYING' || ent.isPlayer) return null;
  const dip = engine.inspectDiplomacyTarget(ent.id);
  let label = '';
  if (dip.eligible && dip.allied) label = Number.isFinite(dip.allianceRemaining) ? `Allié ${formatClock(dip.allianceRemaining)}` : 'Allié';
  else if (engine.isAtWarWithPlayer(ent.id)) label = 'En guerre';
  else if (dip.eligible && dip.truceRemaining > 0) label = `Trêve ${formatDelay(dip.truceRemaining)}`;
  if (label) return { label, isBinding: true, dip };
  return dip.eligible ? { label: dip.attitudeLabel, isBinding: false, dip } : null;
}

function withPlayer({ label, dip }) {
  if (dip.betrayalMarkKind === 'betrayal') return `${label}, vous a trahi`;
  if (dip.betrayalMarkKind === 'conflict') return `${label}, alliance rompue`;
  return label;
}

// Un nom par ligne, le surplus compté à la suite du dernier
function nameLines(names) {
  const lines = names.slice(0, MAX_NAMES);
  if (names.length > MAX_NAMES) lines[MAX_NAMES - 1] += ` +${names.length - MAX_NAMES}`;
  return lines;
}

// Une tribu dit son caractère, un humain qu'il en est un ; une nation porte déjà son titre
function natureOf(ent) {
  if (ent.type === 'bot') return TRIBE_TEMPERS[ent.tribeTemper].label;
  return ent.isHuman && !ent.isPlayer ? 'Joueur' : '';
}

/** Fiche d'un pays : stats à droite du nom, puis rows, des couples [intitulé, lignes]. Une rubrique vide n'y figure pas. */
export function describeNation(engine, ent, isLive) {
  const land = engine.map.totalPassableLand;
  const stats = [];
  // Dans le brouillard, l'étendue d'un pays étranger et ses affaires lointaines ne se devinent pas
  if (!isLive) stats.push('Hors de vue');
  else if (land > 0 && (!engine.fog || ent.isPlayer)) stats.push(`${((ent.tileCount / land) * 100).toFixed(1)} % des terres`);

  const rows = [];
  const nature = natureOf(ent);
  if (nature) rows.push(['Nature', [nature]]);
  if (engine.state !== 'PLAYING') return { stats, rows };

  // Un camp adverse se nomme : la liste de ses membres serait trop longue. « Allié » dit déjà le nôtre
  const hasCamp = ent.camp > 0;
  if (hasCamp && !ent.isPlayer && !isCampAlly(ent, engine.player)) rows.push(['Camp', [campName(ent.camp, engine.rules)]]);
  const traitorLeft = engine.getTraitorRemaining(ent.id);
  if (traitorLeft > 0) rows.push(['Statut', [ent.isPlayer ? `Traître ${formatDelay(traitorLeft)}` : 'Traître']]);
  const relation = playerRelation(engine, ent);
  if (relation) rows.push(['Avec vous', [withPlayer(relation)]]);

  // Le joueur ne figure pas dans ces listes : « Avec vous » a déjà parlé de lui
  const isKnown = (other) => other && other.alive && other.id !== ent.id && !other.isPlayer && engine.hasMetPlayer(other);
  if (!hasCamp && ent.type !== 'bot') {
    const allies = engine.getEntityAllyIds(ent.id).filter((id) => isKnown(engine.getEntity(id)));
    if (allies.length > 0) rows.push(['Alliés', nameLines(allies.map((id) => engine.nameOf(id)))]);
  }
  const enemies = engine.entities.filter((other) => isKnown(other) && isActivelyAtWar(ent, other));
  if (enemies.length > 0) rows.push(['Ennemis', nameLines(enemies.map((other) => engine.nameOf(other.id)))]);
  return { stats, rows };
}

/**
 * Rôle : Réactions diplomatiques en combat (dont bilan de guerre), inspection UI (cible, alliance, trêve) et mise à jour périodique.
 * Exports : getAttitudeLabel, listExpiringPlayerAlliances, inspectDiplomacyTarget, onHostileAction, updateDiplomacy.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, alliance-duty.js, contacts.js, diplomacy.js, diplomacy-dilemma.js, emissaries.js, intel.js, truces.js, war-fatigue.js, det-math.js, core/format.js, french.js.
 */

import {
  ALLIANCE_EXPIRE_TRUCE,
  ALLIANCE_RENEW_WINDOW,
  HEGEMON_LAND_SHARE,
  PROPOSAL_COOLDOWN,
  REL_ATTACK_ALLY_CAPTURE,
  REL_ATTACK_ALLY_DECLARE,
  REL_ATTACK_CAPTURE,
  REL_ATTACK_DECLARE,
  REL_HELP_ENEMY_CAPTURE,
  REL_HELP_ENEMY_DECLARE,
  REL_PEACE_BORDER_CAP,
  REL_PEACE_BORDER_PER_SEC,
  RELATION_DECAY_PER_SEC,
} from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { formatDelay, GAP } from '../core/format.js';
import { TheName, theName } from '../core/french.js';
import {
  adjustRelation,
  areAllied,
  dirKey,
  getAlliance,
  getAllyCount,
  getAllyIds,
  getPlayerBetrayalMark,
  getRelation,
  getTraitorRemaining,
  getTruce,
  hasPendingEmissary,
  isDiplomaticNation,
  isTraitor,
  pairKey,
  setRelation,
} from '../state/diplomacy-store.js';
import { callAllyToDefense, judgeDefenseCalls } from './alliance-duty.js';
import { hasMet } from './contacts.js';
import {
  hasPendingDilemma,
  registerTriangleDilemma,
  updateDiplomacyDilemmas,
} from './diplomacy-dilemma.js';
import {
  countAliveNations,
  drawAcceptance,
  evaluateAllianceAcceptance,
  isActivelyAtWar,
  isBreakable,
  pushHumanOffer,
  signAlliance,
} from './diplomacy.js';
import { emissaryEscort } from './emissaries.js';
import { updateIntel } from './intel.js';
import { decayWarLedgers, inspectPlayerTruce, recordWarAction } from './truces.js';
import { updateWarFatigue } from './war-fatigue.js';

export function getAttitudeLabel(rel) {
  if (rel >= 28) return 'Amical';
  if (rel >= 10) return 'Cordial';
  if (rel <= -32) return 'Hostile';
  if (rel <= -12) return 'Méfiant';
  return 'Neutre';
}

// Alliances du joueur entrées dans la fenêtre de renouvellement sans offre IA en attente
export function listExpiringPlayerAlliances(state) {
  const player = state.player;
  if (!player || !player.alive || !player.isHuman || countAliveNations(state) <= 2) return [];
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const out = [];
  for (const alliance of dip.alliances.values()) {
    if (alliance.a !== player.id && alliance.b !== player.id) continue;
    const remaining = alliance.expiresAt - now;
    if (remaining <= 0 || remaining > ALLIANCE_RENEW_WINDOW) continue;
    const allyId = alliance.a === player.id ? alliance.b : alliance.a;
    if (dip.offers.some((o) => o.fromId === allyId && o.toId === player.id)) continue;
    const ally = state.getEntity(allyId);
    if (!ally || !ally.alive) continue;
    const cdUntil = dip.cooldowns.get(dirKey(player.id, allyId)) || 0;
    out.push({
      allyId,
      remaining,
      cooldownRemaining: Math.max(0, cdUntil - now),
      // Renouvellement déjà proposé à un allié humain, qui n'a pas encore répondu
      offered: dip.offers.some((o) => o.fromId === player.id && o.toId === allyId),
    });
  }
  return out;
}

export function inspectDiplomacyTarget(state, targetId) {
  const player = state.player;
  const target = state.getEntity(targetId);
  if (!player || !player.alive || !player.isHuman || !isDiplomaticNation(target) || target === player || !hasMet(state, player, target)) {
    return { eligible: false };
  }

  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const rel = getRelation(dip, player.id, target.id);
  const alliance = getAlliance(dip, player.id, target.id);
  const truce = getTruce(dip, player.id, target.id, now);
  const truceRemaining = truce ? Math.max(0, truce.until - now) : 0;
  const cdUntil = dip.cooldowns.get(dirKey(player.id, target.id)) || 0;
  const cooldownRemaining = cdUntil > now ? cdUntil - now : 0;
  const playerTraitorRem = getTraitorRemaining(dip, player.id, now);
  const allyIds = getAllyIds(dip, target.id);
  const allianceRemaining = alliance ? Math.max(0, alliance.expiresAt - now) : 0;
  const canRenew = Boolean(alliance && allianceRemaining <= ALLIANCE_RENEW_WINDOW && countAliveNations(state) > 2);

  let canPropose = false;
  let proposeMeta = '';
  if (!alliance) {
    if (playerTraitorRem > 0) proposeMeta = `Traître ${Math.ceil(playerTraitorRem)}s`;
    else if (truceRemaining > 0 && truce.reason !== 'negotiated') proposeMeta = `Trêve ${formatDelay(truceRemaining)}`;
    else if (cooldownRemaining > 0) proposeMeta = `Attente ${Math.ceil(cooldownRemaining)}s`;
    else if (getAllyCount(dip, player.id) >= state.rules.alliesMax) proposeMeta = `Max ${state.rules.alliesMax}`;
    else if (allyIds.length >= state.rules.alliesMax) proposeMeta = 'Complet';
    else if (countAliveNations(state) <= 2) proposeMeta = 'Duel final';
    else if (isActivelyAtWar(player, target)) proposeMeta = 'En guerre';
    else if (hasPendingEmissary(dip, player.id, target.id)) proposeMeta = 'Émissaire en route';
    else if (!emissaryEscort(player)) proposeMeta = 'Effectif faible';
    else {
      const evalRes = evaluateAllianceAcceptance(state, player, target, false);
      canPropose = evalRes.chance > 0;
      proposeMeta = evalRes.label;
    }
  }
  const truceInfo = alliance ? { context: false, canRequest: false, meta: '' } : inspectPlayerTruce(state, player, target);
  // L'émissaire part escorté : sans troupes à détacher, pas de demande de trêve possible
  if (truceInfo.canRequest && !emissaryEscort(player)) {
    truceInfo.canRequest = false;
    truceInfo.meta = 'Effectif faible';
  }

  return {
    eligible: true,
    alliancesAllowed: state.rules.alliesMax > 0 && player.camp === 0 && target.camp === 0,
    targetId: target.id,
    relation: Math.round(rel),
    attitudeLabel: getAttitudeLabel(rel),
    allied: Boolean(alliance),
    canBetray: isBreakable(state, alliance),
    allianceRemaining,
    canRenew,
    truceRemaining,
    truceReason: truce ? truce.reason : null,
    canPropose,
    proposeMeta,
    truceContext: truceInfo.context,
    canRequestTruce: truceInfo.canRequest,
    truceMeta: truceInfo.meta,
    targetIsTraitor: isTraitor(dip, target.id, now),
    betrayalMarkKind: getPlayerBetrayalMark(dip, target.id, now)?.kind || null,
    allyIds,
  };
}

export function onHostileAction(state, attacker, defender, mode = 'declare', toast = null) {
  if (!isDiplomaticNation(attacker) || !isDiplomaticNation(defender) || attacker.id === defender.id) return;
  const dip = state.diplomacy;

  adjustRelation(dip, attacker.id, defender.id, mode === 'declare' ? REL_ATTACK_DECLARE : REL_ATTACK_CAPTURE);
  recordWarAction(state, attacker, defender, mode);

  // L'ennemi de mon ennemi : si le défenseur attaquait une nation tierce, celle-ci apprécie l'attaquant
  const helpStep = mode === 'declare' ? REL_HELP_ENEMY_DECLARE : REL_HELP_ENEMY_CAPTURE;
  for (let i = 0; i < state.entities.length; i++) {
    const other = state.entities[i];
    if (!isDiplomaticNation(other) || other.id === attacker.id || other.id === defender.id) continue;
    const defAttackingOther =
      other.incomingFrom.has(defender.id) || defender.waves.some((w) => w.targetOwnerId === other.id);
    if (!defAttackingOther) continue;

    const cKey = `${attacker.id}>${defender.id}>${other.id}`;
    const already = dip.helpGainByConflict.get(cKey) || 0;
    if (already >= 30) continue;
    const gain = Math.min(30 - already, helpStep);
    dip.helpGainByConflict.set(cKey, already + gain);
    adjustRelation(dip, attacker.id, other.id, gain);
  }

  // Réaction des alliés du défenseur (dilemme de triangle ou appel défensif). Une riposte n'est pas une agression :
  // l'alliance n'oblige pas à soutenir celui qui a ouvert les hostilités
  const isRiposte = defender.waves.some((w) => w.targetOwnerId === attacker.id);
  const defAllies = getAllyIds(dip, defender.id);
  for (let i = 0; i < defAllies.length; i++) {
    const allyId = defAllies[i];
    if (allyId === attacker.id) continue;
    const ally = state.getEntity(allyId);
    if (!isDiplomaticNation(ally)) continue;

    if (areAllied(dip, allyId, attacker.id)) {
      registerTriangleDilemma(state, ally, attacker, defender);
    } else {
      if (!hasPendingDilemma(dip, allyId, attacker.id, defender.id)) {
        adjustRelation(
          dip,
          attacker.id,
          allyId,
          mode === 'declare' ? REL_ATTACK_ALLY_DECLARE : REL_ATTACK_ALLY_CAPTURE
        );
      }
      if (mode === 'declare' && !isRiposte) callAllyToDefense(state, ally, attacker, defender, toast);
    }
  }
}

export function updateDiplomacy(state, _stepDt, toast) {
  if (state._simTick % 15 !== 0) return;
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;

  for (let i = dip.offers.length - 1; i >= 0; i--) {
    const o = dip.offers[i];
    if (o.expiresAt > now) continue;
    dip.offers.splice(i, 1);
    // Offre d'alliance ignorée : l'envoyeur attend comme après un refus, sans rancune
    if (o.kind === 'alliance') dip.cooldowns.set(dirKey(o.fromId, o.toId), now + PROPOSAL_COOLDOWN);
    const from = state.getEntity(o.fromId);
    if (toast && from && from.isPlayer) toast(`${TheName(state.getEntity(o.toId))} n’a pas répondu à votre proposition`, { logOnly: true });
  }
  for (const [id, mark] of dip.playerBetrayers.entries()) {
    if (mark.until <= now) dip.playerBetrayers.delete(id);
  }
  updateIntel(state);
  updateDiplomacyDilemmas(state, toast);
  decayWarLedgers(state);
  updateWarFatigue(state, toast);
  for (const [k, t] of dip.truces.entries()) {
    if (t.until > now) continue;
    dip.truces.delete(k);
    const player = state.player;
    if (toast && t.reason === 'negotiated' && player && (t.a === player.id || t.b === player.id)) {
      const other = state.getEntity(t.a === player.id ? t.b : t.a);
      if (isDiplomaticNation(other)) toast(`Fin de la trêve avec ${theName(other)}`, { icon: 'truce', tone: 'warning' });
    }
  }
  for (const [id, until] of dip.traitorUntil.entries()) {
    if (until <= now) dip.traitorUntil.delete(id);
  }
  judgeDefenseCalls(state, toast);

  const finalDuel = countAliveNations(state) <= 2;
  for (const [key, alliance] of Array.from(dip.alliances.entries())) {
    const entA = state.getEntity(alliance.a);
    const entB = state.getEntity(alliance.b);
    if (!isDiplomaticNation(entA) || !isDiplomaticNation(entB)) {
      dip.alliances.delete(key);
      continue;
    }

    // Une alliance illimitée ne survit pas au duel final, sauf dans un camp : elle s'éteint comme les autres, sans renouvellement
    if (finalDuel && alliance.expiresAt === Infinity && !alliance.isCamp) alliance.expiresAt = now + ALLIANCE_RENEW_WINDOW;

    if (now >= alliance.expiresAt) {
      dip.alliances.delete(key);
      dip.offers = dip.offers.filter((o) => pairKey(o.fromId, o.toId) !== key);
      dip.truces.set(key, { a: alliance.a, b: alliance.b, until: now + ALLIANCE_EXPIRE_TRUCE, reason: 'expired' });
      state.territoryDirty = true;
      if (toast && (entA.isPlayer || entB.isPlayer)) {
        const other = entA.isPlayer ? entB : entA;
        toast(`Alliance avec ${theName(other)} expirée${GAP}Trêve\u00a0${ALLIANCE_EXPIRE_TRUCE}s`, {
          icon: 'truce',
          tone: 'warning',
        });
      }
      continue;
    }

    if (!alliance.renewOffered && alliance.expiresAt - now <= ALLIANCE_RENEW_WINDOW) {
      alliance.renewOffered = true;
      // Deux humains se le proposent eux-mêmes : chacun voit l'alliance prendre fin
      if (entA.isHuman && entB.isHuman) continue;
      if (entA.isHuman || entB.isHuman) {
        const aiEnt = entA.isHuman ? entB : entA;
        const human = entA.isHuman ? entA : entB;
        if (evaluateAllianceAcceptance(state, human, aiEnt, true).accept) {
          pushHumanOffer(state, aiEnt, human, 'renewal', toast);
        }
      } else {
        // Comme entre une IA et un humain : l'un des deux doit le vouloir, l'autre répond selon ses chances
        const evalB = evaluateAllianceAcceptance(state, entA, entB, true);
        const evalA = evaluateAllianceAcceptance(state, entB, entA, true);
        const agreed =
          (evalA.accept && evalB.accept) ||
          (evalA.accept && drawAcceptance(state, evalB.chance)) ||
          (evalB.accept && drawAcceptance(state, evalA.chance));
        if (agreed) signAlliance(state, entA, entB, null, true);
      }
    }
  }

  for (const [key, val] of Array.from(dip.relations.entries())) {
    const [aStr, bStr] = key.split(':');
    const aId = Number(aStr);
    const bId = Number(bStr);
    if (areAllied(dip, aId, bId)) continue;
    const entA = state.getEntity(aId);
    const entB = state.getEntity(bId);
    if (!entA || !entB || !entA.alive || !entB.alive) {
      dip.relations.delete(key);
      continue;
    }
    if (isActivelyAtWar(entA, entB)) continue;
    const next = val > 0 ? Math.max(0, val - RELATION_DECAY_PER_SEC) : Math.min(0, val + RELATION_DECAY_PER_SEC);
    setRelation(dip, aId, bId, next);
  }

  if (now - dip._lastBorderTick >= 5) {
    dip._lastBorderTick = now;
    dip.helpGainByConflict.clear();
    const totalLand = Math.max(1, state.map ? state.map.totalPassableLand : 1);
    const nations = state.entities.filter((e) => isDiplomaticNation(e));
    for (let i = 0; i < nations.length; i++) {
      const a = nations[i];
      const aShare = a.tileCount / totalLand;
      for (let j = i + 1; j < nations.length; j++) {
        const b = nations[j];
        if (areAllied(dip, a.id, b.id) || isActivelyAtWar(a, b)) continue;
        const bShare = b.tileCount / totalLand;
        if (aShare >= HEGEMON_LAND_SHARE || bShare >= HEGEMON_LAND_SHARE) {
          const cur = getRelation(dip, a.id, b.id);
          if (cur > -32) adjustRelation(dip, a.id, b.id, -1.6);
        } else if (!isTraitor(dip, a.id, now) && !isTraitor(dip, b.id, now)) {
          const dist = DMath.hypot(a.labelX - b.labelX, a.labelY - b.labelY);
          const cur = getRelation(dip, a.id, b.id);
          if (dist < 140 && cur >= -5 && cur < REL_PEACE_BORDER_CAP) {
            adjustRelation(dip, a.id, b.id, REL_PEACE_BORDER_PER_SEC * 5);
          }
        }
      }
    }
  }
}

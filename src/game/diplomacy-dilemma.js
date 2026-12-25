/**
 * Rôle : Délibération et résolution probabiliste des dilemmes de triangle d'alliances (A allié à B et C).
 * Exports : hasPendingDilemma, registerTriangleDilemma, updateDiplomacyDilemmas.
 * Dépendances : config/diplomacy.js, state/diplomacy-store.js, diplomacy.js, alliance-duty.js, intel.js, det-math.js, core/format.js, french.js.
 */

import {
  ALLIANCE_EXPIRE_TRUCE,
  CONFLICT_MARK_DURATION,
  DILEMMA_MAX_DELAY,
  DILEMMA_MIN_DELAY,
  DILEMMA_TEMP,
  HEGEMON_LAND_SHARE,
} from '../config/diplomacy.js';
import * as DMath from '../core/det-math.js';
import { GAP } from '../core/format.js';
import { TheName, theName } from '../core/french.js';
import {
  adjustRelation,
  areAllied,
  getRelation,
  isDiplomaticNation,
  pairKey,
  recordPlayerBetrayalMark,
} from '../state/diplomacy-store.js';
import { callAllyToDefense } from './alliance-duty.js';
import { isActivelyAtWar } from './diplomacy.js';
import { knownTroops } from './intel.js';

const DILEMMA_ARCHETYPE_TUNING = {
  cautious: { victimBonus: 10, powerWeight: 7, neutralBias: -4, tempMult: 0.9 },
  balanced: { victimBonus: 7, powerWeight: 11, neutralBias: -11, tempMult: 1.0 },
  impulsive: { victimBonus: 4, powerWeight: 12, neutralBias: -18, tempMult: 1.35 },
  expansionist: { victimBonus: 3, powerWeight: 15, neutralBias: -16, tempMult: 1.05 },
};

export function hasPendingDilemma(dip, allyId, idA, idB) {
  if (!dip || !dip.dilemmas) return false;
  for (let i = 0; i < dip.dilemmas.length; i++) {
    const d = dip.dilemmas[i];
    if (d.allyId !== allyId) continue;
    if (
      (d.attackerId === idA && d.defenderId === idB) ||
      (d.attackerId === idB && d.defenderId === idA)
    ) {
      return true;
    }
  }
  return false;
}

export function registerTriangleDilemma(state, ally, attacker, defender) {
  const dip = state.diplomacy;
  if (ally.isHuman) return true; // un humain choisit son camp lui-même
  if (state.rules.betrayal === 'none') return true; // aucune alliance ne se rompt : il reste neutre
  if (hasPendingDilemma(dip, ally.id, attacker.id, defender.id)) return true;

  const delay = DILEMMA_MIN_DELAY + state.rng() * (DILEMMA_MAX_DELAY - DILEMMA_MIN_DELAY);
  dip.dilemmas.push({
    allyId: ally.id,
    attackerId: attacker.id,
    defenderId: defender.id,
    resolveAt: state.elapsedSeconds + delay,
  });
  adjustRelation(dip, attacker.id, ally.id, -6);
  return true;
}

function chooseDilemmaOutcome(state, ally, attacker, defender) {
  const dip = state.diplomacy;
  const tuning = DILEMMA_ARCHETYPE_TUNING[ally.archetype] || DILEMMA_ARCHETYPE_TUNING.balanced;

  const relDef = getRelation(dip, ally.id, defender.id);
  const relAtt = getRelation(dip, ally.id, attacker.id);

  const attPower = knownTroops(state, ally, attacker) + attacker.tileCount * 1.35;
  const defPower = knownTroops(state, ally, defender) + defender.tileCount * 1.35;
  const allyPower = Math.max(200, ally.troops + ally.tileCount * 1.35);
  const powerBalance = Math.max(-1, Math.min(1, DMath.log((attPower + 120) / (defPower + 120))));

  const distAtt = DMath.hypot(ally.labelX - attacker.labelX, ally.labelY - attacker.labelY);
  const distDef = DMath.hypot(ally.labelX - defender.labelX, ally.labelY - defender.labelY);
  const fearAtt = Math.max(0, 1 - distAtt / 140) * Math.min(2.2, attPower / allyPower) * 6;
  const fearDef = Math.max(0, 1 - distDef / 140) * Math.min(2.2, defPower / allyPower) * 6;

  let uDef = relDef * 0.65 + tuning.victimBonus - powerBalance * tuning.powerWeight + fearDef - fearAtt * 0.45;
  let uAtt = relAtt * 0.65 + powerBalance * tuning.powerWeight + fearAtt - fearDef * 0.45;

  const totalLand = Math.max(1, state.map ? state.map.totalPassableLand : 1);
  const attShare = attacker.tileCount / totalLand;
  const defShare = defender.tileCount / totalLand;
  if (attShare >= HEGEMON_LAND_SHARE && defShare < HEGEMON_LAND_SHARE) {
    uAtt -= 9;
    uDef += 6;
  } else if (defShare >= HEGEMON_LAND_SHARE && attShare < HEGEMON_LAND_SHARE) {
    uDef -= 9;
    uAtt += 6;
  }

  const underPressure = ally.incomingFrom.size > 0 ? 14 : 0;
  const uNeutral = (uDef + uAtt) * 0.5 + tuning.neutralBias + underPressure - Math.abs(uDef - uAtt) * 0.28;

  const temp = DILEMMA_TEMP * tuning.tempMult;
  const maxU = Math.max(uDef, uAtt, uNeutral);
  const wDef = DMath.exp((uDef - maxU) / temp);
  const wAtt = DMath.exp((uAtt - maxU) / temp);
  const wNeu = DMath.exp((uNeutral - maxU) / temp);

  let roll = state.rng() * (wDef + wAtt + wNeu);
  if (roll < wDef) return 'defend';
  roll -= wDef;
  if (roll < wAtt) return 'back_attacker';
  return 'neutral';
}

function breakConflictAlliance(state, ally, dropped, relDelta) {
  const dip = state.diplomacy;
  const now = state.elapsedSeconds;
  const key = pairKey(ally.id, dropped.id);
  dip.alliances.delete(key);
  dip.offers = dip.offers.filter((o) => pairKey(o.fromId, o.toId) !== key);
  dip.truces.set(key, {
    a: Math.min(ally.id, dropped.id),
    b: Math.max(ally.id, dropped.id),
    until: now + ALLIANCE_EXPIRE_TRUCE,
    reason: 'conflict',
  });
  adjustRelation(dip, ally.id, dropped.id, relDelta);
  state.territoryDirty = true;
}

function notifyPlayerConflictDrop(state, ally, toastMsg, tone, toast) {
  recordPlayerBetrayalMark(state.diplomacy, ally.id, state.elapsedSeconds, 'conflict', CONFLICT_MARK_DURATION);
  if (toast) toast(toastMsg, { icon: 'betrayal', tone, important: true });
}

export function updateDiplomacyDilemmas(state, toast) {
  const dip = state.diplomacy;
  if (!dip.dilemmas || dip.dilemmas.length === 0) return;
  const now = state.elapsedSeconds;

  for (let i = dip.dilemmas.length - 1; i >= 0; i--) {
    const d = dip.dilemmas[i];
    const ally = state.getEntity(d.allyId);
    const attacker = state.getEntity(d.attackerId);
    const defender = state.getEntity(d.defenderId);

    const stillValid =
      isDiplomaticNation(ally) &&
      isDiplomaticNation(attacker) &&
      isDiplomaticNation(defender) &&
      areAllied(dip, ally.id, attacker.id) &&
      areAllied(dip, ally.id, defender.id) &&
      isActivelyAtWar(attacker, defender);

    if (!stillValid) {
      dip.dilemmas.splice(i, 1);
      continue;
    }
    if (now < d.resolveAt) continue;

    dip.dilemmas.splice(i, 1);
    const choice = chooseDilemmaOutcome(state, ally, attacker, defender);

    if (choice === 'defend') {
      breakConflictAlliance(state, ally, attacker, -20);
      adjustRelation(dip, ally.id, defender.id, 6);
      callAllyToDefense(state, ally, attacker, defender, toast);
      if (attacker.isPlayer) {
        notifyPlayerConflictDrop(
          state,
          ally,
          `${TheName(ally)} soutient ${theName(defender)} et rompt votre alliance${GAP}Trêve\u00a0${ALLIANCE_EXPIRE_TRUCE}s`,
          'danger',
          toast
        );
      } else if (defender.isPlayer && toast) {
        toast(`${TheName(ally)} choisit votre camp et rompt avec ${theName(attacker)}`, {
          icon: 'shield',
          tone: 'success',
        });
      } else if (toast) {
        toast(`${TheName(ally)} choisit ${theName(defender)} et rompt avec ${theName(attacker)}`, {
          logOnly: true,
          scope: 'world',
          about: [ally, attacker, defender],
        });
      }
    } else if (choice === 'back_attacker') {
      breakConflictAlliance(state, ally, defender, -22);
      adjustRelation(dip, ally.id, attacker.id, 6);
      if (defender.isPlayer) {
        notifyPlayerConflictDrop(
          state,
          ally,
          `${TheName(ally)} soutient ${theName(attacker)} et rompt votre alliance${GAP}Trêve\u00a0${ALLIANCE_EXPIRE_TRUCE}s`,
          'danger',
          toast
        );
      } else if (attacker.isPlayer && toast) {
        toast(`${TheName(ally)} choisit votre camp et rompt avec ${theName(defender)}`, {
          icon: 'alliance',
          tone: 'success',
        });
      } else if (toast) {
        toast(`${TheName(ally)} choisit ${theName(attacker)} et rompt avec ${theName(defender)}`, {
          logOnly: true,
          scope: 'world',
          about: [ally, attacker, defender],
        });
      }
    } else {
      breakConflictAlliance(state, ally, attacker, -12);
      breakConflictAlliance(state, ally, defender, -12);
      if (attacker.isPlayer || defender.isPlayer) {
        notifyPlayerConflictDrop(
          state,
          ally,
          `${TheName(ally)} reste neutre et rompt votre alliance${GAP}Trêve\u00a0${ALLIANCE_EXPIRE_TRUCE}s`,
          'warning',
          toast
        );
      } else if (toast) {
        toast(`${TheName(ally)} reste neutre et rompt avec ${theName(attacker)} et ${theName(defender)}`, {
          logOnly: true,
          scope: 'world',
          about: [ally, attacker, defender],
        });
      }
    }
  }
}

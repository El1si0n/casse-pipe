/**
 * Rôle : Lecture de la partie pour l'écran du joueur : état, unités et terres qu'il peut voir (brouillard compris), ce qu'il sait des autres factions, actions possibles. Ne change jamais la partie.
 * Exports : PlayerView.
 * Dépendances : state/*, capitals, contacts, diplomacy*, emissaries, espionage, match-report, player-fronts, ships.
 */

import {
  areAllied, getActiveBetrayalTruceIds, getAllyIds, getPendingDiplomacyOffers,
  getPlayerBetrayalMark, getTraitorRemaining, getTruceRemaining, openingPeaceLeft,
} from '../state/diplomacy-store.js';
import { GameState } from '../state/game-state.js';
import { hidesStartMap, normalizeRules } from '../state/match-rules.js';
import { inspectPlacement, isValidSpawnTile } from './capitals.js';
import { hasMet } from './contacts.js';
import { getContingentAt, inspectReinforceTarget } from './diplomacy-aid.js';
import { inspectDiplomacyTarget, listExpiringPlayerAlliances } from './diplomacy-events.js';
import { isActivelyAtWar } from './diplomacy.js';
import { getEmissaryAt } from './emissaries.js';
import { inspectSpyTarget, visibleEmissaries } from './espionage.js';
import { buildMatchReport } from './match-report.js';
import { getPlayerFronts } from './player-fronts.js';
import { getShipAt, inspectNavalTarget } from './ships.js';

export class PlayerView {
  constructor() {
    this.world = new GameState();
  }

  get state() { return this.world.state; }
  set state(v) { this.world.state = v; }
  get viewMode() { return this.world.viewMode; }
  set viewMode(v) { this.world.viewMode = v; }
  get climateLens() { return this.world.climateLens; }
  get sizeKey() { return this.world.sizeKey; }
  set sizeKey(v) { this.world.sizeKey = v; }
  get rules() { return this.world.rules; }
  set rules(v) { this.world.rules = normalizeRules(v); }
  get map() { return this.world.map; }
  get ownerGrid() { return this.world.ownerGrid; }
  get frontHeat() { return this.world.frontHeat; }
  get clashGrid() { return this.world.clashGrid; }
  get pockets() { return this.world.pockets; }
  get entities() { return this.world.entities; }
  get player() { return this.world.player; }
  get humans() { return this.world.humans; }
  get isMultiplayer() { return this.world.table !== null; }
  get leaderId() { return this.world.leaderId; }
  get paused() { return this.world.paused; }
  get speed() { return this.world.speed; }
  get elapsedSeconds() { return this.world.elapsedSeconds; }
  get season() { return this.world.season; }
  get openingPeaceLeft() { return openingPeaceLeft(this.world); }
  get attackRatio() { return this.world.attackRatio; }
  set attackRatio(v) { this.world.attackRatio = v; }
  get matchOutcome() { return this.world.matchOutcome; }
  get outcomeDismissed() { return this.world.outcomeDismissed; }
  set outcomeDismissed(v) { this.world.outcomeDismissed = v; }
  get territoryDirty() { return this.world.territoryDirty; }
  set territoryDirty(v) { this.world.territoryDirty = v; }
  get territoryNeedsPaint() { return this.world.territoryDirty || this.world.territoryPartialDirty; }
  getTerritoryDirtyRegion() { return this.world.getDirtyRegion(); }
  clearTerritoryDirty() { this.world.clearTerritoryDirty(); }
  // Unités étrangères : seulement celles que le brouillard ne cache pas
  get ships() { return this.onlySeen(this.world.ships); }
  get contingents() { return this.onlySeen(this.world.diplomacy.contingents); }
  get emissaries() { return this.onlySeen(visibleEmissaries(this.world)); }

  /** Vue du joueur dans le brouillard de guerre, null quand rien n'est caché. */
  get fog() {
    const { vision } = this.world;
    return vision && !vision.revealed ? vision : null;
  }

  /** Vieille carte, dans le menu et jusqu'à la capitale posée : ni relief ni pays, seulement le contour des terres. */
  get seesOldMap() {
    const { state, player, rules } = this.world;
    return hidesStartMap(rules) && (state === 'MENU' || (state === 'SPAWN' && !player.alive));
  }

  /** Propriétaire de chaque case tel que le joueur le connaît : à afficher à la place d'ownerGrid. */
  get shownGrid() { return this.fog ? this.fog.shown : this.world.ownerGrid; }

  onlySeen(units) {
    const { fog } = this;
    return fog ? units.filter((u) => fog.isLive(u.x, u.y)) : units;
  }

  ifSeen(unit) {
    return unit && (!this.fog || this.fog.isLive(unit.x, unit.y)) ? unit : null;
  }

  hasMetPlayer(ent) {
    return !this.fog || hasMet(this.world, this.world.player, ent);
  }

  /** Où montrer une faction : { x, y, tiles, isLive } selon ce que le joueur en connaît, ou null s'il n'a jamais vu ses terres. */
  whereIs(ent) {
    if (this.seesOldMap) return null;
    const { fog } = this;
    const at = { x: ent.labelX || ent.centerX, y: ent.labelY || ent.centerY, tiles: ent.tileCount, isLive: true };
    if (!fog) return at;
    const x = Math.floor(at.x);
    const y = Math.floor(at.y);
    if (fog.isLive(x, y) && fog.shown[y * fog.width + x] === ent.id) return at;
    return fog.anchors.get(ent.id) || null;
  }

  /** Nom et titre d'une faction tels que le joueur les connaît : { name, title }. */
  labelOf(ent) {
    return (this.fog && !ent.isPlayer && this.fog.names.get(ent.id)) || ent;
  }

  /** Nom connu d'une faction désignée par son identifiant, disparue ou non. */
  nameOf(id) {
    const ent = this.world.getEntity(id);
    return ent ? this.labelOf(ent).name : '';
  }

  getEntity(id) {
    return this.world.getEntity(id);
  }

  isValidSpawnTile(tx, ty) {
    return !this.world.player.alive && isValidSpawnTile(this.world, tx, ty);
  }

  inspectPlacement() {
    return inspectPlacement(this.world);
  }

  inspectNavalTarget(rawX, rawY) {
    return inspectNavalTarget(this.world, rawX, rawY);
  }

  getShipAt(wx, wy, maxDist = 3.2) {
    return this.ifSeen(getShipAt(this.world, wx, wy, maxDist));
  }

  getContingentAt(wx, wy, maxDist = 3.2) {
    return this.ifSeen(getContingentAt(this.world, wx, wy, maxDist));
  }

  getEmissaryAt(wx, wy, maxDist = 3.6) {
    return this.ifSeen(getEmissaryAt(this.world, wx, wy, maxDist));
  }

  getMatchReport() {
    return buildMatchReport(this.world);
  }

  getPlayerFronts() {
    return getPlayerFronts(this.world);
  }

  getLeaderboard() {
    return this.world.getLeaderboard();
  }

  inspectDiplomacyTarget(targetId) {
    return inspectDiplomacyTarget(this.world, targetId);
  }

  inspectSpyTarget(targetId) {
    return inspectSpyTarget(this.world, this.world.player, this.world.getEntity(targetId));
  }

  getPendingDiplomacyOffers() {
    return getPendingDiplomacyOffers(this.world);
  }

  getExpiringPlayerAlliances() {
    return listExpiringPlayerAlliances(this.world);
  }

  getPlayerBetrayalMark(entityId) {
    return getPlayerBetrayalMark(this.world.diplomacy, entityId, this.world.elapsedSeconds);
  }

  getActiveBetrayalTruceIds() {
    return getActiveBetrayalTruceIds(this.world);
  }

  isMatchInProgress() {
    const p = this.world.player;
    return this.world.state === 'PLAYING' && Boolean(p && p.alive) && !this.world.matchOutcome;
  }

  isAtWarWithPlayer(entityId) {
    const p = this.world.player;
    if (!p || !p.alive || entityId === p.id) return false;
    const ent = this.world.getEntity(entityId);
    return Boolean(ent && ent.alive && isActivelyAtWar(p, ent));
  }

  getEntityAllyIds(entityId) {
    return getAllyIds(this.world.diplomacy, entityId);
  }

  areAlliedWithPlayer(entityId) {
    return Boolean(this.world.player && areAllied(this.world.diplomacy, this.world.player.id, entityId));
  }

  getTruceRemainingWithPlayer(entityId) {
    if (!this.world.player) return 0;
    return getTruceRemaining(this.world.diplomacy, this.world.player.id, entityId, this.world.elapsedSeconds);
  }

  getTraitorRemaining(entityId) {
    return getTraitorRemaining(this.world.diplomacy, entityId, this.world.elapsedSeconds);
  }

  // tile : case visée chez l'allié ; dans une poche encerclée, c'est elle qui reçoit les renforts
  inspectReinforceTarget(targetId, tile) {
    const target = this.world.getEntity(targetId);
    return inspectReinforceTarget(this.world, this.world.player, target, this.world.attackRatio, tile);
  }
}

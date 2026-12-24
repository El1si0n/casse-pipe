/**
 * Rôle : Inspecteur contextuel en haut à droite : unité survolée, en-tête du territoire et relations, ligne propre à la vue (tile-readout), terre inconnue sous le brouillard.
 * Exports : createInspector.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/game/intel.js, src/ui/tile-readout.js.
 */

import { getClimateColor, getTerrainMeta, isNavigableOcean } from '../config/terrain.js';
import { formatClock, formatTroops } from '../core/format.js';
import { troopsLabel } from '../game/intel.js';
import { describeFreeTile, describeOwnedTile } from './tile-readout.js';

export function createInspector({ dom, app, engine }) {
  // Une info par bloc, séparés par l'espacement seul (aucun signe), réécrits seulement s'ils changent
  let lastStatsKey = '';
  function setInspectorStats(parts) {
    const items = parts.filter(Boolean);
    const key = items.join('\n');
    dom.inspectorStats.classList.toggle('is-hidden', items.length === 0);
    if (key === lastStatsKey) return;
    lastStatsKey = key;
    dom.inspectorStats.replaceChildren(
      ...items.map((text) => {
        const span = document.createElement('span');
        span.className = 'inspector-stat';
        span.textContent = text;
        return span;
      })
    );
  }

  // Sous le nuage ou sur la vieille carte : rien de ce qui s'y trouve
  function renderUnknownTile(isChoosing) {
    dom.inspectorSwatch.style.background = isChoosing ? '#4a453c' : '#dfe8f2';
    dom.inspectorName.textContent = isChoosing ? 'Terre inconnue' : 'Inconnu';
    const canExplore = !isChoosing && engine.rules.expeditions !== 'none';
    setInspectorStats([canExplore ? `${app.pointer.isTouch ? 'Appui long' : 'Clic droit'} : envoyer une expédition` : '']);
    dom.terrainInspector.classList.add('is-visible');
  }

  function render(world) {
    if (!engine.map || engine.state === 'MENU') return;

    if (engine.state === 'PLAYING') {
      const playerId = engine.player ? engine.player.id : 0;
      const hoveredShip = engine.getShipAt(world.x, world.y, 3.2);
      if (hoveredShip) {
        const isFriendly =
          playerId !== 0 &&
          (hoveredShip.ownerId === playerId || engine.areAlliedWithPlayer(hoveredShip.ownerId));
        const targetEnt =
          isFriendly && hoveredShip.targetOwnerId !== 0
            ? engine.getEntity(hoveredShip.targetOwnerId)
            : null;
        const parts = ['Bateau'];
        if (isFriendly) {
          parts.push(formatTroops(hoveredShip.troops));
          if (hoveredShip.icebound) parts.push('pris dans les glaces');
          else if (hoveredShip.returning) parts.push('retour au port');
          else if (targetEnt) parts.push(`vers ${targetEnt.name}`);
        }
        dom.inspectorSwatch.style.background = hoveredShip.palette.hex;
        dom.inspectorName.textContent = hoveredShip.ownerName;
        setInspectorStats(parts);
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
      const hoveredAid = engine.getContingentAt(world.x, world.y, 3.2);
      if (hoveredAid) {
        const { scout } = hoveredAid;
        const modeLabel = scout
          ? 'Expédition'
          : hoveredAid.mode === 'sea'
            ? 'Transport naval'
            : hoveredAid.mode === 'embarking'
              ? 'Embarquement'
              : hoveredAid.mode === 'disembarking'
                ? 'Débarquement'
                : 'Contingent';
        const isFriendly =
          playerId !== 0 &&
          (hoveredAid.fromId === playerId ||
            hoveredAid.toId === playerId ||
            engine.areAlliedWithPlayer(hoveredAid.fromId));
        const parts = [modeLabel];
        if (isFriendly) parts.push(formatTroops(hoveredAid.troops));
        if (hoveredAid.underFire > 0) parts.push('Sous le feu');
        if (scout) {
          if (hoveredAid.returning) parts.push('Retour');
          else if (scout.surveyLeft > 0) parts.push('Relevé des environs');
        } else if (isFriendly) parts.push(hoveredAid.returning ? `retour vers ${hoveredAid.fromName}` : `vers ${hoveredAid.toName}`);
        dom.inspectorSwatch.style.background = hoveredAid.palette.hex;
        dom.inspectorName.textContent = hoveredAid.fromName;
        setInspectorStats(parts);
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
      // Émissaire : seul l'envoyeur est révélé, jamais la destination ; le joueur voit l'escorte des siens (et ses espions).
      const hoveredEnvoy = engine.getEmissaryAt(world.x, world.y, 3.6);
      if (hoveredEnvoy) {
        const isSpy = hoveredEnvoy.kind === 'spy';
        const envoyParts = [isSpy ? 'Espion' : 'Émissaire'];
        if (playerId !== 0 && hoveredEnvoy.fromId === playerId) {
          const men = formatTroops(hoveredEnvoy.troops);
          envoyParts.push(isSpy ? `${men} hommes` : `escorte ${men}`);
        }
        if (hoveredEnvoy.returning) envoyParts.push('Retour');
        dom.inspectorSwatch.style.background = hoveredEnvoy.palette.hex;
        dom.inspectorName.textContent = hoveredEnvoy.fromName;
        setInspectorStats(envoyParts);
        dom.terrainInspector.classList.add('is-visible');
        return;
      }
    }

    const idx = world.y * engine.map.width + world.x;
    const meta = getTerrainMeta(engine.map.terrain[idx]);
    // Sur la vieille carte, seules les terres sont inconnues ; sinon le relief se lit partout le temps de choisir sa capitale
    const isChoosing = engine.state === 'SPAWN' && !engine.player.alive;
    const isUnknown = isChoosing
      ? engine.seesOldMap && !isNavigableOcean(meta.id)
      : Boolean(engine.fog) && !engine.fog.isExplored(world.x, world.y);
    if (isUnknown) {
      renderUnknownTile(isChoosing);
      return;
    }
    // Hors de vue, l'inspecteur dit ce dont le joueur se souvient
    const isLive = !engine.fog || engine.fog.isLive(world.x, world.y);
    const ownerId = engine.shownGrid ? engine.shownGrid[idx] : 0;
    const ownerEnt = ownerId !== 0 ? engine.getEntity(ownerId) : null;

    if (ownerEnt && ownerEnt.alive) {
      dom.inspectorSwatch.style.background = ownerEnt.palette.hex;
      dom.inspectorName.textContent = ownerEnt.name;
      const parts = [isLive ? troopsLabel(engine.world, ownerEnt) : 'Hors de vue'];
      if (engine.state === 'PLAYING' && ownerEnt.type !== 'bot') {
        if (ownerEnt.isPlayer) {
          const tRem = engine.getTraitorRemaining(ownerEnt.id);
          if (tRem > 0) parts.push(`Traître ${Math.ceil(tRem)}s`);
        } else {
          const dip = engine.inspectDiplomacyTarget(ownerEnt.id);
          if (dip.eligible) {
            if (dip.allied) parts.push(Number.isFinite(dip.allianceRemaining) ? `Allié ${formatClock(dip.allianceRemaining)}` : 'Allié');
            else if (dip.truceRemaining > 0) parts.push(`Trêve ${Math.ceil(dip.truceRemaining)}s`);
            else parts.push(dip.attitudeLabel);
            if (dip.betrayalMarkKind === 'betrayal') parts.push('Vous a trahi');
            else if (dip.betrayalMarkKind === 'conflict') parts.push('Alliance rompue');
            else if (dip.targetIsTraitor) parts.push('Traître');
          }
        }
      }
      parts.push(...describeOwnedTile(engine, ownerEnt, idx, meta));
      setInspectorStats(parts);
    } else {
      const climateView = engine.viewMode === 'climate';
      const freeLand = engine.viewMode === 'political' && meta.passable;
      const line = describeFreeTile(engine, idx, meta);
      dom.inspectorSwatch.style.background = climateView ? `rgb(${getClimateColor(meta.id).join(',')})` : meta.swatch;
      dom.inspectorName.textContent = freeLand ? 'Terres libres' : meta.name;
      setInspectorStats(line);
    }

    dom.terrainInspector.classList.add('is-visible');
  }

  return { render };
}

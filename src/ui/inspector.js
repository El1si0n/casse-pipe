/**
 * Rôle : Inspecteur contextuel en haut à droite : unité survolée, terre inconnue sous le brouillard, ou case selon la vue (tile-readout) ; affichage en ligne ou en fiche.
 * Exports : createInspector.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/ui/tile-readout.js.
 */

import { isNavigableOcean } from '../config/terrain.js';
import { formatTroops } from '../core/format.js';
import { describeTile } from './tile-readout.js';

const AID_LABELS = { sea: 'Transport naval', embarking: 'Embarquement', disembarking: 'Débarquement' };

function textElement(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

export function createInspector({ dom, app, engine }) {
  let lastKey = '';

  // Une info par bloc, séparés par l'espacement seul (aucun signe), réécrits seulement s'ils changent
  function show(content) {
    dom.terrainInspector.classList.toggle('is-visible', Boolean(content));
    if (!content) return;
    const { swatch, name, rows = null } = content;
    const stats = content.stats.filter(Boolean);
    const key = JSON.stringify([swatch, name, stats, rows]);
    if (key === lastKey) return;
    lastKey = key;
    dom.terrainInspector.classList.toggle('is-sheet', rows !== null);
    dom.inspectorSwatch.hidden = !swatch;
    if (swatch) dom.inspectorSwatch.style.background = swatch;
    dom.inspectorName.textContent = name;
    dom.inspectorStats.replaceChildren(...stats.map((text) => textElement('span', 'inspector-stat', text)));
    dom.inspectorRows.hidden = !rows || rows.length === 0;
    dom.inspectorRows.replaceChildren(
      ...(rows || []).flatMap(([label, lines]) => {
        const value = textElement('dd', 'inspector-value', '');
        value.append(...lines.map((line) => textElement('span', 'inspector-value-line', line)));
        return [textElement('dt', 'inspector-label', label), value];
      })
    );
  }

  function describeShip(ship, playerId) {
    const stats = ['Bateau'];
    if (playerId !== 0 && (ship.ownerId === playerId || engine.areAlliedWithPlayer(ship.ownerId))) {
      const target = ship.targetOwnerId !== 0 ? engine.getEntity(ship.targetOwnerId) : null;
      stats.push(formatTroops(ship.troops));
      if (ship.icebound) stats.push('pris dans les glaces');
      else if (ship.returning) stats.push('retour au port');
      else if (target) stats.push(`vers ${engine.nameOf(target.id)}`);
    }
    return { swatch: ship.palette.hex, name: engine.nameOf(ship.ownerId), stats };
  }

  function describeContingent(aid, playerId) {
    const { scout } = aid;
    const isFriendly =
      playerId !== 0 && (aid.fromId === playerId || aid.toId === playerId || engine.areAlliedWithPlayer(aid.fromId));
    const stats = [scout ? 'Expédition' : AID_LABELS[aid.mode] || 'Contingent'];
    if (isFriendly) stats.push(formatTroops(aid.troops));
    if (aid.underFire > 0) stats.push('Sous le feu');
    if (scout) {
      if (aid.returning) stats.push('Retour');
      else if (scout.surveyLeft > 0) stats.push('Relevé des environs');
    } else if (isFriendly) stats.push(aid.returning ? `retour vers ${engine.nameOf(aid.fromId)}` : `vers ${engine.nameOf(aid.toId)}`);
    return { swatch: aid.palette.hex, name: engine.nameOf(aid.fromId), stats };
  }

  // Émissaire : seul l'envoyeur est révélé, jamais la destination ; le joueur voit l'escorte des siens (et ses espions)
  function describeEnvoy(envoy, playerId) {
    const isSpy = envoy.kind === 'spy';
    const stats = [isSpy ? 'Espion' : 'Émissaire'];
    if (playerId !== 0 && envoy.fromId === playerId) {
      const men = formatTroops(envoy.troops);
      stats.push(isSpy ? `${men} hommes` : `escorte ${men}`);
    }
    if (envoy.returning) stats.push('Retour');
    return { swatch: envoy.palette.hex, name: engine.nameOf(envoy.fromId), stats };
  }

  // Une unité passe avant la case, et se lit de la même façon dans toutes les vues
  function describeUnit(world) {
    if (engine.state !== 'PLAYING') return null;
    const playerId = engine.player ? engine.player.id : 0;
    const ship = engine.getShipAt(world.x, world.y, 3.2);
    if (ship) return describeShip(ship, playerId);
    const aid = engine.getContingentAt(world.x, world.y, 3.2);
    if (aid) return describeContingent(aid, playerId);
    const envoy = engine.getEmissaryAt(world.x, world.y, 3.6);
    return envoy ? describeEnvoy(envoy, playerId) : null;
  }

  // Sous le nuage ou sur la vieille carte : rien de ce qui s'y trouve
  function describeUnknown(isChoosing) {
    if (isChoosing) return { swatch: '#4a453c', name: 'Terre inconnue', stats: [] };
    const hint = engine.rules.expeditions !== 'none' ? `${app.pointer.isTouch ? 'Appui long' : 'Clic droit'} : envoyer une expédition` : '';
    return { swatch: '#dfe8f2', name: 'Inconnu', stats: [hint] };
  }

  function describeHovered(world) {
    const unit = describeUnit(world);
    if (unit) return unit;
    const { map } = engine;
    const idx = world.y * map.width + world.x;
    // Sur la vieille carte, seules les terres sont inconnues ; sinon le relief se lit partout le temps de choisir sa capitale
    const isChoosing = engine.state === 'SPAWN' && !engine.player.alive;
    const isUnknown = isChoosing
      ? engine.seesOldMap && !isNavigableOcean((map.ground || map.terrain)[idx])
      : Boolean(engine.fog) && !engine.fog.isExplored(world.x, world.y);
    if (isUnknown) return describeUnknown(isChoosing);
    // Hors de vue, l'inspecteur dit ce dont le joueur se souvient
    const isLive = !engine.fog || engine.fog.isLive(world.x, world.y);
    const ownerId = engine.shownGrid ? engine.shownGrid[idx] : 0;
    const owner = ownerId !== 0 ? engine.getEntity(ownerId) : null;
    return describeTile(engine, idx, owner && owner.alive ? owner : null, isLive);
  }

  function render(world) {
    if (!engine.map || engine.state === 'MENU') return;
    show(describeHovered(world));
  }

  return { render };
}

/**
 * Rôle : Dépêches d'attaque adressées au joueur (nouvel agresseur et direction approximative du front, navire ennemi sorti du brouillard).
 * Exports : updatePlayerAlerts.
 * Dépendances : src/core/det-math.js, french.js (lit GameState, player.incomingFrom et player.announcedAttacks).
 */

import * as DMath from '../core/det-math.js';
import { ofName, TheName } from '../core/french.js';

const DIRECTIONS = [
  'à l’est',
  'au sud-est',
  'au sud',
  'au sud-ouest',
  'à l’ouest',
  'au nord-ouest',
  'au nord',
  'au nord-est',
];

// Direction du front par rapport au centre du territoire, normalisée par son emprise
function describeFront(player, x, y) {
  const spanX = Math.max(1, player.maxX - player.minX);
  const spanY = Math.max(1, player.maxY - player.minY);
  const nx = (x - player.centerX) / spanX;
  const ny = (y - player.centerY) / spanY;
  if (DMath.hypot(nx, ny) < 0.12) return 'au cœur de votre territoire';
  const sector = ((Math.round(DMath.atan2(ny, nx) / (Math.PI / 4)) % 8) + 8) % 8;
  return DIRECTIONS[sector];
}

export function updatePlayerAlerts(state, toast) {
  const player = state.player;
  if (!toast || !player || !player.alive || !player.isHuman || state._simTick % 5 !== 0) return;

  if (state.vision) {
    for (const ship of state.ships) {
      if (!ship.unseen || ship.returning || !state.vision.isLive(ship.x, ship.y)) continue;
      ship.unseen = false;
      if (ship.targetOwnerId === player.id) toast(`Bateau ${ofName(state.getEntity(ship.ownerId))} en approche`, { icon: 'ship', tone: 'danger', important: true });
    }
  }

  const announced = player.announcedAttacks;
  for (const [attackerId, alert] of player.incomingFrom) {
    if (announced.get(attackerId) === alert.firstTick) continue;
    announced.set(attackerId, alert.firstTick);

    const attacker = state.getEntity(attackerId);
    if (!attacker || !attacker.alive) continue;

    const isCounter = player.waves.some((w) => w.targetOwnerId === attackerId);
    // Une tribu qui riposte à votre propre offensive n'apprend rien au joueur
    if (isCounter && attacker.type === 'bot') continue;

    const where = describeFront(player, alert.x, alert.y);
    const msg = isCounter
      ? `${TheName(attacker)} contre-attaque ${where}`
      : `${TheName(attacker)} vous attaque ${where}`;
    toast(msg, {
      icon: 'attack',
      tone: isCounter || attacker.type === 'bot' ? 'warning' : 'danger',
      important: !isCounter && attacker.type !== 'bot',
      group: `attack:${attackerId}`,
      focus: { entityId: attackerId, x: alert.x, y: alert.y },
    });
  }

  if (announced.size > player.incomingFrom.size) {
    for (const id of Array.from(announced.keys())) {
      if (!player.incomingFrom.has(id)) announced.delete(id);
    }
  }
}

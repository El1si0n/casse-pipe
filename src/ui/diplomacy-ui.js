/**
 * Rôle : Cartes de décision diplomatique (offres d'alliance, demandes de trêve, renouvellements proposés, alliances en fin de course), temps restant dans le bouton principal.
 * Exports : createDiplomacyUIController.
 * Dépendances : src/config/diplomacy.js, src/core/format.js, src/ui/entity-links.js (fourni par l'appelant).
 */

import { ALLIANCE_RENEW_WINDOW, PROPOSAL_LIFETIME } from '../config/diplomacy.js';
import { GAP } from '../core/format.js';

const MAX_VISIBLE = 2;

export function createDiplomacyUIController({ dom, app, engine, linker, onResolved }) {
  const cardsByKey = new Map();
  // Alliances que le joueur a choisi de laisser expirer : allyId -> temps de jeu de fin
  const dismissedUntil = new Map();
  let visibleCount = 0;

  function clear() {
    cardsByKey.clear();
    dismissedUntil.clear();
    visibleCount = 0;
    if (app) app.hoveredOfferEntityId = 0;
    dom.diplomacyOffers.textContent = '';
    dom.decisionMore.classList.add('is-hidden');
  }

  function resolved() {
    sync();
    if (onResolved) onResolved();
  }

  function dismissAlliance(allyId, remaining) {
    dismissedUntil.set(allyId, engine.elapsedSeconds + remaining + 1);
  }

  function createCard(decision) {
    const ent = engine.getEntity(decision.entityId);
    const card = document.createElement('div');
    card.className = `dip-offer-card glass-surface is-${decision.kind}`;

    const top = document.createElement('div');
    top.className = 'dip-offer-top';
    if (ent) top.appendChild(linker.createLink(ent, null, true));

    const desc = document.createElement('div');
    desc.className = 'dip-offer-desc';

    const actions = document.createElement('div');
    actions.className = 'dip-offer-actions';
    const primary = document.createElement('button');
    primary.type = 'button';
    primary.className = 'dip-offer-btn is-accept';
    // Texte en double : clair sur le fond vidé, sombre sur la partie ivoire qui se retire avec le temps
    const label = document.createElement('span');
    const fill = document.createElement('span');
    fill.className = 'dip-offer-fill';
    fill.setAttribute('aria-hidden', 'true');
    primary.append(label, fill);
    const secondary = document.createElement('button');
    secondary.type = 'button';
    secondary.className = 'dip-offer-btn is-decline';
    actions.append(primary, secondary);

    card.append(top, desc, actions);
    card.addEventListener('pointerenter', () => linker.setHovered(decision.entityId));
    card.addEventListener('pointerleave', () => linker.clearHovered(decision.entityId));

    const entry = { card, desc, label, fill, primary, secondary, decision };
    primary.addEventListener('click', () => onPrimary(entry));
    secondary.addEventListener('click', () => onSecondary(entry));
    return entry;
  }

  function onPrimary(entry) {
    const d = entry.decision;
    linker.clearHovered(d.entityId);
    if (d.kind === 'expiring') {
      if (d.cooldownRemaining > 0 || d.offered) return;
      engine.proposePlayerAlliance(d.entityId);
    } else {
      engine.respondToDiplomacyOffer(d.offerId, true);
    }
    resolved();
  }

  function onSecondary(entry) {
    const d = entry.decision;
    linker.clearHovered(d.entityId);
    if (d.kind === 'expiring') {
      dismissAlliance(d.entityId, d.remaining);
    } else {
      if (d.kind === 'renewal') dismissAlliance(d.entityId, d.allianceRemaining);
      engine.respondToDiplomacyOffer(d.offerId, false);
    }
    resolved();
  }

  function paint(entry) {
    const d = entry.decision;
    const secs = Math.max(1, Math.ceil(d.kind === 'expiring' ? d.remaining : d.allianceRemaining));
    let ratio;
    let label = 'Accepter';
    if (d.kind === 'alliance' || d.kind === 'truce') {
      entry.desc.textContent = d.kind === 'truce' ? 'Demande une trêve' : 'Propose une alliance';
      entry.secondary.textContent = 'Refuser';
      ratio = d.remaining / PROPOSAL_LIFETIME;
    } else if (d.kind === 'renewal') {
      entry.desc.textContent = `Propose de renouveler${GAP}fin dans ${secs} s`;
      entry.secondary.textContent = 'Laisser expirer';
      ratio = d.remaining / PROPOSAL_LIFETIME;
    } else {
      entry.desc.textContent = `Votre alliance prend fin dans ${secs} s`;
      const waiting = d.cooldownRemaining > 0;
      entry.primary.disabled = waiting || d.offered;
      if (d.offered) label = 'Proposé';
      else label = waiting ? `Refusé${GAP}${Math.ceil(d.cooldownRemaining)} s` : 'Renouveler';
      entry.secondary.textContent = 'Ignorer';
      ratio = d.remaining / ALLIANCE_RENEW_WINDOW;
    }
    entry.label.textContent = label;
    entry.fill.textContent = label;
    const spent = (1 - Math.max(0, Math.min(1, ratio))) * 100;
    entry.fill.style.clipPath = `inset(0 ${spent.toFixed(1)}% 0 0)`;
  }

  function collectDecisions() {
    const now = engine.elapsedSeconds;
    const list = [];
    const offers = engine.getPendingDiplomacyOffers();
    for (let i = 0; i < offers.length; i++) {
      const o = offers[i];
      list.push({
        key: `offer:${o.id}`,
        kind: o.kind === 'renewal' || o.kind === 'truce' ? o.kind : 'alliance',
        offerId: o.id,
        entityId: o.fromId,
        remaining: o.remaining,
        allianceRemaining: o.allianceRemaining,
      });
    }
    const expiring = engine.getExpiringPlayerAlliances();
    for (let i = 0; i < expiring.length; i++) {
      const a = expiring[i];
      if ((dismissedUntil.get(a.allyId) || 0) > now) continue;
      list.push({
        key: `expiring:${a.allyId}`,
        kind: 'expiring',
        entityId: a.allyId,
        remaining: a.remaining,
        cooldownRemaining: a.cooldownRemaining,
        offered: a.offered,
      });
    }
    return list;
  }

  function sync() {
    if (engine.state !== 'PLAYING' || !engine.player || !engine.player.alive || !engine.player.isHuman) {
      if (cardsByKey.size > 0) clear();
      return;
    }

    const decisions = collectDecisions();
    const visible = decisions.slice(0, MAX_VISIBLE);
    const activeKeys = new Set();

    for (let i = 0; i < visible.length; i++) {
      const d = visible[i];
      activeKeys.add(d.key);
      let entry = cardsByKey.get(d.key);
      if (!entry) {
        entry = createCard(d);
        cardsByKey.set(d.key, entry);
        dom.diplomacyOffers.appendChild(entry.card);
      }
      entry.decision = d;
      paint(entry);
    }

    for (const [key, entry] of Array.from(cardsByKey.entries())) {
      if (activeKeys.has(key)) continue;
      linker.clearHovered(entry.decision.entityId);
      entry.card.remove();
      cardsByKey.delete(key);
    }

    visibleCount = visible.length;
    const hidden = decisions.length - visible.length;
    dom.decisionMore.textContent = hidden > 0 ? `+${hidden} en attente` : '';
    dom.decisionMore.classList.toggle('is-hidden', hidden <= 0);
  }

  return { sync, clear, getVisibleCount: () => visibleCount };
}

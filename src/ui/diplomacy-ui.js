/**
 * Rôle : Contrôleur DOM des propositions diplomatiques entrantes (alliances et renouvellements).
 * Exports : createDiplomacyUIController.
 * Dépendances : aucune (DOM navigateur).
 */

export function createDiplomacyUIController({ dom, app, camera, engine, onResolved }) {
  const cardsById = new Map();

  function clear() {
    cardsById.clear();
    if (app) app.hoveredOfferEntityId = 0;
    dom.diplomacyOffers.innerHTML = '';
    dom.diplomacyOffers.classList.add('is-hidden');
  }

  function createOfferCard(offer) {
    const card = document.createElement('div');
    card.className = 'dip-offer-card glass-surface';
    card.dataset.offerId = String(offer.id);

    const desc =
      offer.kind === 'renewal'
        ? 'Souhaite renouveler votre alliance'
        : 'Propose une alliance';

    card.innerHTML = `
      <div class="dip-offer-top">
        <button type="button" class="dip-offer-sender" title="Centrer sur ${offer.fromName}">
          <span class="dip-offer-dot" style="background:${offer.fromHex}"></span>
          <span class="dip-offer-name">${offer.fromName}</span>
        </button>
        <span class="dip-offer-timer tabular">${Math.ceil(offer.remaining)}s</span>
      </div>
      <div class="dip-offer-desc">${desc}</div>
      <div class="dip-offer-actions">
        <button type="button" class="dip-offer-btn is-accept">Accepter</button>
        <button type="button" class="dip-offer-btn is-decline">Refuser</button>
      </div>
    `;

    const senderBtn = card.querySelector('.dip-offer-sender');
    const timerEl = card.querySelector('.dip-offer-timer');
    const acceptBtn = card.querySelector('.is-accept');
    const declineBtn = card.querySelector('.is-decline');

    card.addEventListener('pointerenter', () => {
      if (app) app.hoveredOfferEntityId = offer.fromId;
    });
    card.addEventListener('pointerleave', () => {
      if (app && app.hoveredOfferEntityId === offer.fromId) {
        app.hoveredOfferEntityId = 0;
      }
    });

    senderBtn.addEventListener('click', () => {
      const ent = engine.getEntity(offer.fromId);
      if (ent && ent.alive && camera) {
        camera.centerOn(ent.labelX || ent.centerX, ent.labelY || ent.centerY, Math.max(camera.zoom, 2.2));
      }
    });

    acceptBtn.addEventListener('click', () => {
      if (app && app.hoveredOfferEntityId === offer.fromId) app.hoveredOfferEntityId = 0;
      engine.respondToDiplomacyOffer(offer.id, true);
      sync();
      if (onResolved) onResolved();
    });
    declineBtn.addEventListener('click', () => {
      if (app && app.hoveredOfferEntityId === offer.fromId) app.hoveredOfferEntityId = 0;
      engine.respondToDiplomacyOffer(offer.id, false);
      sync();
      if (onResolved) onResolved();
    });

    return { card, timerEl, fromId: offer.fromId };
  }

  function sync() {
    if (engine.state !== 'PLAYING' || !engine.player || !engine.player.alive) {
      if (cardsById.size > 0 || !dom.diplomacyOffers.classList.contains('is-hidden')) {
        clear();
      }
      return;
    }

    const offers = engine.getPendingDiplomacyOffers();
    if (offers.length === 0) {
      if (cardsById.size > 0 || !dom.diplomacyOffers.classList.contains('is-hidden')) {
        clear();
      }
      return;
    }

    dom.diplomacyOffers.classList.remove('is-hidden');
    const activeIds = new Set();

    for (let i = 0; i < offers.length; i++) {
      const offer = offers[i];
      activeIds.add(offer.id);
      let entry = cardsById.get(offer.id);
      if (!entry) {
        entry = createOfferCard(offer);
        cardsById.set(offer.id, entry);
        dom.diplomacyOffers.appendChild(entry.card);
      } else {
        entry.timerEl.textContent = `${Math.max(1, Math.ceil(offer.remaining))}s`;
      }
    }

    for (const [id, entry] of Array.from(cardsById.entries())) {
      if (!activeIds.has(id)) {
        if (app && app.hoveredOfferEntityId === entry.fromId) {
          app.hoveredOfferEntityId = 0;
        }
        entry.card.remove();
        cardsById.delete(id);
      }
    }
  }

  return { sync, clear };
}

/**
 * Rôle : Rendu d'un texte de notification avec les noms de factions vivantes cliquables (localisation et surbrillance).
 * Exports : createEntityLinker.
 * Dépendances : aucune (DOM navigateur, lit engine.entities et pilote la caméra).
 */

const NAME_CHAR = /[\p{L}\p{N}’'-]/u;

function isNameChar(ch) {
  return ch !== undefined && NAME_CHAR.test(ch);
}

export function createEntityLinker({ app, camera, engine }) {
  function findMentions(text) {
    const found = [];
    const entities = engine.entities;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent.alive || ent.isPlayer || !ent.name) continue;
      let from = 0;
      while (from < text.length) {
        const at = text.indexOf(ent.name, from);
        if (at === -1) break;
        const end = at + ent.name.length;
        if (!isNameChar(text[at - 1]) && !isNameChar(text[end])) {
          found.push({ start: at, end, ent });
        }
        from = end;
      }
    }
    // Ordre d'apparition, le nom le plus long gagne en cas de chevauchement
    found.sort((a, b) => a.start - b.start || b.end - a.end);
    const mentions = [];
    let lastEnd = 0;
    for (let i = 0; i < found.length; i++) {
      if (found[i].start >= lastEnd) {
        mentions.push(found[i]);
        lastEnd = found[i].end;
      }
    }
    return mentions;
  }

  function locate(ent, focus) {
    if (!ent.alive) return;
    const useFocus = focus && focus.entityId === ent.id;
    const at = useFocus ? focus : engine.whereIs(ent);
    if (!at) return; // ses terres sont encore dans le brouillard
    camera.flyTo(at.x, at.y, Math.max(camera.zoom, 2.6), 0.6);
  }

  function setHovered(entityId) {
    app.hoveredOfferEntityId = entityId;
  }

  function clearHovered(entityId) {
    if (app.hoveredOfferEntityId === entityId) app.hoveredOfferEntityId = 0;
  }

  // withDot : pastille de couleur réservée aux cartes de décision, jamais dans le texte des dépêches
  function createLink(ent, focus, withDot = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'entity-link';
    btn.title = `Localiser ${ent.name}`;
    if (withDot) {
      const dot = document.createElement('span');
      dot.className = 'entity-link-dot';
      dot.style.background = ent.palette.hex;
      btn.appendChild(dot);
    }
    const label = document.createElement('span');
    label.textContent = ent.name;
    btn.appendChild(label);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      locate(ent, focus);
    });
    btn.addEventListener('pointerenter', () => setHovered(ent.id));
    btn.addEventListener('pointerleave', () => clearHovered(ent.id));
    return btn;
  }

  // Remplit `container` avec le texte, chaque nom de faction vivante devenant un lien
  function render(container, text, focus = null) {
    container.textContent = '';
    const mentions = findMentions(text);
    let cursor = 0;
    for (let i = 0; i < mentions.length; i++) {
      const m = mentions[i];
      if (m.start > cursor) container.append(text.slice(cursor, m.start));
      container.append(createLink(m.ent, focus));
      cursor = m.end;
    }
    if (cursor < text.length) container.append(text.slice(cursor));
  }

  return { render, createLink, locate, setHovered, clearHovered };
}

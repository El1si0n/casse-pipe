/**
 * Rôle : Rendu d'un texte de notification avec les noms de factions vivantes cliquables (localisation et surbrillance).
 * Exports : createEntityLinker.
 * Dépendances : aucune (DOM navigateur, lit engine.entities et pilote la caméra).
 */

// Un nom ne se lit pas au milieu d'un autre mot ; l'apostrophe qui le précède est celle d'un article (« l’Empire »)
const BEFORE = /[\p{L}\p{N}-]/u;
const AFTER = /[\p{L}\p{N}’'-]/u;

function touches(pattern, ch) {
  return ch !== undefined && pattern.test(ch);
}

export function createEntityLinker({ app, camera, engine }) {
  function collect(found, text, name, ent) {
    for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + name.length)) {
      const end = at + name.length;
      if (!touches(BEFORE, text[at - 1]) && !touches(AFTER, text[end])) found.push({ start: at, end, ent });
    }
  }

  function findMentions(text) {
    const found = [];
    const entities = engine.entities;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent.alive || ent.isPlayer || !ent.name) continue;
      collect(found, text, ent.name, ent);
      // D'un joueur, certains messages ne disent que le nom : c'est lui qui part ou revient, pas son pays
      if (ent.isHuman && ent.baseName && ent.baseName !== ent.name) collect(found, text, ent.baseName, ent);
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

  // withDot : pastille de couleur réservée aux cartes de décision, jamais dans le texte des dépêches ; text : nom tel qu'il est écrit
  function createLink(ent, focus, withDot = false, text = engine.nameOf(ent.id)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'entity-link';
    btn.title = `Localiser ${text}`;
    if (withDot) {
      const dot = document.createElement('span');
      dot.className = 'entity-link-dot';
      dot.style.background = ent.palette.hex;
      btn.appendChild(dot);
    }
    const label = document.createElement('span');
    label.textContent = text;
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
      container.append(createLink(m.ent, focus, false, text.slice(m.start, m.end)));
      cursor = m.end;
    }
    if (cursor < text.length) container.append(text.slice(cursor));
  }

  return { render, createLink, locate, setHovered, clearHovered };
}

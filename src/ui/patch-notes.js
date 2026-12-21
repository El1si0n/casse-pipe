/**
 * Rôle : Panneau des notes de version ancré sous le numéro de version de l'écran titre (ouverture au clic, fermeture au clic extérieur ou Échap).
 * Exports : initPatchNotes.
 * Dépendances : src/config/constants.js (GAME_VERSION), src/config/patch-notes.js.
 */

import { GAME_VERSION } from '../config/constants.js';
import { PATCH_NOTES } from '../config/patch-notes.js';

function buildPanel() {
  const panel = document.createElement('div');
  panel.id = 'patch-notes';
  panel.className = 'patch-notes glass-surface';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Notes de version');

  const head = document.createElement('div');
  head.className = 'patch-notes-head';
  const title = document.createElement('span');
  title.className = 'patch-notes-title';
  title.textContent = `Version ${GAME_VERSION}`;
  const sub = document.createElement('span');
  sub.className = 'patch-notes-sub';
  sub.textContent = `Depuis la v${PATCH_NOTES.previous}`;
  head.append(title, sub);
  panel.appendChild(head);

  const body = document.createElement('div');
  body.className = 'patch-notes-body';
  for (const section of PATCH_NOTES.sections) {
    const h = document.createElement('h3');
    h.className = 'patch-notes-section';
    h.textContent = section.title;
    const list = document.createElement('ul');
    list.className = 'patch-notes-list';
    for (const item of section.items) {
      const li = document.createElement('li');
      li.textContent = item;
      list.appendChild(li);
    }
    body.append(h, list);
  }
  panel.appendChild(body);
  return panel;
}

export function initPatchNotes(versionBtn) {
  if (!versionBtn) return { close() {} };
  const panel = buildPanel();
  versionBtn.insertAdjacentElement('afterend', panel);
  versionBtn.setAttribute('aria-expanded', 'false');
  versionBtn.setAttribute('aria-controls', panel.id);

  function setOpen(open) {
    panel.classList.toggle('is-open', open);
    versionBtn.classList.toggle('is-active', open);
    versionBtn.setAttribute('aria-expanded', String(open));
  }

  function close() {
    setOpen(false);
  }

  versionBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!panel.classList.contains('is-open'));
    if (e.detail > 0) versionBtn.blur();
  });

  document.addEventListener('pointerdown', (e) => {
    if (!panel.classList.contains('is-open')) return;
    if (panel.contains(e.target) || versionBtn.contains(e.target)) return;
    close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.classList.contains('is-open')) close();
  });

  return { close };
}

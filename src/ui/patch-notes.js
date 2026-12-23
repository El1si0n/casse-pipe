/**
 * Rôle : Panneau des notes de version ancré sous le numéro de version de l'écran titre : une version à la fois, flèches pour remonter l'historique, fermeture au clic extérieur ou Échap ; indicateur de nouveautés non vues (point : mineure, pastille : majeure).
 * Exports : initPatchNotes.
 * Dépendances : src/config/patch-notes.js, src/state/app-store.js (dernière version vue).
 */

import { PATCH_NOTES } from '../config/patch-notes.js';
import { loadSeenVersion, saveSeenVersion } from '../state/app-store.js';

const OLDER_PATH = 'M15 5l-7 7 7 7';
const NEWER_PATH = 'M9 5l7 7-7 7';

function node(tag, className, text) {
  const n = document.createElement(tag);
  n.className = className;
  if (text) n.textContent = text;
  return n;
}

function arrowButton(label, path) {
  const btn = node('button', 'patch-notes-arrow');
  btn.type = 'button';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}" /></svg>`;
  return btn;
}

// Nombre de versions publiées depuis la dernière visite du panneau
function countUnseen() {
  const seen = loadSeenVersion();
  if (seen === null) {
    // Première visite : rien n'est « nouveau » pour ce joueur
    saveSeenVersion(PATCH_NOTES[0].version);
    return 0;
  }
  const index = PATCH_NOTES.findIndex((entry) => entry.version === seen);
  return index < 0 ? 1 : index;
}

/** Point discret pour une mise à jour mineure, pastille « Nouveautés » dès qu'une version majeure a été manquée. */
function showBadge(versionBtn, unseen) {
  const isMajor = PATCH_NOTES.slice(0, unseen).some((entry) => entry.isMajor);
  const badge = isMajor ? node('span', 'title-news-major', 'Nouveautés') : node('span', 'title-news-minor');
  const { title } = versionBtn;
  const label = versionBtn.getAttribute('aria-label');
  const news = isMajor ? 'Mise à jour majeure' : 'Mise à jour mineure';
  versionBtn.title = `${news}, voir les nouveautés`;
  versionBtn.setAttribute('aria-label', `${label} (${news.toLowerCase()} non lue)`);
  versionBtn.classList.add('has-news');
  versionBtn.appendChild(badge);
  return () => {
    badge.remove();
    versionBtn.classList.remove('has-news');
    versionBtn.title = title;
    versionBtn.setAttribute('aria-label', label);
  };
}

function buildPanel(unseen) {
  const panel = node('div', 'patch-notes glass-surface');
  panel.id = 'patch-notes';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Notes de version');

  const title = node('span', 'patch-notes-title tabular');
  const date = node('span', 'patch-notes-sub');
  const heading = node('div', 'patch-notes-heading');
  heading.setAttribute('aria-live', 'polite');
  heading.append(title, date);

  const olderBtn = arrowButton('Version précédente', OLDER_PATH);
  const newerBtn = arrowButton('Version suivante', NEWER_PATH);
  const nav = node('div', 'patch-notes-nav');
  nav.append(olderBtn, newerBtn);

  const head = node('div', 'patch-notes-head');
  head.append(heading, nav);
  const body = node('div', 'patch-notes-body');
  panel.append(head, body);

  let index = 0;
  let unread = unseen;

  // 0 : version la plus récente ; l'indice augmente en remontant le temps
  function show(i) {
    index = Math.max(0, Math.min(PATCH_NOTES.length - 1, i));
    const entry = PATCH_NOTES[index];
    title.textContent = `Version ${entry.version}`;
    date.textContent = entry.date;
    body.replaceChildren();
    for (const section of entry.sections) {
      const list = node('ul', 'patch-notes-list');
      for (const item of section.items) list.appendChild(node('li', '', item));
      body.append(node('h3', 'patch-notes-section', section.title), list);
    }
    body.scrollTop = 0;
    olderBtn.disabled = index === PATCH_NOTES.length - 1;
    newerBtn.disabled = index === 0;
    // Plusieurs versions manquées : la flèche porte un point tant qu'il en reste à lire
    if (index + 1 >= unread) unread = 0;
    olderBtn.classList.toggle('has-unread', unread > 0);
  }

  olderBtn.addEventListener('click', () => show(index + 1));
  newerBtn.addEventListener('click', () => show(index - 1));
  return { panel, show };
}

export function initPatchNotes(versionBtn) {
  if (!versionBtn) return { close() {} };
  const unseen = countUnseen();
  const { panel, show } = buildPanel(unseen);
  let clearBadge = unseen > 0 ? showBadge(versionBtn, unseen) : null;
  versionBtn.insertAdjacentElement('afterend', panel);
  versionBtn.setAttribute('aria-expanded', 'false');
  versionBtn.setAttribute('aria-controls', panel.id);

  function setOpen(open) {
    if (open) {
      show(0);
      saveSeenVersion(PATCH_NOTES[0].version);
      if (clearBadge) clearBadge();
      clearBadge = null;
    }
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

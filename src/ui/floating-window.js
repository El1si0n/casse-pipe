/**
 * Rôle : Comportement générique de fenêtre flottante (ouverture au centre ou au-dessus d'un élément, déplacement par l'en-tête, redimensionnement par le coin, agrandissement animé, fermeture).
 * Exports : createFloatingWindow.
 * Dépendances : src/ui/screen-mode.js (petit écran : feuille fixe en bas, sans déplacement ; DOM ; position en transform et agrandissement FLIP, animés par la carte graphique même si le jeu charge le fil principal).
 */

import { isCompactScreen, safeInsets } from './screen-mode.js';

const MIN_W = 420;
const MIN_H = 300;
const EDGE = 12;
const PAGE_MARGIN = 36; // marge latérale de l'écran titre
const MAX_MARGIN = 16;
const SHEET_MARGIN = 8; // téléphone : presque tout l'écran
const SHEET_MAX_W = 420; // téléphone couché : une fenêtre courte garde une largeur lisible
const MORPH_MS = 420;
const MORPH_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

// Cadre dans la page sans les transformations en cours (écran titre qui glisse à son retour)
function layoutRect(el) {
  let left = 0;
  let top = 0;
  for (let n = el; n; n = n.offsetParent) {
    left += n.offsetLeft;
    top += n.offsetTop;
  }
  return { left, top, right: left + el.offsetWidth };
}

/**
 * Chaque ouverture ramène la fenêtre à sa place et à sa taille de départ.
 * anchor : { el, align: 'start' | 'end', gap } l'ouvre au-dessus de el, qu'elle suit tant que le joueur ne l'a pas déplacée.
 * size.h absent : la hauteur suit le contenu. size.fitsWidth : size.w est un minimum, la largeur suit le texte le plus long
 * (appeler refit() quand le contenu change). resizeHandle et maximizeBtn sont facultatifs.
 */
export function createFloatingWindow({
  el, dragHandle, resizeHandle = null, maximizeBtn = null, closeBtn, onClose = null, anchor = null, size = { w: 860, h: 560 },
}) {
  const fitsContent = size.h === undefined;
  let rect = null;
  let isPlaced = false; // déplacée ou redimensionnée par le joueur
  let maximized = false;
  let wasSheet = false;
  let morph = null;

  function maxRect() {
    return { x: MAX_MARGIN, y: MAX_MARGIN, w: window.innerWidth - MAX_MARGIN * 2, h: window.innerHeight - MAX_MARGIN * 2 };
  }

  function applyRect() {
    const r = maximized ? maxRect() : rect;
    el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
    el.style.width = `${r.w}px`;
    if (!fitsContent) el.style.height = `${r.h}px`;
  }

  function clampRect() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    rect.w = Math.max(Math.min(MIN_W, size.w, vw - EDGE * 2), Math.min(rect.w, vw - EDGE * 2));
    if (fitsContent) rect.h = el.offsetHeight;
    else rect.h = Math.max(Math.min(MIN_H, vh - EDGE * 2), Math.min(rect.h, vh - EDGE * 2));
    rect.x = Math.max(EDGE, Math.min(rect.x, vw - rect.w - EDGE));
    rect.y = Math.max(EDGE, Math.min(rect.y, vh - rect.h - EDGE));
  }

  // Téléphone : feuille posée en bas, haute comme son contenu ou comme l'écran
  function sheetRect() {
    const safe = safeInsets();
    const x = SHEET_MARGIN + safe.left;
    const top = SHEET_MARGIN + safe.top;
    const bottom = window.innerHeight - SHEET_MARGIN - safe.bottom;
    const full = window.innerWidth - x - SHEET_MARGIN - safe.right;
    const w = fitsContent ? Math.min(full, SHEET_MAX_W) : full;
    el.style.width = `${w}px`;
    const h = fitsContent ? Math.min(el.offsetHeight, bottom - top) : bottom - top;
    return { x, y: bottom - h, w, h };
  }

  function startWidth() {
    const room = window.innerWidth - PAGE_MARGIN * 2;
    if (!size.fitsWidth) return Math.min(size.w, room);
    el.style.width = 'max-content';
    // offsetWidth arrondit : un pixel de plus évite de couper le texte
    const w = Math.min(Math.max(size.w, el.offsetWidth + 1), room);
    el.style.width = `${w}px`;
    return w;
  }

  // Position d'ouverture : au-dessus de l'ancre, sinon centrée au milieu de l'écran
  function defaultRect() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = startWidth();
    if (anchor) {
      const base = layoutRect(anchor.el);
      const bottom = base.top - anchor.gap;
      el.style.width = `${w}px`;
      const h = fitsContent ? el.offsetHeight : Math.min(size.h, bottom - EDGE);
      return { x: anchor.align === 'end' ? Math.max(PAGE_MARGIN, base.right - w) : base.left, y: bottom - h, w, h };
    }
    const h = Math.min(size.h, vh - 140);
    return { x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2), w, h };
  }

  // Bascule plein écran en FLIP : la taille finale est posée d'emblée, puis une mise à l'échelle part de l'ancien cadre
  function setMaximized(next, animate = true) {
    const before = el.getBoundingClientRect();
    if (morph) morph.cancel();
    morph = null;
    maximized = next;
    el.classList.toggle('is-maximized', maximized);
    if (rect) applyRect();
    if (animate && rect && el.animate && !el.classList.contains('is-hidden') && !(reduceMotion && reduceMotion.matches)) {
      const r = maximized ? maxRect() : rect;
      const from = `translate3d(${before.left}px, ${before.top}px, 0) scale(${before.width / r.w}, ${before.height / r.h})`;
      const to = `translate3d(${r.x}px, ${r.y}px, 0) scale(1, 1)`;
      morph = el.animate([{ transform: from }, { transform: to }], { duration: MORPH_MS, easing: MORPH_EASE });
    }
    if (maximizeBtn) {
      maximizeBtn.setAttribute('aria-pressed', maximized ? 'true' : 'false');
      maximizeBtn.title = maximized ? 'Réduire' : 'Agrandir';
    }
  }

  function place() {
    const isSheet = isCompactScreen();
    if (isSheet !== wasSheet) rect = null; // téléphone tourné ou fenêtre élargie
    wasSheet = isSheet;
    if (isSheet) {
      isPlaced = false;
      if (maximized) setMaximized(false, false);
      rect = sheetRect();
      applyRect();
      return;
    }
    if (!rect || (anchor && !isPlaced)) rect = defaultRect();
    else if (size.fitsWidth) rect.w = startWidth();
    clampRect();
    applyRect();
  }

  function open() {
    if (!el.classList.contains('is-hidden')) return;
    rect = null;
    isPlaced = false;
    place();
    el.classList.remove('is-hidden');
  }

  function close() {
    if (maximized) setMaximized(false, false);
    el.classList.add('is-hidden');
    if (onClose) onClose();
  }

  function track(e, onMove) {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const start = { ...rect };
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    el.classList.add('is-interacting');
    const move = (ev) => {
      isPlaced = true;
      onMove(start, ev.clientX - startX, ev.clientY - startY);
      clampRect();
      applyRect();
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      el.classList.remove('is-interacting');
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }

  dragHandle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || maximized || wasSheet || e.target.closest('button')) return;
    track(e, (start, dx, dy) => {
      rect.x = start.x + dx;
      rect.y = start.y + dy;
    });
  });

  dragHandle.addEventListener('dblclick', (e) => {
    if (maximizeBtn && !wasSheet && !e.target.closest('button')) setMaximized(!maximized);
  });

  if (resizeHandle) {
    resizeHandle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || maximized) return;
      track(e, (start, dx, dy) => {
        rect.w = start.w + dx;
        rect.h = start.h + dy;
      });
    });
  }

  if (maximizeBtn) maximizeBtn.addEventListener('click', () => setMaximized(!maximized));
  if (closeBtn) closeBtn.addEventListener('click', close);

  function refit() {
    if (!rect || el.classList.contains('is-hidden')) return;
    if (maximized && !isCompactScreen()) applyRect();
    else place();
  }

  window.addEventListener('resize', refit);
  // Contenu qui grandit (joueurs du salon) ou ancre qui change de hauteur : la fenêtre reste posée au-dessus
  if (anchor) {
    const observer = new ResizeObserver(refit);
    observer.observe(anchor.el);
    if (fitsContent) observer.observe(el);
  }

  return {
    open,
    close,
    refit,
    isOpen: () => !el.classList.contains('is-hidden'),
    toggle() {
      if (this.isOpen()) close();
      else open();
    },
  };
}

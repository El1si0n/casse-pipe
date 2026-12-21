/**
 * Rôle : Comportement générique de fenêtre flottante (déplacement par l'en-tête, redimensionnement par le coin, agrandissement animé, fermeture).
 * Exports : createFloatingWindow.
 * Dépendances : aucune (DOM ; position en transform et agrandissement FLIP, animés par la carte graphique même si le jeu charge le fil principal).
 */

const MIN_W = 420;
const MIN_H = 300;
const EDGE = 12;
const MAX_MARGIN = 16;
const MORPH_MS = 420;
const MORPH_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

export function createFloatingWindow({ el, dragHandle, resizeHandle, maximizeBtn, closeBtn, onClose = null, size = { w: 860, h: 560 } }) {
  let rect = null;
  let maximized = false;
  let morph = null;

  function maxRect() {
    return { x: MAX_MARGIN, y: MAX_MARGIN, w: window.innerWidth - MAX_MARGIN * 2, h: window.innerHeight - MAX_MARGIN * 2 };
  }

  function applyRect() {
    const r = maximized ? maxRect() : rect;
    el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
    el.style.width = `${r.w}px`;
    el.style.height = `${r.h}px`;
  }

  function clampRect() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    rect.w = Math.max(Math.min(MIN_W, vw - EDGE * 2), Math.min(rect.w, vw - EDGE * 2));
    rect.h = Math.max(Math.min(MIN_H, vh - EDGE * 2), Math.min(rect.h, vh - EDGE * 2));
    rect.x = Math.max(EDGE, Math.min(rect.x, vw - rect.w - EDGE));
    rect.y = Math.max(EDGE, Math.min(rect.y, vh - rect.h - EDGE));
  }

  // Position d'ouverture : centrée au milieu de l'écran
  function defaultRect() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(size.w, vw - 72);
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

  function open() {
    if (!rect) rect = defaultRect();
    clampRect();
    applyRect();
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
    if (e.button !== 0 || maximized || e.target.closest('button')) return;
    track(e, (start, dx, dy) => {
      rect.x = start.x + dx;
      rect.y = start.y + dy;
    });
  });

  dragHandle.addEventListener('dblclick', (e) => {
    if (!e.target.closest('button')) setMaximized(!maximized);
  });

  resizeHandle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || maximized) return;
    track(e, (start, dx, dy) => {
      rect.w = start.w + dx;
      rect.h = start.h + dy;
    });
  });

  if (maximizeBtn) maximizeBtn.addEventListener('click', () => setMaximized(!maximized));
  if (closeBtn) closeBtn.addEventListener('click', close);

  window.addEventListener('resize', () => {
    if (!rect || el.classList.contains('is-hidden')) return;
    if (!maximized) clampRect();
    applyRect();
  });

  return {
    open,
    close,
    isOpen: () => !el.classList.contains('is-hidden'),
    toggle() {
      if (this.isOpen()) close();
      else open();
    },
  };
}

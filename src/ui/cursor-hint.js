/**
 * Rôle : Retour d'action bref affiché près du curseur (ordre impossible, expansion arrêtée), jamais journalisé.
 * Exports : createCursorHint.
 * Dépendances : src/ui/screen-mode.js (DOM navigateur).
 */

import { isTouch } from './screen-mode.js';

const HINT_MS = 1300;
const OFFSET_X = 12;
const OFFSET_Y = 14;
const MARGIN = 8;
const TOUCH_GAP = 40; // au doigt, le message passe au-dessus de la main

export function createCursorHint(el) {
  let isFinger = false;
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight / 2;
  let timer = null;

  const trackPointer = (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    isFinger = isTouch(e);
  };
  // pointerdown aussi : un clic sans mouvement préalable (tactile, stylet) doit placer le retour au bon endroit
  window.addEventListener('pointermove', trackPointer, { passive: true });
  window.addEventListener('pointerdown', trackPointer, { passive: true, capture: true });

  function hide() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    el.classList.remove('is-visible');
  }

  function show(msg, tone = 'neutral') {
    if (!el || !msg) return;
    // Déjà affiché : le texte change sur place, sans clignoter ni sauter, et le délai repart.
    if (el.classList.contains('is-visible')) {
      el.textContent = msg;
      el.className = `cursor-hint is-${tone} is-visible`;
      if (timer) clearTimeout(timer);
      timer = setTimeout(hide, HINT_MS);
      return;
    }
    el.textContent = msg;
    el.className = `cursor-hint is-${tone} is-entering`;

    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(MARGIN, Math.min(isFinger ? pointerX - w / 2 : pointerX + OFFSET_X, window.innerWidth - w - MARGIN));
    const below = pointerY + OFFSET_Y;
    const above = pointerY - (isFinger ? TOUCH_GAP : OFFSET_Y) - h;
    const goesAbove = isFinger ? above >= MARGIN : below + h + MARGIN > window.innerHeight;
    const top = goesAbove ? above : below;
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;

    void el.offsetWidth;
    el.classList.remove('is-entering');
    el.classList.add('is-visible');
    if (timer) clearTimeout(timer);
    timer = setTimeout(hide, HINT_MS);
  }

  return { show, hide };
}

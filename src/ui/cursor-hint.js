/**
 * Rôle : Retour d'action bref affiché près du curseur (ordre impossible, expansion arrêtée), jamais journalisé.
 * Exports : createCursorHint.
 * Dépendances : aucune (DOM navigateur).
 */

const HINT_MS = 1300;
const OFFSET_X = 12;
const OFFSET_Y = 14;
const MARGIN = 8;

export function createCursorHint(el) {
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight / 2;
  let timer = null;

  const trackPointer = (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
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
    const left = Math.max(MARGIN, Math.min(pointerX + OFFSET_X, window.innerWidth - w - MARGIN));
    const below = pointerY + OFFSET_Y;
    const top = below + h + MARGIN > window.innerHeight ? pointerY - OFFSET_Y - h : below;
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;

    void el.offsetWidth;
    el.classList.remove('is-entering');
    el.classList.add('is-visible');
    if (timer) clearTimeout(timer);
    timer = setTimeout(hide, HINT_MS);
  }

  return { show, hide };
}

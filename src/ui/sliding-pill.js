/**
 * Rôle : Curseur glissant sous l'onglet actif d'un groupe, glissement mécanique (translation et largeur d'un seul tenant, sans rebond ni étirement).
 * Exports : attachSlidingPill.
 * Dépendances : aucune (DOM, Web Animations sur transform seul : fluide même quand le jeu occupe le fil principal).
 */

const DURATION = 300;
// Courbe de décélération nette (type feuilles iOS) : départ franc, arrêt précis, aucun dépassement
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

function frame(box, width) {
  return `translateX(${box.left.toFixed(2)}px) scaleX(${(box.width / width).toFixed(4)})`;
}

export function attachSlidingPill(group, { itemSelector, pillClass }) {
  const pill = document.createElement('span');
  pill.className = pillClass;
  pill.setAttribute('aria-hidden', 'true');
  pill.style.right = 'auto';
  pill.style.transformOrigin = '0 0';
  group.prepend(pill);
  group.classList.add('has-pill');
  let current = null;
  let anim = null;

  function measure() {
    const active = group.querySelector(`${itemSelector}.is-active`);
    if (!active || group.offsetWidth === 0) return null;
    return { left: active.offsetLeft, width: active.offsetWidth };
  }

  // Position affichée en cours d'animation, pour repartir de là si l'on clique pendant un glissement
  function readCurrent() {
    const m = new DOMMatrixReadOnly(getComputedStyle(pill).transform);
    return { left: m.e, width: m.a * current.width };
  }

  function sync(instant = false) {
    const next = measure();
    if (!next) return;
    const running = anim && anim.playState === 'running';
    const from = current ? (running ? readCurrent() : current) : null;
    if (anim) anim.cancel();
    anim = null;
    current = next;
    pill.style.width = `${next.width}px`;
    pill.style.transform = frame(next, next.width);
    pill.style.opacity = '1';
    if (instant || !from || (reduceMotion && reduceMotion.matches) || !pill.animate) return;
    if (Math.abs(from.left - next.left) < 0.5 && Math.abs(from.width - next.width) < 0.5) return;

    anim = pill.animate(
      [{ transform: frame(from, next.width) }, { transform: frame(next, next.width) }],
      { duration: DURATION, easing: EASING }
    );
  }

  new ResizeObserver(() => sync(true)).observe(group);
  sync(true);
  return { sync };
}

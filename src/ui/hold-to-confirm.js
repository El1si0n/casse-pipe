/**
 * Rôle : Confirmation par appui long des actions qui abandonnent une partie (remplissage accéléré, retrait si relâché).
 * Exports : createHoldToConfirm.
 * Dépendances : aucune (DOM navigateur, styles/hold-confirm.css).
 */

const HOLD_DURATION_MS = 950;
const TAP_MAX_MS = 260;
const CONFIRM_RESET_MS = 280;

// Calque ivoire superposé au contenu, découvert de gauche à droite selon --hold (0 à 1).
function ensureOverlay(host) {
  if (host.querySelector(':scope > .hold-overlay')) return;
  const overlay = document.createElement('span');
  overlay.className = 'hold-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = host.innerHTML;
  host.classList.add('has-hold');
  host.appendChild(overlay);
}

function setProgress(host, p) {
  host.style.setProperty('--hold', p.toFixed(4));
}

export function createHoldToConfirm({ isRisky, onTap = null }) {
  let active = null;
  const retracting = new Map();

  function stopRetract(host) {
    const raf = retracting.get(host);
    if (raf) cancelAnimationFrame(raf);
    retracting.delete(host);
    host.classList.remove('is-retracting');
  }

  function retract(host, from) {
    stopRetract(host);
    host.classList.add('is-retracting');
    const t0 = performance.now();
    const duration = 120 + 180 * from;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      setProgress(host, from * (1 - k) * (1 - k));
      if (k < 1) {
        retracting.set(host, requestAnimationFrame(step));
      } else {
        retracting.delete(host);
        host.classList.remove('is-retracting');
      }
    };
    retracting.set(host, requestAnimationFrame(step));
  }

  function start(host, onConfirm) {
    if (!isRisky()) {
      onConfirm();
      return;
    }
    if (active) return;
    ensureOverlay(host);
    stopRetract(host);
    host.classList.add('is-holding');
    active = { host, onConfirm, t0: performance.now(), progress: 0, raf: 0 };

    const tick = (now) => {
      if (!active || active.host !== host) return;
      const u = Math.min(1, (now - active.t0) / HOLD_DURATION_MS);
      // Remplissage de plus en plus rapide (accélération quadratique).
      active.progress = u * u;
      setProgress(host, active.progress);
      if (u < 1) {
        active.raf = requestAnimationFrame(tick);
        return;
      }
      const done = active.onConfirm;
      active = null;
      setTimeout(() => {
        host.classList.remove('is-holding');
        setProgress(host, 0);
      }, CONFIRM_RESET_MS);
      done();
    };
    active.raf = requestAnimationFrame(tick);
  }

  // Sans argument, annule l'appui en cours quel que soit son hôte.
  function cancel(host = null) {
    if (!active || (host && active.host !== host)) return;
    const { host: h, progress, t0, raf } = active;
    cancelAnimationFrame(raf);
    active = null;
    h.classList.remove('is-holding');
    if (onTap && performance.now() - t0 < TAP_MAX_MS) onTap(h);
    retract(h, progress);
  }

  function bindButton(button, onConfirm) {
    ensureOverlay(button);
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !isRisky()) return;
      e.preventDefault();
      try {
        button.setPointerCapture(e.pointerId);
      } catch {}
      start(button, onConfirm);
    });
    button.addEventListener('pointerup', () => cancel(button));
    button.addEventListener('pointercancel', () => cancel(button));
    button.addEventListener('lostpointercapture', () => cancel(button));
    // Hors partie en cours, un simple clic suffit (aucune progression à perdre).
    button.addEventListener('click', () => {
      if (!isRisky()) onConfirm();
    });
    button.addEventListener('pointerenter', () => {
      button.title = isRisky() ? 'Maintenir pour abandonner la partie' : '';
    });
  }

  return { start, cancel, bindButton };
}

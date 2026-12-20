/**
 * Rôle : Notifications éphémères (toasts) à durée uniforme (4 s), animations fluides et relais vers le log.
 * Exports : createToast, TOAST_DURATION_MS.
 * Dépendances : aucune (DOM navigateur).
 */

export const TOAST_DURATION_MS = 4000;
const TOAST_EXIT_MS = 260;

const SVG_BASE =
  'width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

const TOAST_ICON_PATHS = {
  conquest: '<path d="M5.5 20.5V4" /><path d="M5.5 4.5h11.5l-2.6 4.2 2.6 4.3H5.5" />',
  alliance: '<circle cx="9" cy="12" r="5" /><circle cx="15" cy="12" r="5" />',
  betrayal:
    '<path d="M10.2 6.9a5.2 5.2 0 0 0-5.8 7.5" /><path d="M13.8 17.1a5.2 5.2 0 0 0 5.8-7.5" /><line x1="4.5" y1="19.5" x2="19.5" y2="4.5" />',
  truce: '<circle cx="12" cy="12" r="8.5" /><polyline points="12 7.5 12 12 15 13.8" />',
  shield: '<path d="M12 3.5l7 3v5.5c0 4.6-3 7.8-7 9-4-1.2-7-4.4-7-9V6.5l7-3z" />',
  troops:
    '<circle cx="9.5" cy="7.5" r="3.2" /><path d="M3.5 19.5c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5" /><circle cx="16.8" cy="8.5" r="2.3" /><path d="M16.5 14.3c2.3.3 4 1.9 4 4.7" />',
  ship:
    '<circle cx="12" cy="5.5" r="2" /><line x1="12" y1="7.5" x2="12" y2="19.5" /><line x1="8.5" y1="10.5" x2="15.5" y2="10.5" /><path d="M5.5 13.5a6.5 6.5 0 0 0 13 0" />',
  stop: '<circle cx="12" cy="12" r="8.5" /><rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" stroke="none" />',
  warning:
    '<path d="M10.3 4.3L2.8 17.3A1.8 1.8 0 0 0 4.4 20h15.2a1.8 1.8 0 0 0 1.6-2.7L13.7 4.3a1.9 1.9 0 0 0-3.4 0z" /><line x1="12" y1="9.5" x2="12" y2="13.5" /><circle cx="12" cy="16.5" r="0.8" fill="currentColor" stroke="none" />',
  success: '<polyline points="5 12.5 10 17.5 19 7.5" />',
  danger: '<line x1="6.5" y1="6.5" x2="17.5" y2="17.5" /><line x1="17.5" y1="6.5" x2="6.5" y2="17.5" />',
  info:
    '<circle cx="12" cy="12" r="8.5" /><line x1="12" y1="16" x2="12" y2="11.5" /><circle cx="12" cy="8.2" r="0.8" fill="currentColor" stroke="none" />',
};

const VALID_TONES = new Set(['success', 'danger', 'warning', 'neutral']);

function resolveIconKey(opts) {
  if (opts && opts.icon && TOAST_ICON_PATHS[opts.icon]) return opts.icon;
  if (opts && opts.tone && TOAST_ICON_PATHS[opts.tone]) return opts.tone;
  return 'info';
}

function resolveTone(opts) {
  if (opts && opts.tone && VALID_TONES.has(opts.tone)) return opts.tone;
  return 'neutral';
}

export function createToast(toastEl, { onLog = null } = {}) {
  let toastTimer = null;
  let exitTimer = null;

  function clearTimers() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (exitTimer) {
      clearTimeout(exitTimer);
      exitTimer = null;
    }
  }

  function hide() {
    clearTimers();
    if (toastEl) {
      toastEl.classList.remove('is-visible', 'is-entering', 'is-swapping', 'is-leaving');
    }
  }

  function showToast(msg, opts = null) {
    if (!msg) return;
    if (onLog && !(opts && opts.skipLog)) {
      onLog(msg, opts);
    }
    if (opts && opts.logOnly) return;
    if (!toastEl) return;

    const wasOpen =
      toastEl.classList.contains('is-visible') && !toastEl.classList.contains('is-leaving');
    clearTimers();

    const iconKey = resolveIconKey(opts);
    const tone = resolveTone(opts);
    const paths = TOAST_ICON_PATHS[iconKey] || TOAST_ICON_PATHS.info;
    const iconSvg = `<svg class="toast-icon is-${tone}" ${SVG_BASE}>${paths}</svg>`;

    toastEl.innerHTML = '';
    toastEl.insertAdjacentHTML('beforeend', iconSvg);
    const textSpan = document.createElement('span');
    textSpan.className = 'toast-label';
    textSpan.textContent = msg;
    toastEl.appendChild(textSpan);

    toastEl.classList.remove('is-entering', 'is-swapping', 'is-leaving');
    toastEl.classList.add('is-visible');
    void toastEl.offsetWidth;
    toastEl.classList.add(wasOpen ? 'is-swapping' : 'is-entering');

    toastTimer = setTimeout(() => {
      toastTimer = null;
      toastEl.classList.remove('is-entering', 'is-swapping');
      toastEl.classList.add('is-leaving');
      exitTimer = setTimeout(() => {
        exitTimer = null;
        toastEl.classList.remove('is-visible', 'is-leaving');
      }, TOAST_EXIT_MS);
    }, TOAST_DURATION_MS);
  }

  showToast.hide = hide;
  return showToast;
}

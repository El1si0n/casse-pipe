/**
 * Rôle : Pile de dépêches à droite (3 cartes max partagées avec les décisions, durée selon gravité, icône en couleur si le message est important, regroupement, figée en pause et au survol).
 * Exports : createDispatchStack.
 * Dépendances : src/ui/entity-links.js (fourni par l'appelant).
 */

const SVG_BASE =
  'width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

const ICON_PATHS = {
  attack:
    '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" /><line x1="13" y1="19" x2="19" y2="13" /><line x1="16" y1="16" x2="20" y2="20" /><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" /><line x1="5" y1="14" x2="9" y2="18" /><line x1="7" y1="17" x2="4" y2="20" />',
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
  warning:
    '<path d="M10.3 4.3L2.8 17.3A1.8 1.8 0 0 0 4.4 20h15.2a1.8 1.8 0 0 0 1.6-2.7L13.7 4.3a1.9 1.9 0 0 0-3.4 0z" /><line x1="12" y1="9.5" x2="12" y2="13.5" /><circle cx="12" cy="16.5" r="0.8" fill="currentColor" stroke="none" />',
  spy: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" />',
  success: '<polyline points="5 12.5 10 17.5 19 7.5" />',
  danger: '<line x1="6.5" y1="6.5" x2="17.5" y2="17.5" /><line x1="17.5" y1="6.5" x2="6.5" y2="17.5" />',
  info:
    '<circle cx="12" cy="12" r="8.5" /><line x1="12" y1="16" x2="12" y2="11.5" /><circle cx="12" cy="8.2" r="0.8" fill="currentColor" stroke="none" />',
};

const VALID_TONES = new Set(['success', 'danger', 'warning', 'neutral']);
const DURATION_MS = { danger: 6000, warning: 4500, success: 3500, neutral: 3500 };
const EXIT_MS = 220;

export function createDispatchStack(containerEl, linker) {
  const items = [];
  let capacity = 3;

  function resolveTone(opts) {
    return opts && VALID_TONES.has(opts.tone) ? opts.tone : 'neutral';
  }

  function resolveIcon(opts, tone) {
    if (opts && opts.icon && ICON_PATHS[opts.icon]) return ICON_PATHS[opts.icon];
    return ICON_PATHS[tone] || ICON_PATHS.info;
  }

  function fill(item, msg, opts) {
    const tone = resolveTone(opts);
    item.el.className = `dispatch-card glass-surface is-${tone}${opts && opts.important ? ' is-important' : ''}`;
    item.iconEl.innerHTML = `<svg class="dispatch-icon" ${SVG_BASE}>${resolveIcon(opts, tone)}</svg>`;
    linker.render(item.textEl, msg, opts ? opts.focus : null);
    item.remainingMs = DURATION_MS[tone];
  }

  function dismiss(item) {
    const idx = items.indexOf(item);
    if (idx === -1) return;
    items.splice(idx, 1);
    item.el.classList.add('is-leaving');
    setTimeout(() => item.el.remove(), EXIT_MS);
  }

  function enforceCapacity() {
    while (items.length > capacity) dismiss(items[0]);
  }

  function push(msg, opts = null) {
    const group = opts && opts.group;
    const existing = group ? items.find((it) => it.group === group) : null;
    if (existing) {
      fill(existing, msg, opts);
      existing.el.classList.remove('is-refreshed');
      void existing.el.offsetWidth;
      existing.el.classList.add('is-refreshed');
      return;
    }

    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    const iconEl = document.createElement('span');
    iconEl.className = 'dispatch-icon-wrap';
    const textEl = document.createElement('span');
    textEl.className = 'dispatch-text';
    el.append(iconEl, textEl);

    const item = { el, iconEl, textEl, group, hovered: false, remainingMs: 0 };
    el.addEventListener('pointerenter', () => {
      item.hovered = true;
    });
    el.addEventListener('pointerleave', () => {
      item.hovered = false;
    });
    fill(item, msg, opts);
    items.push(item);
    containerEl.appendChild(el);
    enforceCapacity();
  }

  // Avance les durées de vie (temps réel), sauf en pause ou au survol
  function update(dtMs, paused) {
    if (paused) return;
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.hovered) continue;
      item.remainingMs -= dtMs;
      if (item.remainingMs <= 0) dismiss(item);
    }
  }

  function setCapacity(next) {
    capacity = Math.max(1, next);
    enforceCapacity();
  }

  function clear() {
    items.length = 0;
    containerEl.textContent = '';
  }

  return { push, update, setCapacity, clear };
}

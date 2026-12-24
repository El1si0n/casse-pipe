/**
 * Rôle : Journal de partie discret en bas à gauche (texte horodaté préfixé par ">", hiérarchie joueur/monde, agrandi en pause, signalé calme sans nouvelle récente).
 * Exports : createMatchLog (append, clear, setVisible, setExpanded).
 * Dépendances : aucune (DOM navigateur).
 */

const MAX_LOG_ENTRIES = 120;
const DEDUP_WINDOW_MS = 1200;
// Durée de la transition max-height de styles/match-log.css, plus une marge
const RESIZE_PIN_MS = 620;
// Sans nouvelle ligne pendant ce délai : .is-quiet, qui efface le journal sur téléphone (styles/overlays-compact.css)
const QUIET_MS = 9000;

export function createMatchLog(containerEl) {
  let lastMessage = '';
  let lastTimestamp = 0;
  let pinFrame = 0;
  let quietTimer = null;

  function isNearBottom() {
    return containerEl.scrollHeight - containerEl.scrollTop - containerEl.clientHeight <= 24;
  }

  function syncEmptyState() {
    const empty = containerEl.childElementCount === 0;
    containerEl.classList.toggle('is-empty', empty);
  }

  function wake() {
    clearTimeout(quietTimer);
    containerEl.classList.remove('is-quiet');
    quietTimer = setTimeout(() => containerEl.classList.add('is-quiet'), QUIET_MS);
  }

  function append(message, { time = '', scope = 'player' } = {}) {
    if (!message || !containerEl) return;
    const text = String(message).trim();
    if (!text) return;

    const now = performance.now();
    if (text === lastMessage && now - lastTimestamp < DEDUP_WINDOW_MS) {
      return;
    }
    lastMessage = text;
    lastTimestamp = now;

    const stickToBottom = isNearBottom();

    const line = document.createElement('div');
    line.className = scope === 'world' ? 'match-log-line is-world' : 'match-log-line';

    const prefix = document.createElement('span');
    prefix.className = 'match-log-prefix';
    prefix.textContent = '> ';
    line.appendChild(prefix);

    if (time) {
      const timeEl = document.createElement('span');
      timeEl.className = 'match-log-time tabular';
      timeEl.textContent = `${time} `;
      line.appendChild(timeEl);
    }

    const textEl = document.createElement('span');
    textEl.className = 'match-log-text';
    textEl.textContent = text;
    line.appendChild(textEl);

    containerEl.appendChild(line);

    while (containerEl.childElementCount > MAX_LOG_ENTRIES) {
      containerEl.removeChild(containerEl.firstElementChild);
    }

    syncEmptyState();
    wake();
    if (stickToBottom) {
      containerEl.scrollTop = containerEl.scrollHeight;
    }
  }

  function clear() {
    if (!containerEl) return;
    lastMessage = '';
    lastTimestamp = 0;
    containerEl.innerHTML = '';
    containerEl.scrollTop = 0;
    syncEmptyState();
  }

  function setVisible(visible) {
    if (!containerEl) return;
    containerEl.classList.toggle('is-hidden', !visible);
  }

  // Garde la dernière ligne visible pendant tout le redimensionnement (agrandi comme replié)
  function pinToBottomDuringResize() {
    cancelAnimationFrame(pinFrame);
    const end = performance.now() + RESIZE_PIN_MS;
    const step = (now) => {
      containerEl.scrollTop = containerEl.scrollHeight;
      if (now < end) pinFrame = requestAnimationFrame(step);
    };
    pinFrame = requestAnimationFrame(step);
  }

  // Agrandi pendant la pause pour relire la partie, recalé sur la dernière info à la reprise
  function setExpanded(expanded) {
    if (!containerEl || containerEl.classList.contains('is-expanded') === expanded) return;
    containerEl.classList.toggle('is-expanded', expanded);
    wake();
    pinToBottomDuringResize();
  }

  if (containerEl) {
    containerEl.addEventListener(
      'wheel',
      (e) => {
        e.stopPropagation();
      },
      { passive: true }
    );
    // Téléphone tourné : les lignes se replient autrement, la dernière reste visible
    window.addEventListener('resize', pinToBottomDuringResize);
    syncEmptyState();
  }

  return { append, clear, setVisible, setExpanded };
}

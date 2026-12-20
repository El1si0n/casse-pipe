/**
 * Rôle : Journal de partie discret en bas à gauche (texte seul horodaté préfixé par ">", dégradé haut et hiérarchie joueur/monde).
 * Exports : createMatchLog.
 * Dépendances : aucune (DOM navigateur).
 */

const MAX_LOG_ENTRIES = 120;
const DEDUP_WINDOW_MS = 1200;

export function createMatchLog(containerEl) {
  let lastMessage = '';
  let lastTimestamp = 0;

  function isNearBottom() {
    return containerEl.scrollHeight - containerEl.scrollTop - containerEl.clientHeight <= 24;
  }

  function syncEmptyState() {
    const empty = containerEl.childElementCount === 0;
    containerEl.classList.toggle('is-empty', empty);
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

  if (containerEl) {
    containerEl.addEventListener(
      'wheel',
      (e) => {
        e.stopPropagation();
      },
      { passive: true }
    );
    syncEmptyState();
  }

  return { append, clear, setVisible };
}

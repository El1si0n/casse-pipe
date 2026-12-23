/**
 * Rôle : Secours au démarrage : si d'anciens fichiers gardés par le navigateur se mêlent aux nouveaux, les redemande tous au serveur puis relance la page, une seule fois.
 * Exports : window.rescueStaleFiles (script classique, chargé avant main.js pour survivre à l'échec d'un module).
 * Dépendances : aucune.
 */

(() => {
  // Fichiers lus seulement par les Workers : absents de la liste des ressources de la page
  const WORKER_FILES = [
    'src/map/worker.js', 'src/map/band-pool.js', 'src/map/band-worker.js', 'src/map/atlas-worker.js',
  ];
  // Racine du jeu : en ligne, src/ est dans un dossier propre à chaque version (voir Dockerfile)
  const ROOT = new URL('../', document.currentScript.src);
  const GUARD_KEY = 'casse-pipe-secours';
  // Une relance qui n'a rien réparé n'est pas retentée avant ce délai
  const RETRY_MS = 60000;
  let isRunning = false;

  function wasJustTried() {
    try {
      if (Date.now() - Number(sessionStorage.getItem(GUARD_KEY) || 0) < RETRY_MS) return true;
      sessionStorage.setItem(GUARD_KEY, String(Date.now()));
      return false;
    } catch {
      // Sans mémoire de session, impossible d'éviter une boucle : on renonce
      return true;
    }
  }

  /** Renvoie true si la page va être relancée. */
  window.rescueStaleFiles = () => {
    if (isRunning) return true;
    if (wasJustTried()) return false;
    isRunning = true;
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    const urls = new Set([...loaded, ...WORKER_FILES.map((path) => new URL(path, ROOT).href)]);
    const own = [...urls].filter((url) => url.startsWith(location.origin) && /\.(js|css)$/.test(new URL(url).pathname));
    Promise.allSettled(own.map((url) => fetch(url, { cache: 'reload' }))).then(() => location.reload());
    return true;
  };

  // Un module périmé échoue à la liaison (export manquant), avant la première ligne de main.js
  window.addEventListener('error', (event) => {
    if (event.error instanceof SyntaxError || /SyntaxError/.test(event.message || '')) window.rescueStaleFiles();
  });
})();

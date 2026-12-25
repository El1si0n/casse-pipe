/**
 * Rôle : Aiguillage des messages du jeu : retour d'action au curseur, dépêche à droite, relais vers le journal et crochet optionnel (son).
 * Exports : createToast.
 * Dépendances : aucune (reçoit la pile de dépêches, le retour curseur, le relais journal et l'aiguillage sonore).
 */

// Options reconnues : tone, important (icône en couleur : menace, perte de troupes, grand tournant), icon, feedback, logOnly, skipLog, scope, group, focus
export function createToast({ dispatches, cursorHint, onLog = null, onNotice = null }) {
  function notify(msg, opts = null) {
    if (!msg) return;
    const o = opts || {};
    if (o.feedback) {
      cursorHint.show(msg, o.tone || 'neutral');
      return;
    }
    if (onNotice) onNotice(msg, o);
    if (onLog && !o.skipLog) onLog(msg, o);
    if (o.logOnly) return;
    dispatches.push(msg, o);
  }

  notify.hide = () => {
    dispatches.clear();
    cursorHint.hide();
  };
  return notify;
}

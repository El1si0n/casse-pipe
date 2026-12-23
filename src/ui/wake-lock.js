/**
 * Rôle : Écran gardé allumé pendant une partie sur téléphone et tablette : en veille, un joueur serait coupé et son pays confié à l'IA.
 * Exports : createWakeLock.
 * Dépendances : src/ui/screen-mode.js (Screen Wake Lock du navigateur, absent hors HTTPS et localhost : sans effet).
 */

import { isTouchDevice } from './screen-mode.js';

// Refus du navigateur (batterie faible, économie d'énergie) : nouvel essai après ce délai
const RETRY_MS = 15000;

export function createWakeLock() {
  let lock = null;
  let isWanted = false;
  let isAsking = false;
  let retryAt = 0;

  function release() {
    const held = lock;
    lock = null;
    held?.release().catch(() => {});
  }

  async function ask() {
    isAsking = true;
    try {
      const granted = await navigator.wakeLock.request('screen');
      // Le navigateur le retire de lui-même quand la page passe en arrière-plan
      granted.addEventListener('release', () => {
        if (lock === granted) lock = null;
      });
      lock = granted;
      if (!isWanted) release(); // partie quittée pendant la demande
    } catch {
      retryAt = performance.now() + RETRY_MS;
    }
    isAsking = false;
  }

  /** À appeler régulièrement : redemande de lui-même le maintien perdu en arrière-plan. */
  function keepAwake(wanted) {
    isWanted = wanted && isTouchDevice();
    if (!isWanted) {
      if (lock) release();
      return;
    }
    if (lock || isAsking || !navigator.wakeLock || document.hidden || performance.now() < retryAt) return;
    ask();
  }

  return { keepAwake };
}

/**
 * Rôle : Ouverture d'une connexion au relais : WebSocket en ligne, ou relais de test partagé entre les onglets quand le jeu tourne sur localhost.
 * Exports : openRelaySocket.
 * Dépendances : src/config/network.js ; en local, relais/local.js (SharedWorker).
 */

import { RELAY_URL } from '../config/network.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Même contrat que WebSocket (send, close, onmessage, onclose) au-dessus du relais de test. */
class LocalSocket {
  constructor(path) {
    this.onopen = this.onmessage = this.onclose = null;
    const worker = new SharedWorker(new URL('../../relais/local.js', import.meta.url), { type: 'module' });
    this.port = worker.port;
    this.isClosed = false;
    worker.onerror = () => this.finish();
    this.port.onmessage = ({ data }) => {
      if (this.isClosed) return;
      if (data.opened) this.onopen?.();
      else if (data.closed) this.finish();
      else this.onmessage?.({ data: data.text });
    };
    this.port.postMessage({ path });
    // Un onglet fermé ne prévient pas de lui-même un SharedWorker
    window.addEventListener('pagehide', () => this.close(), { once: true });
  }

  send(text) {
    if (!this.isClosed) this.port.postMessage({ text });
  }

  close() {
    if (this.isClosed) return;
    this.port.postMessage({ closed: true });
    this.finish();
  }

  finish() {
    if (this.isClosed) return;
    this.isClosed = true;
    this.onclose?.();
  }
}

/** path : '/nouveau' ou '/rejoindre/CODE'. En local, ?relais=en-ligne dans l'adresse de la page force le vrai relais. */
export function openRelaySocket(path) {
  const wantsOnline = new URLSearchParams(location.search).get('relais') === 'en-ligne';
  const isLocal = LOCAL_HOSTS.includes(location.hostname) && !wantsOnline;
  return isLocal ? new LocalSocket(path) : new WebSocket(RELAY_URL + path);
}

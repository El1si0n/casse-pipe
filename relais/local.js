/**
 * Rôle : Relais de test en local (SharedWorker) : même logique de salon qu'en ligne, partagée entre les onglets d'un même navigateur, sans compte ni installation.
 * Exports : aucun (chargé par src/net/relay-socket.js sur localhost seulement, absent du site en ligne).
 * Dépendances : src/salon.js.
 */

import { drawCode, readCode, Salon } from './src/salon.js';

const salons = new Map();
const ports = new Map();

function openSalon() {
  const code = drawCode();
  const salon = new Salon({
    post: (id, text) => ports.get(id)?.postMessage({ text }),
    kick: (id, reason) => {
      ports.get(id)?.postMessage({ closed: reason });
      ports.delete(id);
    },
    save: (state) => { if (!state) salons.delete(code); },
    now: () => Date.now(),
    after: (ms, fn) => {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    },
  });
  salon.open(code);
  salons.set(code, salon);
  return salon;
}

self.onconnect = ({ ports: [port] }) => {
  const id = crypto.randomUUID();
  let salon = null;
  ports.set(id, port);
  port.onmessage = ({ data }) => {
    if (data.path) {
      const [, action, code = ''] = data.path.split('/');
      salon = action === 'nouveau' ? openSalon() : salons.get(readCode(code));
      port.postMessage({ opened: true });
      const refusal = salon ? salon.refusal() : 'unknown';
      if (refusal) port.postMessage({ text: JSON.stringify({ t: 'refuse', reason: refusal }) });
    } else if (data.closed) {
      ports.delete(id);
      salon?.leave(id);
    } else if (data.text === 'ping') {
      port.postMessage({ text: 'pong' });
    } else {
      salon?.receive(id, data.text);
    }
  };
};

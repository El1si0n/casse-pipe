/**
 * Rôle : Relais en ligne sur Cloudflare : aiguille chaque connexion vers le Durable Object de son salon et branche la logique de salon.js dessus.
 * Exports : le Worker (export par défaut) et la classe SalonObject déclarée dans wrangler.jsonc.
 * Dépendances : cloudflare:workers, salon.js.
 */

import { DurableObject } from 'cloudflare:workers';
import { drawCode, readCode, Salon } from './salon.js';

const CREATE_TRIES = 5;
const CLOSE_CODE = 4000;

// Seules les pages du jeu (et ses essais en local) peuvent ouvrir une connexion depuis un navigateur
function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  if (env.ORIGINES.split(',').some((o) => o.trim() === origin)) return true;
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function forward(request, env, code, action) {
  return env.SALONS.getByName(code).fetch(new Request(`https://salon/${action}/${code}`, request));
}

export default {
  async fetch(request, env) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Relais de Casse-Pipe en service.\n');
    if (!isAllowedOrigin(request.headers.get('Origin'), env)) return new Response('Origine refusée.\n', { status: 403 });

    const [, action, rawCode = ''] = new URL(request.url).pathname.split('/');
    if (action === 'rejoindre') {
      const code = readCode(rawCode);
      // Un code mal formé ne crée aucun salon : un nom fixe et jamais ouvert répond « introuvable »
      return forward(request, env, code || 'aucun', 'rejoindre');
    }
    if (action !== 'nouveau') return new Response('Adresse inconnue.\n', { status: 404 });
    for (let i = 0; i < CREATE_TRIES; i++) {
      const response = await forward(request, env, drawCode(), 'creer');
      if (response.status !== 409) return response;
    }
    return new Response('Aucun code libre.\n', { status: 503 });
  },
};

export class SalonObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.salon = new Salon({
      post: (id, text) => this.withSocket(id, (ws) => ws.send(text)),
      kick: (id, reason) => this.withSocket(id, (ws) => ws.close(CLOSE_CODE, reason)),
      save: (state) => (state ? ctx.storage.put('salon', state) : ctx.storage.deleteAll()),
      now: () => Date.now(),
      after: (ms, fn) => {
        const timer = setTimeout(fn, ms);
        return () => clearTimeout(timer);
      },
    });
    // Battement de cœur des joueurs, répondu sans réveiller un salon en veille
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get('salon');
      this.salon.restore(saved, ctx.getWebSockets().map((ws) => ctx.getTags(ws)[0]));
    });
  }

  // L'étiquette de chaque connexion est l'identifiant du joueur : elle survit à la mise en veille
  withSocket(id, fn) {
    try {
      const [ws] = this.ctx.getWebSockets(id);
      if (ws) fn(ws);
    } catch {} // connexion déjà fermée : son départ arrive par webSocketClose
  }

  async fetch(request) {
    const [, action, code] = new URL(request.url).pathname.split('/');
    if (action === 'creer') {
      if (this.salon.isOpen) return new Response(null, { status: 409 });
      this.salon.open(code);
    }
    const { 0: client, 1: server } = new WebSocketPair();
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [id]);
    // Un refus passe par la connexion : le navigateur ne montre pas à la page le code d'une ouverture refusée
    const refusal = this.salon.refusal();
    if (refusal) this.salon.expel(id, refusal);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    this.salon.receive(this.ctx.getTags(ws)[0], message);
  }

  webSocketClose(ws) {
    this.salon.leave(this.ctx.getTags(ws)[0]);
  }

  webSocketError(ws) {
    this.salon.leave(this.ctx.getTags(ws)[0]);
  }
}

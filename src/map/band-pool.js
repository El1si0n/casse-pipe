/**
 * Rôle : Groupe de Web Workers qui calculent en parallèle les bandes d'une carte ; chaque demande rend une promesse, tenue à jour par numéro de ticket.
 * Exports : BandPool.
 * Dépendances : src/map/band-worker.js (aucun import : le groupe démarre pendant que le générateur se charge).
 */

export class BandPool {
  constructor(count) {
    this.count = count;
    this.waits = new Map();
    this.nextTicket = 1;
    this.plans = [];
    this.isBroken = false;
    this.workers = Array.from({ length: count }, () => {
      const worker = new Worker(new URL('./band-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const wait = this.waits.get(data.ticket);
        this.waits.delete(data.ticket);
        if (wait) wait.resolve(data.result);
      };
      worker.onerror = () => this.fail();
      worker.onmessageerror = () => this.fail();
      return worker;
    });
  }

  /** Nouvelle carte : les réponses encore attendues pour la précédente sont oubliées. plans : lignes de chaque bande (planBands). */
  start(setup, plans) {
    this.waits.clear();
    this.plans = plans;
    this.workers.forEach((worker, k) => worker.postMessage({ setup, plan: plans[k] }));
  }

  /** Étape calculée par toutes les bandes ; argsFor(plan) donne les données de chacune. Promesse des résultats, bande par bande. */
  run(stage, argsFor = () => ({})) {
    return this._watch(Promise.all(this.workers.map((_, k) => this._send(k, stage, argsFor(this.plans[k])))));
  }

  /** Étape confiée à une seule bande (lane, ramenée au nombre de Workers). */
  solo(stage, args = {}, lane = 0) {
    return this._watch(this._send(lane % this.workers.length, stage, args));
  }

  /** Un Worker en échec rend tout le groupe inutilisable : la carte est alors calculée sans lui. */
  fail() {
    this.isBroken = true;
    for (const wait of this.waits.values()) wait.reject(new Error('Bande de carte indisponible'));
    this.waits.clear();
    for (const worker of this.workers) worker.terminate();
  }

  _send(k, stage, args) {
    if (this.isBroken) return Promise.reject(new Error('Bande de carte indisponible'));
    const ticket = this.nextTicket++;
    return new Promise((resolve, reject) => {
      this.waits.set(ticket, { resolve, reject });
      this.workers[k].postMessage({ ticket, stage, args });
    });
  }

  // Une promesse peut échouer pendant qu'une autre est attendue : l'échec sera lu à son tour, sans alerte dans la console
  _watch(promise) {
    promise.catch(() => {});
    return promise;
  }
}

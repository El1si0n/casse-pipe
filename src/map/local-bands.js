/**
 * Rôle : Exécution des étapes d'une carte dans le fil courant, en une seule bande (repli sans Worker).
 * Exports : LocalBands.
 * Dépendances : band-stages.js.
 */

import { createBand } from './band-stages.js';

/** Exécution immédiate dans le fil courant : mêmes étapes que BandPool, mais les résultats sont rendus aussitôt. */
export class LocalBands {
  constructor() {
    this.count = 1;
  }

  start(setup, plans) {
    this.plans = plans;
    this.band = createBand(setup, plans[0]);
  }

  run(stage, argsFor = () => ({})) {
    return [this.band.run(stage, argsFor(this.plans[0]))];
  }

  solo(stage, args = {}) {
    return this.band.run(stage, args);
  }
}

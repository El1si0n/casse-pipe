/**
 * Rôle : Pont client vers le Web Worker de génération (annulation des jobs obsolètes, calque Politique reçu après la carte) avec repli synchrone, même si le Worker tombe en cours de demande.
 * Exports : MapService.
 * Dépendances : src/config/map-presets.js, src/state/match-rules.js (réglages du monde), src/map/generator.js.
 */

import { MAP_PRESETS } from '../config/map-presets.js';
import { pickMapRules } from '../state/match-rules.js';
import { generateMap } from './generator.js';

export class MapService {
  /** onWorkerLost : appelé si le Worker échoue pendant une demande ; renvoie true si la page va être relancée. */
  constructor({ onWorkerLost = () => false } = {}) {
    this.worker = null;
    this.onWorkerLost = onWorkerLost;
    this.pendingParams = null;
    this.pendingJobId = 0;
    this.pendingCallback = null;
    // Dernière carte livrée : le calque Politique la rejoint dès qu'il arrive en second message
    this.deliveredJobId = 0;
    this.deliveredMap = null;

    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event) => {
        const { jobId, mapData, politicalPixels } = event.data;
        if (politicalPixels) {
          if (jobId === this.deliveredJobId && this.deliveredMap && !this.deliveredMap.politicalPixels) {
            this.deliveredMap.politicalPixels = politicalPixels;
          }
          return;
        }
        if (jobId !== this.pendingJobId) return;
        this.deliveredJobId = jobId;
        this.deliveredMap = mapData;
        if (this.pendingCallback) {
          const cb = this.pendingCallback;
          this.pendingCallback = null;
          cb(mapData);
        }
      };
      this.worker.onerror = () => this._loseWorker();
    } catch {
      this.worker = null;
    }
  }

  // Sans cette reprise, la carte attendue n'arriverait jamais et la brume resterait à l'écran
  _loseWorker() {
    this.worker = null;
    const callback = this.pendingCallback;
    if (!callback || this.onWorkerLost()) return;
    this.pendingCallback = null;
    callback(generateMap(this.pendingParams));
  }

  requestMap(config, onReady, syncImmediate = false, isPolitical = false) {
    const preset = MAP_PRESETS[config.size] || MAP_PRESETS.standard;
    const params = {
      width: preset.width,
      height: preset.height,
      seed: config.seed,
      archetype: config.archetype,
      ...pickMapRules(config.rules),
    };

    if (syncImmediate || !this.worker) {
      this.pendingJobId++;
      this.pendingCallback = null;
      onReady(generateMap(params));
      return;
    }

    const jobId = ++this.pendingJobId;
    this.pendingCallback = onReady;
    this.pendingParams = params;
    this.worker.postMessage({ jobId, params, isPolitical });
  }
}

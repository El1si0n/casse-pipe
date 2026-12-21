/**
 * Rôle : Pont client vers le Web Worker de génération (annulation des jobs obsolètes, calque Politique reçu après la carte) avec repli synchrone.
 * Exports : MapService.
 * Dépendances : src/config/map-presets.js, src/state/match-rules.js (réglages du monde), src/map/generator.js.
 */

import { MAP_PRESETS } from '../config/map-presets.js';
import { pickMapRules } from '../state/match-rules.js';
import { generateMap } from './generator.js';

export class MapService {
  constructor() {
    this.worker = null;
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
      this.worker.onerror = () => {
        this.worker = null;
      };
    } catch {
      this.worker = null;
    }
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
    this.worker.postMessage({ jobId, params, isPolitical });
  }
}

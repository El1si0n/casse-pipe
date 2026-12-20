/**
 * Rôle : Pont client vers le Web Worker de génération de carte avec annulation des jobs obsolètes et repli synchrone.
 * Exports : MapService.
 * Dépendances : src/config/map-presets.js, src/map/generator.js.
 */

import { MAP_PRESETS } from '../config/map-presets.js';
import { generateMap } from './generator.js';

export class MapService {
  constructor() {
    this.worker = null;
    this.pendingJobId = 0;
    this.pendingCallback = null;

    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event) => {
        const { jobId, mapData } = event.data;
        if (jobId !== this.pendingJobId) return;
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

  requestMap(config, onReady, syncImmediate = false, isTactical = false) {
    const preset = MAP_PRESETS[config.size] || MAP_PRESETS.standard;
    const params = {
      width: preset.width,
      height: preset.height,
      seed: config.seed,
      archetype: config.archetype,
    };

    if (syncImmediate || !this.worker) {
      this.pendingJobId++;
      this.pendingCallback = null;
      onReady(generateMap(params));
      return;
    }

    const jobId = ++this.pendingJobId;
    this.pendingCallback = onReady;
    this.worker.postMessage({ jobId, params, isTactical });
  }
}

/**
 * Rôle : Web Worker auxiliaire qui calcule le climat pendant que le Worker principal calcule les fonds marins.
 * Exports : point d'entrée worker (self.onmessage).
 * Dépendances : src/map/generator.js.
 */

import { runClimateJob } from './generator.js';

self.onmessage = (event) => {
  const { jobId, job } = event.data;
  const { temperature, moisture, waterNear } = runClimateJob(job);
  self.postMessage({ jobId, climate: { temperature, moisture, waterNear } }, [
    temperature.buffer,
    moisture.buffer,
    waterNear.buffer,
  ]);
};

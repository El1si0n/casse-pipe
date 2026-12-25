/**
 * Rôle : Pont client vers le Worker de l'Atlas : envoi progressif des champs de la carte, lectures reçues rangées sur elle avant leur première ouverture.
 * Exports : AtlasService.
 * Dépendances : src/map/atlas-worker.js. Sans Worker, les lectures restent cuites à l'ouverture (render/terrain-layers.js).
 */

const FIELDS = [
  'terrain', 'width', 'height', 'shade', 'coastDist', 'seaDepth', 'temperature', 'moisture', 'fertility', 'elevation',
  'landscapePixels', 'plateField',
];

// Une lecture déjà cuite à la demande n'est pas remplacée
function store(map, layer, pixels) {
  if (layer === 'climate') {
    if (!map.climatePixels) map.climatePixels = pixels;
    return;
  }
  if (!map.lensPixels) map.lensPixels = {};
  if (!map.lensPixels[layer]) map.lensPixels[layer] = pixels;
}

export class AtlasService {
  constructor() {
    this.map = null;
    this.worker = null;
    this.sent = 0;
  }

  _start(map) {
    this._stop();
    this.map = map;
    this.sent = 0;
    // Partie rejouée sur la même carte : tout est déjà prêt
    if (map.climatePixels && map.lensPixels) return;
    try {
      const worker = new Worker(new URL('./atlas-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (event) => {
        store(map, event.data.layer, event.data.pixels);
        if (event.data.layer === 'climate' && this.worker === worker) this._stop();
      };
      worker.onerror = () => {
        if (this.worker === worker) this._stop();
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
  }

  // Arrêter le Worker rend aussi la mémoire de ses copies
  _stop() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }

  /** Avance la préparation d'un champ de carte par appel ; à lancer dès l'ouverture d'une partie. */
  prepare(map) {
    if (this.map !== map) this._start(map);
    if (!this.worker || this.sent > FIELDS.length) return;
    const field = FIELDS[this.sent++];
    // Terrain sans la glace du moment : ces lectures servent toute l'année
    const value = field === 'terrain' ? map.ground || map.terrain : map[field];
    this.worker.postMessage(field ? { field, value } : { bake: true });
  }
}

/**
 * Rôle : Calque unique du blanc de l'hiver (neige, banquise, eaux douces gelées) : chaque case y paraît et s'en efface à son heure, et seules les parties qui changent sont repeintes.
 * Exports : FrostLayer.
 * Dépendances : src/config/seasons.js. Un seul canvas pour tout l'hiver : à l'image, c'est le nombre de calques plein écran qui coûte.
 */

import { FROST_FADE } from '../config/seasons.js';

// Intensités de l'hiver couvertes, découpées en crans : les cases d'un même cran blanchissent ensemble
const RANGE = 1.1;
const NOTCHES = 2200;
const PER_UNIT = NOTCHES / RANGE;
// Durée du fondu d'une case, et avancée de l'hiver entre deux repeintes, en crans : la limite du blanc reste nette
const FADE = Math.round(FROST_FADE * PER_UNIT);
const REPAINT_STEP = 1.5;
// Le canvas est mis à jour par bandes de 64 lignes (peu de grands envois coûtent bien moins que beaucoup de petits),
// deux par image au plus : le reste attend la suivante
const BAND_SHIFT = 6;
const BAND = 1 << BAND_SHIFT;
const BANDS_PER_FRAME = 2;
// Marque des cases de glace dans le tableau des crans
const ICE = 0x8000;

export class FrostLayer {
  constructor(width, height) {
    this.width = width;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(width, height);
    this.px = new Uint32Array(this.img.data.buffer);
    // Par case : cran + 1 où elle commence à blanchir (0 : jamais), couleur et part du sol cachée
    this.notch = new Uint16Array(width * height);
    this.color = new Uint32Array(width * height);
    this.order = new Uint32Array(0);
    this.starts = new Uint32Array(NOTCHES + 1);
    // Colonnes à mettre à jour dans chaque bande : première, et dernière exclue (0 : bande à jour)
    this.bandFrom = new Uint16Array(Math.ceil(height / BAND)).fill(width);
    this.bandTo = new Uint16Array(this.bandFrom.length);
    this.cursor = 0; // bande où reprend la mise à jour
    this.at = 0;
    this.isStale = true;
    this.snowAlpha = 1;
    this.iceAlpha = 1;
  }

  /** Case qui commence à blanchir quand l'hiver atteint from ; color : son opacité est la part cachée du sol. */
  place(idx, from, color, isIce) {
    const n = Math.max(0, Math.min(NOTCHES - 1, Math.round(from * PER_UNIT)));
    this.notch[idx] = (n + 1) | (isIce ? ICE : 0);
    this.color[idx] = color;
  }

  /** Oublie les cases de glace, sans toucher à la neige. */
  clearIce() {
    const { notch } = this;
    for (let i = 0; i < notch.length; i++) if (notch[i] & ICE) notch[i] = 0;
  }

  /** Range les cases par cran, une fois toutes placées. Générateur : deux passes de quelques millisecondes. */
  *sort() {
    const { notch } = this;
    const starts = new Uint32Array(NOTCHES + 1);
    for (let i = 0; i < notch.length; i++) if (notch[i] !== 0) starts[notch[i] & ~ICE]++;
    for (let n = 1; n <= NOTCHES; n++) starts[n] += starts[n - 1];
    yield;
    const order = new Uint32Array(starts[NOTCHES]);
    const next = starts.slice();
    for (let i = 0; i < notch.length; i++) if (notch[i] !== 0) order[next[(notch[i] & ~ICE) - 1]++] = i;
    this.starts = starts;
    this.order = order;
    this.isStale = true;
  }

  // Repeint les cases des crans first à last (exclu), à l'avancée at ; marque leurs bandes
  _paint(first, last, at) {
    const { width, px, color, notch, order, starts, bandFrom, bandTo } = this;
    for (let n = first; n < last; n++) {
      const t = Math.max(0, Math.min(1, (at - n) / FADE));
      const shown = t * t * (3 - 2 * t);
      const snow = shown * this.snowAlpha;
      const ice = shown * this.iceAlpha;
      for (let i = starts[n]; i < starts[n + 1]; i++) {
        const idx = order[i];
        const c = color[idx];
        px[idx] = (c & 0xffffff) | (Math.round((c >>> 24) * (notch[idx] & ICE ? ice : snow)) << 24);
        const y = (idx / width) | 0;
        const x = idx - y * width;
        const band = y >> BAND_SHIFT;
        if (x < bandFrom[band]) bandFrom[band] = x;
        if (x >= bandTo[band]) bandTo[band] = x + 1;
      }
    }
  }

  // Met à jour count bandes marquées au plus, en reprenant où l'image précédente s'est arrêtée
  _upload(count) {
    const { bandFrom, bandTo } = this;
    for (let seen = 0, sent = 0; seen < bandTo.length && sent < count; seen++) {
      const band = this.cursor;
      this.cursor = (band + 1) % bandTo.length;
      if (bandTo[band] === 0) continue;
      this.ctx.putImageData(this.img, 0, 0, bandFrom[band], band * BAND, bandTo[band] - bandFrom[band], BAND);
      bandFrom[band] = this.width;
      bandTo[band] = 0;
      sent++;
    }
  }

  /** Suit l'hiver et dessine le calque dans le repère monde ; snowAlpha, iceAlpha : opacités de la vue affichée. */
  draw(ctx, winter, snowAlpha, iceAlpha) {
    const at = Math.min(winter, RANGE) * PER_UNIT;
    if (this.isStale || snowAlpha !== this.snowAlpha || iceAlpha !== this.iceAlpha) {
      this.snowAlpha = snowAlpha;
      this.iceAlpha = iceAlpha;
      this.px.fill(0);
      this._paint(0, Math.min(NOTCHES, Math.ceil(at)), at);
      this.bandFrom.fill(0);
      this.bandTo.fill(this.width);
      this._upload(Infinity);
      this.at = at;
      this.isStale = false;
    } else if (Math.abs(at - this.at) >= REPAINT_STEP || (at === 0 && this.at > 0)) {
      this._paint(Math.max(0, Math.floor(Math.min(at, this.at)) - FADE), Math.min(NOTCHES, Math.ceil(Math.max(at, this.at))), at);
      this.at = at;
    }
    this._upload(BANDS_PER_FRAME);
    if (this.at > 0) ctx.drawImage(this.canvas, 0, 0);
  }
}

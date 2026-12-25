/**
 * Rôle : Titre du menu, Victoire ou Défaite et nom du jeu en partie, écrits à chaque affichage dans une des polices des noms de la carte, tirée au hasard.
 * Exports : createWordmark.
 * Dépendances : src/config/label-fonts.js, src/state/app-store.js (dernières polices montrées), styles/wordmark.css (--wordmark-*).
 */

import { LABEL_FALLBACK, LABEL_FONTS } from '../config/label-fonts.js';
import { loadTitleFonts, saveTitleFonts } from '../state/app-store.js';

const CAP_EM = 0.76; // hauteur des capitales, la même pour toutes les polices, en corps du texte dans la feuille de style
const FONT_WAIT_MS = 1500; // connexion lente : le texte paraît quand même, dans la police de remplacement

/**
 * Texte à police tirée au hasard. slot : nom sous lequel sa dernière police est mémorisée ; baseline : place de la ligne de base
 * sous le milieu de la ligne, en corps ; refades : le fondu recommence à chaque affichage, pas seulement au premier.
 */
export function createWordmark(el, { slot, baseline = 0.29, refades = false }) {
  const ctx = document.createElement('canvas').getContext('2d');

  // Mesurée plutôt que notée à la main : la police de remplacement se place aussi bien que les autres
  function apply({ family, weight }) {
    const stack = `"${family}", ${LABEL_FALLBACK}`;
    ctx.font = `${weight} 100px ${stack}`;
    const letter = ctx.measureText('H');
    const scale = (CAP_EM * 100) / letter.actualBoundingBoxAscent;
    const middle = (letter.fontBoundingBoxAscent - letter.fontBoundingBoxDescent) / 200;
    el.style.fontFamily = stack;
    el.style.fontWeight = weight;
    el.style.setProperty('--wordmark-scale', scale.toFixed(3));
    el.style.setProperty('--wordmark-shift', `${(baseline / scale - middle).toFixed(3)}em`);
    el.style.setProperty('--wordmark-lead', `${(ctx.measureText(el.textContent).actualBoundingBoxLeft / 100).toFixed(3)}em`);
    el.classList.add('is-set');
  }

  /** À chaque affichage du texte : une autre police que la sienne la dernière fois et que celles des deux autres textes. */
  function change() {
    const shown = loadTitleFonts();
    const recent = Object.values(shown);
    const keys = Object.keys(LABEL_FONTS).filter((key) => !recent.includes(key));
    const key = keys[Math.floor(Math.random() * keys.length)];
    const font = LABEL_FONTS[key];
    saveTitleFonts({ ...shown, [slot]: key });
    if (refades) {
      el.classList.remove('is-set');
      void el.offsetWidth; // sans cette lecture, le navigateur ne verrait pas le retrait et ne relancerait pas le fondu
    }
    const loaded = document.fonts.load(`${font.weight} 60px "${font.family}"`, el.textContent).catch(() => {});
    Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]).then(() => apply(font));
  }

  return { change };
}

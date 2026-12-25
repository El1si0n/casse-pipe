/**
 * Rôle : Écriture des noms sur la carte : police d'un pays selon sa culture, hauteur réelle de ses capitales, chargement des polices.
 * Exports : labelFontOf, loadLabelFonts, onLabelFontsChanged.
 * Dépendances : src/config/label-fonts.js, polices liées dans index.html. Tant qu'une police manque (ou hors ligne), un romain du système la remplace.
 */

import { DEFAULT_LABEL_FONT, LABEL_FALLBACK, LABEL_FONT_BY_BRANCH, LABEL_FONTS } from '../config/label-fonts.js';

// Un échantillon par sous-ensemble utile : lettres simples, accents et ligatures des noms du jeu
const SAMPLE = 'AaÉéœŒñ’';

const listeners = [];

const fonts = Object.fromEntries(Object.entries(LABEL_FONTS).map(([key, font]) => [key, {
  ...font, stack: `"${font.family}", ${LABEL_FALLBACK}`, capEm: 0,
}]));

/** Police d'un pays : { weight, stack, scale, line, capEm }, capEm étant la hauteur de ses capitales en corps de texte. */
export function labelFontOf(ctx, ent) {
  const font = fonts[LABEL_FONT_BY_BRANCH[ent.branch] || DEFAULT_LABEL_FONT];
  if (font.capEm === 0) {
    ctx.font = `${font.weight} 100px ${font.stack}`;
    ctx.textBaseline = 'alphabetic';
    font.capEm = ctx.measureText('H').actualBoundingBoxAscent / 100;
  }
  return font;
}

/** Prévient quand une police arrive : les largeurs déjà mesurées ne valent plus rien. */
export function onLabelFontsChanged(listener) {
  listeners.push(listener);
}

/** Demande toutes les polices d'avance, pour que les noms s'ouvrent déjà dans la bonne écriture. */
export function loadLabelFonts() {
  for (const font of Object.values(fonts)) {
    document.fonts.load(`${font.weight} 16px "${font.family}"`, SAMPLE).then((faces) => {
      if (faces.length === 0) return;
      font.capEm = 0;
      for (const listener of listeners) listener();
    }).catch(() => {}); // hors ligne : la police de remplacement reste
  }
}

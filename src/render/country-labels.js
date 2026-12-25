/**
 * Rôle : Noms des pays sur la carte, titre compris, avec leurs effectifs et leurs icônes diplomatiques, là où le joueur les connaît.
 * Exports : renderLabels.
 * Dépendances : src/game/intel.js, src/render/label-fonts.js, label-icons.js. Un nom trop long pour son pays passe sur deux lignes, sans changer de style.
 */

import { troopsLabel } from '../game/intel.js';
import { labelFontOf, onLabelFontsChanged } from './label-fonts.js';
import { drawAllianceIcon, drawBetrayalIcon, drawLeaderCrown, drawWarIcon } from './label-icons.js';

// Sans brouillard, un nom se place sur le pays entier
const WHOLE_MAP = { isLive: true };

// Le nom s'écrit dans la police de sa culture, l'effectif dans celle de l'interface : petit, il reste lisible
const TROOPS_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
const DIGIT_EM = 0.7; // hauteur d'un chiffre, en corps de texte
// Le nom entier tient sur une ligne tant qu'il ne dépasse pas trop le pays ; l'écart entre les deux seuils évite les allers-retours
const ONE_LINE_ENTER = 1.12;
const ONE_LINE_LEAVE = 0.96;
const SPLIT = /^(de la |des |du |de )?(.*)$/;

// Part de blanc ajoutée à la couleur du contour pour écrire un nom et ses effectifs : la même pour une nation et une tribu
const NAME_WHITEN = { map: 0.22, political: 0.62 };
const TROOPS_WHITEN = { map: 0.32, political: 0.66 };

const splits = new Map(); // nom complet → { font, head, tail, widthEm, doubleEm } : largeurs sur une et deux lignes, en corps de texte
onLabelFontsChanged(() => splits.clear());
const twoLined = new Set(); // pays dont le nom est actuellement sur deux lignes

function tintLabelColor(rgb, whiteMix, alpha) {
  const r = Math.round(rgb[0] + (255 - rgb[0]) * whiteMix);
  const g = Math.round(rgb[1] + (255 - rgb[1]) * whiteMix);
  const b = Math.round(rgb[2] + (255 - rgb[2]) * whiteMix);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Coupe d'un nom : « Duché de » et « Valmorne », « Empire » et « d’Aurevane »
function splitName(ctx, { name, title }, font) {
  let split = splits.get(name);
  if (split && split.font === font) return split;
  if (splits.size > 1500) splits.clear();
  const isTitled = title && name.startsWith(`${title} `);
  const [, link = '', tail] = isTitled ? SPLIT.exec(name.slice(title.length + 1)) : [null, '', name];
  ctx.font = `${font.weight} 100px ${font.stack}`;
  const widthOf = (text) => ctx.measureText(text).width / 100;
  const head = isTitled ? `${title} ${link}`.trimEnd() : '';
  split = { font, head, tail, widthEm: widthOf(name), doubleEm: Math.max(widthOf(head), widthOf(tail)) };
  splits.set(name, split);
  return split;
}

// Une ou deux lignes, selon la largeur du pays à l'écran
function isSplit(ent, split, size, diameter) {
  if (!split.head) return false;
  const width = split.widthEm * size;
  if (width > diameter * ONE_LINE_ENTER) twoLined.add(ent.id);
  else if (width < diameter * ONE_LINE_LEAVE) twoLined.delete(ent.id);
  return twoLined.has(ent.id);
}

// Place le nom et son effectif d'après la hauteur réelle des lettres, l'ensemble centré sur sy. « middle » est le milieu exact
// du nom, entre le haut de sa première ligne et le pied de la dernière : l'icône s'y cale, sur une ligne comme sur deux
function layOut(split, isDouble, size, troopsSize, sy) {
  const { font } = split;
  const step = isDouble ? size * font.line : 0;
  const gap = size * 0.26 + 1; // au-delà des jambages (p, g, ç)
  const digits = troopsSize * DIGIT_EM;
  const top = sy - (font.capEm * size + step + gap + digits) * 0.5;
  const firstY = top + font.capEm * size;
  const lastY = firstY + step;
  return {
    top, firstY, lastY, middle: (top + lastY) * 0.5, troopsY: lastY + gap + digits,
    width: (isDouble ? split.doubleEm : split.widthEm) * size,
  };
}

function drawName(ctx, name, split, isDouble, size, x, box, color) {
  ctx.font = `${split.font.weight} ${size}px ${split.font.stack}`;
  ctx.fillStyle = color;
  if (!isDouble) {
    ctx.fillText(name, x, box.lastY);
    return;
  }
  ctx.fillText(split.head, x, box.firstY);
  ctx.fillText(split.tail, x, box.lastY);
}

function setShadow(ctx, alpha, blur) {
  ctx.shadowColor = `rgba(4, 7, 11, ${alpha.toFixed(2)})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
}

function drawTribe(ctx, engine, ent, { sx, sy, diameter, scale, isLive, isPolitical }) {
  if (diameter < 20) return;
  const fade = Math.min(1, (diameter - 20) / 10);
  const font = labelFontOf(ctx, ent);
  const size = Math.round(Math.max(9, Math.min(11, 7.1 + diameter * 0.062)) * scale * font.scale * 4) * 0.25;
  const troopsSize = Math.max(6.5, size * 0.68);
  const ground = isPolitical ? 'political' : 'map';
  const rgb = ent.palette.border;
  const label = engine.labelOf(ent);
  const split = splitName(ctx, label, font);
  const isDouble = isSplit(ent, split, size, diameter);
  const box = layOut(split, isDouble, size, troopsSize, sy);

  setShadow(ctx, 0.88 * fade, 2.5);
  drawName(ctx, label.name, split, isDouble, size, sx, box, tintLabelColor(rgb, NAME_WHITEN[ground], +(0.95 * fade).toFixed(2)));
  ctx.font = `500 ${troopsSize}px ${TROOPS_FONT}`;
  ctx.fillStyle = tintLabelColor(rgb, TROOPS_WHITEN[ground], +(0.78 * fade).toFixed(2));
  ctx.fillText(isLive ? troopsLabel(engine.world, ent) : '', sx, box.troopsY);
}

// Alliance, guerre ou trahison, à gauche du nom ; en coalition, les alliés se voient dès le choix de la capitale
function drawRelation(ctx, engine, ent, x, y, size, color, shadow) {
  if ((engine.state !== 'PLAYING' && ent.camp === 0) || ent.isPlayer) return;
  if (engine.areAlliedWithPlayer(ent.id)) drawAllianceIcon(ctx, x, y, size, color, shadow);
  else if (engine.isAtWarWithPlayer(ent.id)) drawWarIcon(ctx, x, y, size, shadow);
  else {
    const betrayalMark = engine.getPlayerBetrayalMark(ent.id);
    if (betrayalMark || engine.getTraitorRemaining(ent.id) > 0) drawBetrayalIcon(ctx, x, y, size, Boolean(betrayalMark), shadow);
  }
}

function drawNation(ctx, engine, ent, { sx, sy, diameter, scale, isLive, isPolitical }) {
  if (!ent.isPlayer && diameter < 13) return;
  const fade = ent.isPlayer ? 1 : Math.min(1, (diameter - 13) / 9);
  const font = labelFontOf(ctx, ent);
  const size = Math.round(Math.max(10, Math.min(16.5, 8.2 + diameter * 0.075)) * scale * font.scale * 4) * 0.25;
  const troopsSize = Math.max(7.5, size * 0.64);
  const ground = isPolitical ? 'political' : 'map';
  const rgb = ent.palette.border;
  const nameAlpha = ent.isPlayer ? 0.98 : +(0.95 * fade).toFixed(2);
  const color = tintLabelColor(rgb, NAME_WHITEN[ground], nameAlpha);
  const label = engine.labelOf(ent);
  const split = splitName(ctx, label, font);
  const isDouble = isSplit(ent, split, size, diameter);
  const box = layOut(split, isDouble, size, troopsSize, sy);

  setShadow(ctx, 0.94 * fade, 3);
  drawName(ctx, label.name, split, isDouble, size, sx, box, color);
  drawRelation(ctx, engine, ent, sx - box.width * 0.5 - 5.5, box.middle, size, color, `rgba(4, 7, 11, ${(0.94 * fade).toFixed(2)})`);
  if (engine.state === 'PLAYING' && ent.id === engine.leaderId && !engine.fog) drawLeaderCrown(ctx, sx, box.top - size * 0.29);

  setShadow(ctx, 0.94 * fade, 3);
  ctx.font = `500 ${troopsSize}px ${TROOPS_FONT}`;
  ctx.fillStyle = tintLabelColor(rgb, TROOPS_WHITEN[ground], ent.isPlayer ? 0.86 : +(0.78 * fade).toFixed(2));
  ctx.fillText(isLive ? troopsLabel(engine.world, ent) : '', sx, box.troopsY);
}

export function renderLabels(ctx, viewWidth, viewHeight, camera, engine, entityAlphas = null) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const isPolitical = engine.viewMode === 'political';
  // Vue Politique : noms plus grands et plus clairs, ce sont les États qu'on lit d'abord
  const scale = isPolitical ? 1.14 : 1;
  for (const ent of engine.entities) {
    if (!ent.alive || ent.tileCount < 14) continue;
    const entAlpha = entityAlphas ? entityAlphas[ent.id] : 1;
    if (entAlpha <= 0.01) continue;
    // Dans le brouillard : au cœur de la partie connue du pays, sans son effectif s'il est hors de vue
    const place = engine.fog || engine.seesOldMap ? engine.whereIs(ent) : WHOLE_MAP;
    if (!place) {
      ent.drawLabelX = undefined;
      continue;
    }
    const placeX = place === WHOLE_MAP ? ent.labelX : place.x;
    const placeY = place === WHOLE_MAP ? ent.labelY : place.y;
    const tiles = place === WHOLE_MAP ? ent.tileCount : place.tiles;
    ctx.globalAlpha = place.isLive ? entAlpha : entAlpha * 0.6;

    if (ent.drawLabelX === undefined) {
      ent.drawLabelX = placeX;
      ent.drawLabelY = placeY;
    } else {
      ent.drawLabelX += (placeX - ent.drawLabelX) * 0.14;
      ent.drawLabelY += (placeY - ent.drawLabelY) * 0.14;
    }

    const sx = viewWidth * 0.5 + (ent.drawLabelX - camera.x) * camera.zoom;
    const sy = viewHeight * 0.5 + (ent.drawLabelY - camera.y) * camera.zoom + (1 - entAlpha) * 4;
    // Marge d'un demi-nom parmi les plus longs, pour qu'il ne disparaisse pas d'un coup au bord
    if (sx < -170 || sx > viewWidth + 170 || sy < -40 || sy > viewHeight + 40) continue;

    const spot = { sx, sy, diameter: Math.sqrt(tiles) * camera.zoom, scale, isLive: place.isLive, isPolitical };
    if (ent.type === 'bot') drawTribe(ctx, engine, ent, spot);
    else drawNation(ctx, engine, ent, spot);
  }
  ctx.restore();
}

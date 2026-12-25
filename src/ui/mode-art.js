/**
 * Rôle : Carte de mode illustrée : image animée en pixels, encart du texte et son double ivoire. Montée et remplissage sont des transitions CSS, à la fréquence de l'écran.
 * Exports : createModeTile.
 * Dépendances : src/ui/mode-pixels.js, src/ui/mode-scenes.js, styles/mode-tiles.css.
 */

import { PixelGrid, Sparks } from './mode-pixels.js';
import { MODE_SCENES } from './mode-scenes.js';

// Tailles en pixels d'écran, sauf MARGIN (cases de l'image qui dépassent du bouton)
const CELL = 3;
const MARGIN = 10;
// Échelle des scènes : leurs distances sont écrites pour des cases de 2 px
const UNIT = 2 / CELL;
// Hauteur de l'encart au repos (reprise dans mode-tiles.css)
const TITLE_HEIGHT = 36;
const NOTE_GAP = 3;
// Part de la hauteur où se joue la scène, le reste passe sous l'encart
const VIEW_SHARE = 0.66;
// Durée d'une image : carte vive (survolée ou active), carte au repos
const LIVE_MS = 40;
const IDLE_MS = 80;
// Cartes redessinées au plus par image d'écran, pour étaler le travail
const DRAWS_PER_FRAME = 2;
// Mode annoncé sans dessin : encart seul
const EMPTY_SCENE = { init() {}, draw() {} };

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const noHover = window.matchMedia('(hover: none)');

const visible = new Set();
let frameId = 0;

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function resizeCanvas(canvas, width, height) {
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

function build(tile) {
  const width = tile.el.clientWidth;
  const height = tile.el.clientHeight;
  const cols = Math.ceil(width / CELL);
  // Rien n'est dessiné sous l'encart, qui cache toujours la même hauteur
  const rows = Math.ceil((height - TITLE_HEIGHT) / CELL) + 2;
  tile.builtWidth = width;
  tile.unit = UNIT;
  tile.width = cols;
  tile.height = rows;
  tile.viewHeight = (height / CELL) * VIEW_SHARE;
  tile.inner = new PixelGrid(tile.innerCanvas, cols, rows);
  tile.outer = new PixelGrid(tile.outerCanvas, cols + 2 * MARGIN, rows + MARGIN, MARGIN, MARGIN);
  resizeCanvas(tile.innerCanvas, cols * CELL, rows * CELL);
  resizeCanvas(tile.outerCanvas, (cols + 2 * MARGIN) * CELL, (rows + MARGIN) * CELL);

  tile.noteHeight = tile.note.offsetHeight + NOTE_GAP;
  tile.edge = (height - TITLE_HEIGHT) / CELL;
  tile.el.style.setProperty('--note-height', `${tile.noteHeight}px`);

  tile.sparks = new Sparks(UNIT);
  tile.scene.init(tile);
  draw(tile, 0);
}

// Même condition que la montée de l'encart dans mode-tiles.css : les étincelles s'arrêtent à son bord
const isRaised = (tile) => noHover.matches || tile.el.matches(':hover, :focus-visible, [inert] *');

function draw(tile, dt) {
  tile.outer.clear();
  tile.scene.draw(tile, dt);
  tile.sparks.step(tile.outer, dt, tile.edge - 2 - (isRaised(tile) ? tile.noteHeight / CELL : 0));
  tile.inner.flush();
  tile.outer.flush();
}

const isLive = (tile) => tile.isHovered || tile.isActive;

function advance(tile, now) {
  const dt = Math.min(0.1, (now - tile.drawnAt) / 1000);
  tile.drawnAt = now;
  tile.energy += ((isLive(tile) ? 1 : 0.25) - tile.energy) * Math.min(1, dt * 4);
  const step = dt * (0.45 + 0.55 * tile.energy);
  tile.time += step;
  draw(tile, step);
}

// Une seule boucle pour toutes les cartes, arrêtée quand aucune n'est à l'écran
function loop(now) {
  frameId = visible.size > 0 ? requestAnimationFrame(loop) : 0;
  // Mouvement réduit : l'image reste celle de la construction
  if (reduceMotion.matches) return;
  let left = DRAWS_PER_FRAME;
  for (const tile of visible) {
    if (now - tile.drawnAt < (isLive(tile) ? LIVE_MS : IDLE_MS)) continue;
    // Fenêtre refermée : elle reste en place, transparente, et l'observateur d'écran la croit encore visible
    if (tile.el.closest('.is-hidden')) continue;
    advance(tile, now);
    // Passée en dernier : les autres cartes ont leur tour avant elle
    visible.delete(tile);
    visible.add(tile);
    if (--left === 0) return;
  }
}

const tiles = new WeakMap();
const sizeObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const tile = tiles.get(target);
    if (target.clientWidth > 0 && target.clientWidth !== tile.builtWidth) build(tile);
  }
});
const screenObserver = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) visible.add(tiles.get(target));
    else visible.delete(tiles.get(target));
  }
  if (visible.size > 0 && !frameId) frameId = requestAnimationFrame(loop);
});

function buildText({ label, note, isReady }) {
  const text = node('span', 'mode-tile-text');
  const name = node('span', 'mode-tile-name', label);
  if (!isReady) name.append(node('span', 'mode-soon', 'À venir'));
  text.append(name, node('span', 'mode-tile-note', note));
  return text;
}

/** Bouton illustré d'un mode. Renvoie { el, setActive(actif) }. */
export function createModeTile(mode) {
  const el = node('button', 'mode-tile');
  el.type = 'button';
  el.disabled = !mode.isReady;
  const clip = node('span', 'mode-tile-clip');
  const panel = node('span', 'mode-tile-panel');
  const innerCanvas = node('canvas', 'mode-tile-canvas');
  const outerCanvas = node('canvas', 'mode-tile-canvas is-outer');
  const text = buildText(mode);

  // Volet ivoire : le même encart en clair, découvert de gauche à droite sans que son texte bouge
  const fill = node('span', 'mode-tile-fill');
  const fillInner = node('span', 'mode-tile-fill-inner');
  fill.setAttribute('aria-hidden', 'true');
  fillInner.append(buildText(mode));
  fill.append(fillInner);
  panel.append(text, fill);
  clip.append(innerCanvas, panel);
  el.append(clip, outerCanvas);

  const tile = {
    el, note: text.lastElementChild, innerCanvas, outerCanvas, scene: MODE_SCENES[mode.id] ?? EMPTY_SCENE,
    builtWidth: 0, isActive: false, isHovered: false, energy: 0.25, time: 2.2, drawnAt: 0,
  };
  tiles.set(el, tile);
  el.addEventListener('pointerenter', () => { tile.isHovered = true; });
  for (const type of ['pointerleave', 'pointercancel']) el.addEventListener(type, () => { tile.isHovered = false; });
  sizeObserver.observe(el);
  screenObserver.observe(el);

  return {
    el,
    setActive(isActive) {
      tile.isActive = isActive;
      el.classList.toggle('is-active', isActive);
      el.setAttribute('aria-pressed', String(isActive));
    },
  };
}

/**
 * Rôle : Trois tailles d'expédition dans le menu contextuel (brouillard de guerre), leur prix en hommes, leur portée et l'étendue que ces hommes découvriraient, montrée sur la carte.
 * Exports : createExpeditionMenu.
 * Dépendances : src/config/fog.js, src/game/expeditions.js.
 */

import { EXPEDITIONS } from '../config/fog.js';
import { distanceFromLand, inspectExpedition } from '../game/expeditions.js';

// Boussole, de plus en plus grande avec l'expédition
const ICON_SIZES = [9, 11.5, 14];
const icon = (size) => `
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <g transform="translate(12 12) scale(${(size / 14).toFixed(2)}) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="${(1.75 * 14) / size}" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z" />
    </g>
  </svg>`;

export function createExpeditionMenu({ dom, app, engine, onChosen }) {
  let tile = null;
  let preview = null;
  let previewSince = 0;

  const rows = EXPEDITIONS.map((size, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctx-menu-item';
    btn.setAttribute('role', 'menuitem');
    btn.innerHTML = `<span class="ctx-item-left">${icon(ICON_SIZES[i])}<span class="ctx-item-label">${size.label}</span></span><span class="ctx-item-meta tabular"></span>`;
    btn.addEventListener('click', () => {
      const goal = tile;
      onChosen();
      if (goal) engine.command({ type: 'explore', x: goal.x, y: goal.y, size: size.id });
    });
    // Au survol ou au focus : la zone que cette taille découvrirait autour du but
    const show = () => {
      preview = size;
      previewSince = performance.now();
      drawPreview();
    };
    const hide = () => {
      preview = null;
      drawPreview();
    };
    btn.addEventListener('pointerenter', show);
    btn.addEventListener('focus', show);
    btn.addEventListener('pointerleave', hide);
    btn.addEventListener('blur', hide);
    dom.ctxExplore.appendChild(btn);
    return { size, btn, meta: btn.querySelector('.ctx-item-meta') };
  });

  // Distance du but aux frontières, refaite quand le pays gagne ou perd une case
  let reach = { tile: null, landRev: -1, distance: 0 };
  function inspect(size) {
    const { world, player } = engine;
    if (reach.tile !== tile || reach.landRev !== player.landRev) {
      reach = { tile, landRev: player.landRev, distance: distanceFromLand(world, player, tile.x, tile.y) };
    }
    return inspectExpedition(world, player, size.id, reach.distance);
  }

  function drawPreview() {
    const info = tile && preview ? inspect(preview) : null;
    app.surveyPreview = info && info.ok ? { x: tile.x, y: tile.y, radius: info.radius, openedAt: previewSince } : null;
  }

  function sync() {
    if (!tile || !engine.player) return;
    for (const { size, btn, meta } of rows) {
      const info = inspect(size);
      btn.disabled = !info.ok;
      if (meta.textContent !== info.meta) meta.textContent = info.meta;
    }
    // Les troupes varient pendant que le menu est ouvert : la zone suit
    if (preview) drawPreview();
  }

  /** Ouvre le choix pour une case hors de vue ; false si aucune expédition n'y a de sens. */
  function open(world) {
    const { fog } = engine;
    const isUseful = Boolean(world && fog && engine.isMatchInProgress() && !fog.isLive(world.x, world.y))
      && inspectExpedition(engine.world, engine.player, EXPEDITIONS[0].id, 0).available;
    tile = isUseful ? { x: world.x, y: world.y } : null;
    preview = null;
    drawPreview();
    dom.ctxExplore.classList.toggle('is-hidden', !tile);
    sync();
    return Boolean(tile);
  }

  function close() {
    tile = null;
    preview = null;
    drawPreview();
  }

  return { open, sync, close };
}

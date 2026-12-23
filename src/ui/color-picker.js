/**
 * Rôle : Sélecteur de couleur du joueur sur l'écran titre : pastille déployée au survol, au clavier ou au doigt.
 * Exports : createColorPicker.
 * Dépendances : src/config/factions.js (couleurs), src/ui/screen-mode.js, styles/color-picker.css.
 */

import { getPlayerPalette, PLAYER_COLOR_PRESETS } from '../config/factions.js';
import { isTouch } from './screen-mode.js';

function node(tag, className) {
  const n = document.createElement(tag);
  n.className = className;
  return n;
}

/** onPick(identifiant de la couleur) ; sync(couleur) affiche la couleur retenue. */
export function createColorPicker(host, onPick) {
  host.innerHTML = '';
  host.style.setProperty('--swatch-count', String(PLAYER_COLOR_PRESETS.length));

  const shell = node('div', 'color-picker-shell glass-surface');
  const current = node('span', 'color-picker-current');
  current.setAttribute('aria-hidden', 'true');
  const dot = node('span', 'color-picker-dot');
  current.appendChild(dot);
  const drawer = node('div', 'color-picker-drawer');
  const track = node('div', 'color-picker-track');
  drawer.appendChild(track);
  shell.append(current, drawer);
  host.appendChild(shell);

  const setOpen = (open) => host.classList.toggle('is-open', open);

  const swatches = PLAYER_COLOR_PRESETS.map((preset, i) => {
    const btn = node('button', 'color-swatch');
    btn.type = 'button';
    btn.dataset.color = preset.id;
    btn.style.backgroundColor = preset.hex;
    btn.style.setProperty('--swatch-idx', String(i));
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', `Couleur ${preset.label}`);
    btn.title = preset.label;
    btn.addEventListener('click', (e) => {
      onPick(preset.id);
      if (e.detail > 0) btn.blur();
    });
    track.appendChild(btn);
    return btn;
  });

  host.addEventListener('pointerenter', (e) => {
    if (!isTouch(e)) setOpen(true);
  });
  host.addEventListener('pointerleave', (e) => {
    if (!isTouch(e) && !host.contains(document.activeElement)) setOpen(false);
  });
  // Le clavier déploie la palette ; au doigt, c'est la pastille qui la déploie et la replie
  host.addEventListener('focusin', () => setOpen(true));
  host.addEventListener('focusout', (e) => {
    if (!host.contains(e.relatedTarget) && !host.matches(':hover')) setOpen(false);
  });
  current.addEventListener('pointerup', (e) => {
    if (isTouch(e)) setOpen(!host.classList.contains('is-open'));
  });
  document.addEventListener('pointerdown', (e) => {
    if (isTouch(e) && !host.contains(e.target)) setOpen(false);
  });

  return {
    sync(colorId) {
      const active = getPlayerPalette(colorId);
      dot.style.backgroundColor = active.hex;
      current.title = `Couleur : ${active.label}`;
      for (const btn of swatches) {
        const isActive = btn.dataset.color === active.id;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-checked', String(isActive));
      }
    },
  };
}

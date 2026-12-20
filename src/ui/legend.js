/**
 * Rôle : Contrôleur du panneau de légende à 2 onglets (Terrains, Commandes).
 * Exports : createLegendController.
 * Dépendances : src/config/terrain.js.
 */

import { TERRAIN_META } from '../config/terrain.js';

const CONTROL_LEGEND_ITEMS = [
  { label: "Attaquer / s'étendre", keys: ['Clic G'] },
  { label: 'Bateau / Diplomatie', keys: ['Clic D'] },
  { label: 'Demi-tour / reprise (bateau, contingent)', keys: ['Clic G'] },
  { label: 'Déplacer la caméra', keys: ['Glisser', 'ZQSD'] },
  { label: 'Zoomer', keys: ['Molette'] },
  { label: 'Ratio offensif (±10%)', keys: ['T', 'Y'] },
  { label: 'Pause / Reprendre', keys: ['Espace'] },
  { label: 'Vitesse (0.5× / 1× / 2×)', keys: ['1', '2', '3'] },
  { label: 'Vue Relief / Tactique', keys: ['V'] },
  { label: 'Classement', keys: ['Tab'] },
  { label: 'Centrer / Nouvelle carte', keys: ['C', 'R'] },
  { label: 'Fermer / Menu', keys: ['Échap'] },
];

export function createLegendController(dom) {
  let activeTab = 'terrains';

  function renderTerrains() {
    dom.legendList.className = 'legend-list is-terrains';
    dom.legendList.innerHTML = Object.values(TERRAIN_META)
      .filter((m) => m.inLegend)
      .map(
        (m) => `
        <div class="legend-item">
          <span class="legend-swatch" style="background:${m.swatch}"></span>
          <div class="legend-meta">
            <span class="legend-name">${m.name}</span>
            <span class="legend-desc">${m.desc}</span>
          </div>
        </div>`
      )
      .join('');
  }

  function renderControls() {
    dom.legendList.className = 'legend-list is-controls';
    dom.legendList.innerHTML = CONTROL_LEGEND_ITEMS.map(
      (item) => `
      <div class="legend-key-row">
        <span class="legend-key-label">${item.label}</span>
        <span class="legend-keys">${item.keys.map((k) => `<kbd class="legend-kbd">${k}</kbd>`).join('')}</span>
      </div>`
    ).join('');
  }

  function setTab(tab) {
    activeTab = tab === 'controls' ? 'controls' : 'terrains';
    dom.legendTabs.forEach((btn) => {
      const isCurrent = btn.dataset.legendTab === activeTab;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
    });

    if (activeTab === 'controls') renderControls();
    else renderTerrains();
  }

  dom.legendTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      setTab(btn.dataset.legendTab || 'terrains');
    });
  });

  function populate() {
    setTab(activeTab);
  }

  return { populate, setTab };
}

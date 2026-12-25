/**
 * Rôle : Contrôleur du panneau de légende à 2 onglets (Terrains aux couleurs de la vue active, lecture de la vue Politique ou de l'Atlas, Commandes).
 * Exports : createLegendController.
 * Dépendances : src/config/terrain.js, src/core/format.js, src/map/climate-lenses.js, src/map/plate-layer.js, src/ui/screen-mode.js.
 */

import { getClimateColor, TERRAIN_META } from '../config/terrain.js';
import { GAP } from '../core/format.js';
import { CLIMATE_SCALES } from '../map/climate-lenses.js';
import { PLATE_BOUNDARY_COLORS } from '../map/plate-layer.js';
import { isTouchDevice } from './screen-mode.js';

const rgb = (c) => `rgb(${c.join(',')})`;
const gradientOf = (scale) => `linear-gradient(90deg, ${scale.map(([p, c]) => `${rgb(c)} ${Math.round(p * 100)}%`).join(', ')})`;

const SEA_TEMPERATURE_ITEM = {
  swatch: 'linear-gradient(90deg, rgb(30,44,60), rgb(18,66,96))', name: 'Mers froides à chaudes', desc: 'Température des eaux côtières',
};

const LENS_READINGS = {
  biomes: [
    { swatch: 'is-hatch', name: 'Hachures', desc: 'Usure des troupes en marche' },
    { swatch: 'is-dots', name: 'Semis de points', desc: 'Terres fertiles, capacité accrue' },
    SEA_TEMPERATURE_ITEM,
  ],
  altitude: [
    { scale: CLIMATE_SCALES.altitude, ends: ['Rivage', 'Sommets'], desc: 'Courbes de niveau régulières, ombrage depuis le nord-ouest' },
    { scale: CLIMATE_SCALES.depth, ends: ['Plateau continental', 'Fosses'], desc: 'Isobathes à 200, 1 000, 2 000, 5 000 et 6 500 m' },
  ],
  temperature: [
    { scale: CLIMATE_SCALES.temperature, ends: ['Glacial', 'Torride'], desc: 'Un trait tous les dixièmes : isothermes' },
  ],
  moisture: [
    { scale: CLIMATE_SCALES.moisture, ends: ['Aride', 'Détrempé'], desc: 'Un trait tous les cinquièmes : isohyètes' },
  ],
  winds: [
    { swatch: 'is-wind', name: 'Vents dominants', desc: 'Alizés, vents d\'ouest, vents polaires ; calmes aux limites' },
    { swatch: 'is-currents', name: 'Courants côtiers', desc: `Bleu : froid, assèche${GAP}Ocre : chaud, arrose` },
    SEA_TEMPERATURE_ITEM,
  ],
  plates: [
    { swatch: rgb(PLATE_BOUNDARY_COLORS.convergent), name: 'Convergence', desc: 'Chaînes de montagnes, arcs volcaniques, fosses' },
    { swatch: rgb(PLATE_BOUNDARY_COLORS.divergent), name: 'Divergence', desc: 'Rifts et dorsales océaniques' },
    { swatch: rgb(PLATE_BOUNDARY_COLORS.transform), name: 'Coulissement', desc: 'Failles transformantes' },
    { swatch: 'is-plate-sea', name: 'Teinte en mer', desc: `Claire : plaque continentale${GAP}Sombre : océanique` },
    { swatch: 'is-wind', name: 'Flèches', desc: 'Sens et vitesse de déplacement des plaques' },
  ],
};

// Vue Politique : lecture des aplats et liserés (couleurs de political-marks.js et du fond politique)
const POLITICAL_READINGS = [
  { swatch: 'rgb(10,132,255)', name: 'Nation', desc: 'Aplat franc, frontière claire' },
  { swatch: 'repeating-linear-gradient(90deg, rgb(138,146,158) 0 3px, rgb(188,196,208) 3px 5px)', name: 'Tribu', desc: 'Aplat pâle, liseré pointillé' },
  { swatch: 'rgb(94,96,98)', name: 'Terres libres', desc: 'Sans maître, à prendre' },
  { swatch: 'rgb(245,245,247)', name: 'Liseré ivoire', desc: 'Frontière entre deux alliés' },
  { swatch: 'rgb(255,92,84)', name: 'Liseré rouge', desc: 'Frontière avec une nation en guerre contre vous' },
  { swatch: 'repeating-linear-gradient(90deg, rgb(214,216,222) 0 4px, transparent 4px 8px)', name: 'Liseré en tirets', desc: 'Trêve en cours avec vous' },
  { swatch: 'repeating-linear-gradient(45deg, rgb(236,56,48) 0 2px, rgba(10,132,255,0.84) 2px 7px)', name: 'Hachures rouges', desc: 'Nation au statut de traître' },
];

function renderReadingItem(item) {
  if (item.scale) {
    return `
      <div class="legend-scale">
        <span class="legend-scale-bar" style="background:${gradientOf(item.scale)}"></span>
        <span class="legend-scale-ends"><span>${item.ends[0]}</span><span>${item.ends[1]}</span></span>
        <span class="legend-desc">${item.desc}</span>
      </div>`;
  }
  const isClass = item.swatch.startsWith('is-');
  const style = isClass ? '' : ` style="background:${item.swatch}"`;
  return `
    <div class="legend-item">
      <span class="legend-swatch${isClass ? ` ${item.swatch}` : ''}"${style}></span>
      <div class="legend-meta">
        <span class="legend-name">${item.name}</span>
        <span class="legend-desc">${item.desc}</span>
      </div>
    </div>`;
}

const CONTROL_LEGEND_ITEMS = [
  { label: "Attaquer / s'étendre", keys: ['Clic G'] },
  { label: 'Bateau / Diplomatie', keys: ['Clic D'] },
  { label: 'Demi-tour / reprise (bateau, contingent)', keys: ['Clic G'] },
  { label: 'Déplacer la caméra', keys: ['Glisser', 'ZQSD'] },
  { label: 'Zoomer', keys: ['Molette'] },
  { label: 'Ratio offensif (±10%)', keys: ['T', 'Y'] },
  { label: 'Pause / Reprendre', keys: ['Espace'] },
  { label: 'Vitesse (0.5× / 1× / 2×)', keys: ['1', '2', '3'] },
  { label: 'Vue Paysage / Politique / Géographie', keys: ['V'] },
  { label: "Lecture de la géographie (biomes, altitude, climat, vents, plaques)", keys: ['Maj+V'] },
  { label: 'Classement', keys: ['Tab'] },
  { label: 'Centrer / Nouvelle carte', keys: ['C', 'R'] },
  { label: 'Fermer / Menu', keys: ['Échap'] },
];

const TOUCH_LEGEND_ITEMS = [
  { label: "Attaquer / s'étendre", keys: ['Toucher'] },
  { label: 'Bateau, diplomatie, espion', keys: ['Appui long'] },
  { label: 'Arrêter une offensive (sur son chiffre)', keys: ['Appui long'] },
  { label: 'Demi-tour / reprise (bateau, contingent)', keys: ['Toucher'] },
  { label: 'Déplacer la carte', keys: ['Glisser'] },
  { label: 'Zoomer', keys: ['Pincer'] },
];

export function createLegendController(dom, getViewMode = () => 'landscape', getClimateLens = () => 'biomes') {
  let activeTab = 'terrains';

  function renderTerrains() {
    dom.legendList.className = 'legend-list is-terrains';
    if (getViewMode() === 'political') {
      dom.legendList.innerHTML = `<div class="legend-section-title">Lecture de la carte</div>${POLITICAL_READINGS.map(renderReadingItem).join('')}`;
      return;
    }
    const climateView = getViewMode() === 'climate';
    const lens = climateView ? getClimateLens() : null;
    // Atlas : bloc « Lecture de la carte » ; seule la lecture Biomes garde la liste des terrains
    const reading = lens
      ? `<div class="legend-section-title">Lecture de la carte</div>${(LENS_READINGS[lens] || []).map(renderReadingItem).join('')}`
      : '';
    if (lens && lens !== 'biomes') {
      dom.legendList.innerHTML = reading;
      return;
    }
    const terrainTitle = lens ? '<div class="legend-section-title">Terrains</div>' : '';
    dom.legendList.innerHTML = reading + terrainTitle + Object.values(TERRAIN_META)
      .filter((m) => m.inLegend)
      .sort((a, b) => a.legendOrder - b.legendOrder)
      .map(
        (m) => `
        <div class="legend-item">
          <span class="legend-swatch" style="background:${climateView ? `rgb(${getClimateColor(m.id).join(',')})` : m.swatch}"></span>
          <div class="legend-meta">
            <span class="legend-name">${m.legendName || m.name}</span>
            <span class="legend-desc">${m.desc.join(GAP)}</span>
          </div>
        </div>`
      )
      .join('');
  }

  function renderControls() {
    dom.legendList.className = 'legend-list is-controls';
    dom.legendList.innerHTML = (isTouchDevice() ? TOUCH_LEGEND_ITEMS : CONTROL_LEGEND_ITEMS).map(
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

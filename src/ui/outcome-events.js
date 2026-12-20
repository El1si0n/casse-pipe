/**
 * Rôle : Repères datés des statistiques de fin (catégories à icône, filtres, frise d'événements regroupés sous les courbes).
 * Exports : categoryOf, eventIcon, createEventFilters, drawEventLane.
 * Dépendances : aucune (SVG et DOM ; icônes au trait, distinctes des ronds réservés aux pays).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const IVORY = '#f5f5f7';
const RED = '#ff6961';
const CLUSTER_PX = 16;

// Les débarquements restent comptés dans le Bilan mais ne figurent pas sur le graphique (trop nombreux)
const EVENT_CATEGORIES = [
  { id: 'alliance', label: 'Alliances', kinds: ['alliance'], color: IVORY, icon: '<circle cx="8.5" cy="12" r="5" /><circle cx="15.5" cy="12" r="5" />' },
  { id: 'betrayal', label: 'Trahisons', kinds: ['betrayal', 'betrayed'], color: RED, icon: '<path d="M19.5 4.5 L9 15 M19.5 4.5 l-1 4.5 L10.5 17 M6.5 12.5 l5 5 M8 16 l-3.5 3.5" />' },
  { id: 'conquest', label: 'Conquêtes', kinds: ['elimination'], color: IVORY, icon: '<path d="M6 21 V3.5 M6 4.5 h11.5 l-2.5 4 l2.5 4 H6" />' },
  { id: 'defeat', label: 'Défaite', kinds: ['defeat'], color: RED, icon: '<path d="M6.5 6.5 L17.5 17.5 M17.5 6.5 L6.5 17.5" />' },
];

export function categoryOf(kind) {
  return EVENT_CATEGORIES.find((c) => c.kinds.includes(kind)) || null;
}

// Icône en ligne (HTML) pour les pastilles et infobulles
export function eventIcon(cat, size = 12) {
  return `<svg class="stats-ev-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${cat.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cat.icon}</svg>`;
}

// Pastilles de filtre : une par catégorie présente dans la partie, avec la même icône que sur la frise
export function createEventFilters(container, onChange) {
  const enabled = new Set(EVENT_CATEGORIES.map((c) => c.id));

  function render(markers) {
    container.innerHTML = '';
    for (const cat of EVENT_CATEGORIES) {
      const count = markers.filter((m) => cat.kinds.includes(m.kind)).length;
      if (count === 0) continue;
      const on = enabled.has(cat.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `stats-chip${on ? ' is-active' : ''}`;
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      chip.title = on ? 'Masquer ces événements' : 'Afficher ces événements';
      chip.innerHTML = `${eventIcon(cat)}<span>${cat.label}</span><span class="stats-chip-count tabular">${count}</span>`;
      chip.addEventListener('click', () => {
        if (on) enabled.delete(cat.id);
        else enabled.add(cat.id);
        render(markers);
        onChange();
      });
      container.appendChild(chip);
    }
  }

  return {
    render,
    isVisible: (kind) => {
      const cat = categoryOf(kind);
      return Boolean(cat && enabled.has(cat.id));
    },
  };
}

// Regroupe les événements trop proches à l'écran en un seul repère
function clusterMarkers(markers, isVisible, scaleX, t0, t1) {
  const clusters = [];
  const sorted = markers.filter((m) => m.t >= t0 && m.t <= t1 && isVisible(m.kind)).sort((a, b) => a.t - b.t);
  for (const m of sorted) {
    const x = scaleX(m.t);
    const last = clusters[clusters.length - 1];
    if (last && x - last.x0 < CLUSTER_PX) {
      last.markers.push(m);
      last.x = (last.x0 + x) / 2;
    } else {
      clusters.push({ x0: x, x, markers: [m] });
    }
  }
  return clusters;
}

// Frise sous le graphique : libellé à gauche, une icône par repère (avec un chiffre s'ils sont regroupés)
export function drawEventLane(svg, markers, isVisible, scaleX, lane, t0, t1) {
  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', 'stats-lane');
  const cy = (lane.top + lane.bottom) / 2;
  g.innerHTML =
    `<text class="stats-lane-label" x="${lane.x1 - 8}" y="${cy + 3}" text-anchor="end">Événements</text>`;

  const clusters = clusterMarkers(markers, isVisible, scaleX, t0, t1);
  clusters.forEach((c, i) => {
    const cats = new Set(c.markers.map((m) => categoryOf(m.kind)));
    const cat = categoryOf(c.markers[0].kind);
    const color = cats.size === 1 ? cat.color : IVORY;
    const item = document.createElementNS(SVG_NS, 'g');
    item.setAttribute('class', 'stats-ev');
    item.dataset.index = String(i);
    item.innerHTML =
      `<rect class="stats-ev-bg" x="${(c.x - 9).toFixed(1)}" y="${(cy - 9).toFixed(1)}" width="18" height="18" rx="5" />` +
      `<g transform="translate(${(c.x - 6).toFixed(1)},${(cy - 6).toFixed(1)}) scale(0.5)" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${cat.icon}</g>` +
      (c.markers.length > 1 ? `<text class="stats-ev-count" x="${(c.x + 8).toFixed(1)}" y="${(cy - 4).toFixed(1)}">${c.markers.length}</text>` : '');
    g.appendChild(item);
  });
  svg.appendChild(g);
  return clusters;
}

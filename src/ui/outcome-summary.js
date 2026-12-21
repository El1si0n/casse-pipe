/**
 * Rôle : Onglet Bilan des statistiques (chiffres clés, balance des tuiles, colonnes Conquête, Mer et Diplomatie, rappel des paramètres de partie).
 * Exports : renderOutcomeSummary.
 * Dépendances : src/config/factions.js, src/config/map-presets.js, src/core/format.js, src/state/match-rules.js.
 */

import { DIFF_LABELS } from '../config/factions.js';
import { ARCHETYPE_LABELS, MAP_PRESETS } from '../config/map-presets.js';
import { formatClock, formatTroops } from '../core/format.js';
import { listActiveCustomRules } from '../state/match-rules.js';

const NEUTRAL_DOT = '#63636a';

function plural(n, one, many) {
  return `${formatTroops(n)} ${n > 1 ? many : one}`;
}

function formatDuration(seconds) {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m} min` : `${m} min ${String(r).padStart(2, '0')}`;
}

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function dot(color) {
  const d = node('span', 'sum-dot');
  d.style.setProperty('--c', color);
  return d;
}

function buildKpis(r) {
  const band = node('div', 'sum-kpis');
  const kpis = [
    ['Durée', formatClock(r.elapsed), null],
    ['Territoire final', `${r.territoryPct.toFixed(1)}%`, null],
    ['Pic de territoire', `${r.peakPct.toFixed(1)}%`, r.peakPct > 0 ? `atteint à ${formatClock(r.peakAt)}` : null],
    ['Armée maximale', formatTroops(r.peakTroops), null],
  ];
  for (const [label, value, detail] of kpis) {
    const kpi = node('div', 'sum-kpi');
    kpi.append(node('span', 'sum-kpi-k', label), node('span', 'sum-kpi-v tabular', value));
    if (detail) kpi.appendChild(node('span', 'sum-kpi-d', detail));
    band.appendChild(kpi);
  }
  return band;
}

// Balance des tuiles : prises à l'ennemi, terres libres, pertes (barre proportionnelle)
function buildBalance(r) {
  const parts = [
    { label: 'Prises', value: r.tilesConquered, cls: 'is-taken' },
    { label: 'Terres libres', value: r.tilesExpanded, cls: 'is-free' },
    { label: 'Perdues', value: r.tilesLost, cls: 'is-lost' },
  ];
  const total = parts.reduce((a, p) => a + p.value, 0);
  const wrap = node('div', 'sum-balance');
  const bar = node('div', 'sum-balance-bar');
  const legend = node('div', 'sum-balance-legend');
  for (const p of parts) {
    if (total > 0 && p.value > 0) {
      const seg = node('span', `sum-seg ${p.cls}`);
      seg.style.flexGrow = String(p.value);
      bar.appendChild(seg);
    }
    const item = node('span', `sum-legend-item ${p.cls}`);
    item.append(node('span', 'sum-legend-mark'), node('span', 'sum-legend-k', p.label), node('span', 'sum-legend-v tabular', formatTroops(p.value)));
    legend.appendChild(item);
  }
  if (total === 0) bar.classList.add('is-empty');
  wrap.append(bar, legend);
  return wrap;
}

// Une ligne : libellé, valeur (grisée si nulle) et détail facultatif (texte ou noeud)
function row(label, value, { detail = null, empty = false, color = null } = {}) {
  const el = node('div', `sum-row${empty ? ' is-empty' : ''}`);
  const v = node('span', 'sum-row-v tabular');
  if (color) v.appendChild(dot(color));
  v.appendChild(document.createTextNode(value));
  el.append(node('span', 'sum-row-k', label), v);
  if (detail) {
    const d = node('div', 'sum-row-d');
    if (typeof detail === 'string') d.textContent = detail;
    else d.appendChild(detail);
    el.appendChild(d);
  }
  return el;
}

function nationChips(names, rivals) {
  const list = node('div', 'sum-chips');
  for (const name of names) {
    const rival = rivals.find((x) => x.name === name);
    const chip = node('span', 'sum-chip');
    chip.append(dot(rival ? rival.hex : NEUTRAL_DOT), document.createTextNode(name));
    list.appendChild(chip);
  }
  return list;
}

function group(title, rows, lead = null) {
  const g = node('section', 'sum-group');
  g.appendChild(node('h3', 'sum-group-title', title));
  if (lead) g.appendChild(lead);
  for (const r of rows) g.appendChild(r);
  return g;
}

function buildGroups(r) {
  const off = r.biggestOffensive;
  const land = r.biggestLanding;
  const ally = r.longestAlliance;
  const foe = r.worstEnemy;
  const beaten = r.nationsEliminated;
  const groups = node('div', 'sum-groups');
  groups.append(
    group(
      'Conquête',
      [
        row('Nations vaincues', String(beaten.length), { empty: beaten.length === 0, detail: beaten.length ? nationChips(beaten, r.rivals) : null }),
        row('Tribus annexées', String(r.tribesAnnexed), { empty: r.tribesAnnexed === 0 }),
        row('Plus grande offensive', off ? formatTroops(off.troops) : 'Aucune', { empty: !off, detail: off ? `contre ${off.name} à ${formatClock(off.t)}` : null }),
        row('Pire adversaire', foe ? foe.name : 'Aucun', { empty: !foe, color: foe ? foe.hex : null, detail: foe ? `vous a pris ${plural(foe.tiles, 'tuile', 'tuiles')}` : null }),
      ],
      buildBalance(r)
    ),
    group('Mer', [
      row('Débarquements réussis', String(r.landings), { empty: r.landings === 0, detail: r.landingsRepelled > 0 ? plural(r.landingsRepelled, 'repoussé', 'repoussés') : null }),
      row('Débarquement majeur', land ? formatTroops(land.troops) : 'Aucun', { empty: !land, detail: land ? `${land.name ? `chez ${land.name}` : 'sur une côte libre'}, ${plural(land.tiles, 'tuile', 'tuiles')}` : null }),
    ]),
    group('Diplomatie', [
      row('Alliances conclues', String(r.alliancesSigned), { empty: r.alliancesSigned === 0 }),
      row('Plus longue alliance', ally ? formatDuration(ally.seconds) : 'Aucune', { empty: !ally, detail: ally ? `avec ${ally.name}` : null }),
      row('Trahisons commises', String(r.betrayalsCommitted), { empty: r.betrayalsCommitted === 0 }),
      row('Trahisons subies', String(r.betrayalsSuffered), { empty: r.betrayalsSuffered === 0 }),
      row('Contingents envoyés', String(r.contingentsSent), { empty: r.contingentsSent === 0, detail: r.contingentsSent > 0 ? `${formatTroops(r.troopsSent)} troupes au total` : null }),
    ])
  );
  return groups;
}

// Carte, taille, niveau d'IA, puis les seuls paramètres qui s'écartent de la partie classique
function buildSettings({ archetype, sizeKey, difficulty, rules }) {
  const block = group('Paramètres de partie', []);
  const list = node('div', 'sum-settings');
  const preset = MAP_PRESETS[sizeKey] || MAP_PRESETS.standard;
  const entries = [
    { label: 'Géographie', value: ARCHETYPE_LABELS[archetype] || ARCHETYPE_LABELS.continents },
    { label: 'Taille', value: preset.label },
    { label: 'IA', value: DIFF_LABELS[difficulty] || DIFF_LABELS.normal },
    ...listActiveCustomRules(rules),
  ];
  for (const { label, value } of entries) list.appendChild(row(label, value));
  block.appendChild(list);
  return block;
}

export function renderOutcomeSummary(container, report) {
  container.innerHTML = '';
  container.append(buildKpis(report), buildGroups(report), buildSettings(report.settings));
}

/**
 * Rôle : Graphique des statistiques de fin (axes gradués, séries activables et surlignables, infobulle au survol, frise d'événements survolable).
 * Exports : createOutcomeChart.
 * Dépendances : src/core/format.js, src/ui/outcome-events.js, src/ui/sliding-pill.js.
 */

import { formatClock, formatTroops } from '../core/format.js';
import { categoryOf, createEventFilters, drawEventLane, eventIcon } from './outcome-events.js';
import { attachSlidingPill } from './sliding-pill.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PAD = { left: 72, right: 14, top: 12, bottom: 62 };
const PLAYER_COLOR = '#f5f5f7';
const DEFAULT_RIVALS = 3;
const TIME_STEPS = [15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600];

function el(name, attrs, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (text != null) node.textContent = text;
  return node;
}

function niceStep(raw) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-6))));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

// Bornes d'existence d'une série : première et dernière présence sur la carte
function lifespan(tiles) {
  let first = -1;
  let last = -1;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] > 0) {
      if (first === -1) first = i;
      last = i;
    }
  }
  return { first, last, dead: last >= 0 && last < tiles.length - 1 };
}

export function createOutcomeChart({ host, svg, tooltip, seriesList, eventFilters, modeTabs }) {
  let report = null;
  let mode = 'tiles';
  let series = [];
  let highlighted = null;
  let geom = null;
  let clusters = [];
  const filters = createEventFilters(eventFilters, () => render());
  const modePill = attachSlidingPill(modeTabs[0].parentElement, { itemSelector: '.win-seg-btn', pillClass: 'win-pill' });

  function valueOf(s, i) {
    const v = mode === 'troops' ? s.troops[i] : s.tiles[i];
    return mode === 'troops' ? v : (v / report.totalLand) * 100;
  }

  function formatValue(v) {
    return mode === 'troops' ? formatTroops(v) : `${v.toFixed(1)}%`;
  }

  // Au rafraîchissement, chaque courbe garde son état affiché ou masqué (repérée par son pays : son titre change)
  function buildSeries(previous = null) {
    const wasVisible = (entityId, fallback) => (previous && previous.has(entityId) ? previous.get(entityId) : fallback);
    const rivals = report.rivals.map((r, i) => ({ ...r, id: `r${i}`, entityId: r.id, color: r.hex, visible: wasVisible(r.id, !previous && i < DEFAULT_RIVALS) }));
    series = [{ ...report.player, id: 'player', color: PLAYER_COLOR, visible: true, isPlayer: true }, ...rivals];
    for (const s of series) s.life = lifespan(s.tiles);
  }

  function renderSeriesList() {
    seriesList.innerHTML = '';
    const last = report.times.length - 1;
    for (const s of series) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `stats-series-row${s.visible ? ' is-on' : ''}${s.isPlayer ? ' is-player' : ''}`;
      row.setAttribute('aria-pressed', s.visible ? 'true' : 'false');
      row.title = s.visible ? 'Masquer la courbe' : 'Afficher la courbe';
      const dot = document.createElement('span');
      dot.className = 'stats-series-dot';
      dot.style.setProperty('--c', s.color);
      const name = document.createElement('span');
      name.className = 'stats-series-name';
      name.textContent = s.name;
      const val = document.createElement('span');
      val.className = 'stats-series-val tabular';
      val.textContent = s.life.dead ? `chute ${formatClock(report.times[s.life.last + 1])}` : formatValue(valueOf(s, last));
      row.append(dot, name, val);
      row.addEventListener('click', () => {
        s.visible = !s.visible;
        renderSeriesList();
        render();
      });
      row.addEventListener('pointerenter', () => setHighlight(s.visible ? s.id : null));
      row.addEventListener('pointerleave', () => setHighlight(null));
      seriesList.appendChild(row);
    }
  }

  function setHighlight(id) {
    highlighted = id;
    svg.classList.toggle('has-highlight', Boolean(id));
    svg.querySelectorAll('.stats-line').forEach((p) => p.classList.toggle('is-focus', p.dataset.id === id));
  }

  function render() {
    svg.innerHTML = '';
    hideTooltip();
    const W = host.clientWidth;
    const H = host.clientHeight;
    const times = report ? report.times : [];
    if (!report || W < 50 || H < 80) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (times.length < 2) {
      svg.appendChild(el('text', { x: W / 2, y: H / 2, class: 'stats-empty', 'text-anchor': 'middle' }, 'Partie trop courte pour tracer une courbe'));
      return;
    }

    const visible = series.filter((s) => s.visible);
    let maxV = 0;
    for (const s of visible) for (let i = 0; i < times.length; i++) maxV = Math.max(maxV, valueOf(s, i));
    const step = niceStep(Math.max(maxV, mode === 'troops' ? 100 : 1) / 4);
    const top = Math.max(step, Math.ceil(maxV / step) * step);
    const t0 = times[0];
    const t1 = Math.max(t0 + 1, times[times.length - 1]);
    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;
    const baseY = PAD.top + plotH;
    const scaleX = (t) => PAD.left + ((t - t0) / (t1 - t0)) * plotW;
    const scaleY = (v) => PAD.top + plotH - (v / top) * plotH;
    geom = { scaleX, scaleY, t0, t1, plotW, baseY };

    for (let v = 0; v <= top + step * 0.01; v += step) {
      const y = scaleY(v);
      svg.appendChild(el('line', { x1: PAD.left, x2: W - PAD.right, y1: y, y2: y, class: v === 0 ? 'stats-axis' : 'stats-grid' }));
      svg.appendChild(el('text', { x: PAD.left - 8, y: y + 3.5, class: 'stats-tick', 'text-anchor': 'end' }, mode === 'troops' ? formatTroops(v) : `${Math.round(v)}%`));
    }
    const span = t1 - t0;
    const tStep = TIME_STEPS.find((s) => span / s <= Math.max(2, Math.floor(plotW / 90))) || 3600;
    for (let t = Math.ceil(t0 / tStep) * tStep; t <= t1; t += tStep) {
      svg.appendChild(el('text', { x: scaleX(t), y: H - 6, class: 'stats-tick', 'text-anchor': 'middle' }, formatClock(t)));
    }

    for (let k = visible.length - 1; k >= 0; k--) drawSeries(visible[k], scaleX, scaleY, baseY);
    const lane = { x1: PAD.left, x2: W - PAD.right, top: baseY + 10, bottom: baseY + 34 };
    geom.lane = lane;
    clusters = drawEventLane(svg, report.markers, filters.isVisible, scaleX, lane, t0, t1);
    svg.appendChild(el('line', { x1: 0, x2: 0, y1: PAD.top, y2: baseY, class: 'stats-cursor is-hidden' }));
    if (highlighted) setHighlight(highlighted);
  }

  function drawSeries(s, scaleX, scaleY, baseY) {
    const { first, last, dead } = s.life;
    if (first < 0) return;
    const times = report.times;
    const end = dead ? last : times.length - 1;
    let d = '';
    for (let i = first; i <= end; i++) d += `${i === first ? 'M' : 'L'}${scaleX(times[i]).toFixed(1)},${scaleY(valueOf(s, i)).toFixed(1)}`;
    if (s.isPlayer) {
      const area = `${d}L${scaleX(times[end]).toFixed(1)},${baseY}L${scaleX(times[first]).toFixed(1)},${baseY}Z`;
      svg.appendChild(el('path', { d: area, class: 'stats-area' }));
    }
    svg.appendChild(el('path', { d, class: `stats-line${s.isPlayer ? ' is-player' : ''}`, stroke: s.color, 'data-id': s.id }));
    if (dead) {
      const x = scaleX(times[end]);
      const y = scaleY(valueOf(s, end));
      svg.appendChild(el('path', { d: `M${x - 3},${y - 3}L${x + 3},${y + 3}M${x + 3},${y - 3}L${x - 3},${y + 3}`, class: 'stats-death', stroke: s.color }));
    }
  }

  function hideTooltip() {
    tooltip.classList.add('is-hidden');
    const cursor = svg.querySelector('.stats-cursor');
    if (cursor) cursor.classList.add('is-hidden');
    svg.querySelectorAll('.stats-probe').forEach((n) => n.remove());
    svg.querySelectorAll('.stats-ev.is-hover').forEach((n) => n.classList.remove('is-hover'));
  }

  function moveCursor(x) {
    const cursor = svg.querySelector('.stats-cursor');
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    cursor.classList.remove('is-hidden');
  }

  function placeTooltip(px, top, box) {
    tooltip.classList.remove('is-hidden');
    const tw = tooltip.offsetWidth;
    const left = px + 16 + tw > box.width ? px - 16 - tw : px + 16;
    tooltip.style.left = `${Math.max(0, left)}px`;
    tooltip.style.top = `${Math.max(0, top)}px`;
  }

  function eventRow(m) {
    return `<div class="stats-tip-event">${eventIcon(categoryOf(m.kind))}<span class="stats-tip-ev-time tabular">${formatClock(m.t)}</span><span>${m.label}</span></div>`;
  }

  // Survol de la frise : le repère le plus proche s'éclaire, la ligne verticale remonte dans le graphique
  function hoverLane(px, box) {
    let best = -1;
    for (let i = 0; i < clusters.length; i++) {
      const d = Math.abs(clusters[i].x - px);
      if (d <= 11 && (best < 0 || d < Math.abs(clusters[best].x - px))) best = i;
    }
    hideTooltip();
    if (best < 0) return;
    const c = clusters[best];
    const item = svg.querySelector(`.stats-ev[data-index="${best}"]`);
    if (item) item.classList.add('is-hover');
    moveCursor(c.x);
    tooltip.innerHTML = c.markers.map(eventRow).join('');
    tooltip.classList.remove('is-hidden');
    placeTooltip(c.x, geom.lane.top - 10 - tooltip.offsetHeight, box);
  }

  function nearestIndex(t) {
    const times = report.times;
    let best = 0;
    for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i;
    return best;
  }

  function onPointerMove(e) {
    if (!geom || report.times.length < 2) return;
    const box = host.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    if (px < PAD.left - 4 || px > box.width - PAD.right + 4) {
      hideTooltip();
      return;
    }
    if (py > geom.baseY + 4) {
      hoverLane(px, box);
      return;
    }
    svg.querySelectorAll('.stats-ev.is-hover').forEach((n) => n.classList.remove('is-hover'));
    const t = geom.t0 + ((px - PAD.left) / geom.plotW) * (geom.t1 - geom.t0);
    const idx = nearestIndex(t);
    const at = report.times[idx];
    const x = geom.scaleX(at);
    moveCursor(x);
    svg.querySelectorAll('.stats-probe').forEach((n) => n.remove());

    const rows = [];
    for (const s of series) {
      if (!s.visible || idx < s.life.first || (s.life.dead && idx > s.life.last)) continue;
      const v = valueOf(s, idx);
      rows.push({ s, v });
      svg.appendChild(el('circle', { cx: x, cy: geom.scaleY(v), r: s.isPlayer ? 3.6 : 3, fill: s.color, class: 'stats-probe' }));
    }
    rows.sort((a, b) => b.v - a.v);

    const tolerance = Math.max(report.times[1] - report.times[0], (geom.t1 - geom.t0) * 0.012);
    const events = report.markers.filter((m) => filters.isVisible(m.kind) && Math.abs(m.t - at) <= tolerance);

    let html = `<div class="stats-tip-time tabular">${formatClock(at)}</div>`;
    for (const { s, v } of rows) {
      html += `<div class="stats-tip-row${s.isPlayer ? ' is-player' : ''}"><span class="stats-series-dot" style="--c:${s.color}"></span><span class="stats-tip-name">${s.name}</span><span class="stats-tip-val tabular">${formatValue(v)}</span></div>`;
    }
    for (const m of events) html += eventRow(m);
    tooltip.innerHTML = html;
    placeTooltip(px, PAD.top, box);
  }

  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerdown', onPointerMove); // au doigt : un appui suffit, sans glisser
  host.addEventListener('pointerleave', hideTooltip);
  // Un seul rendu par image, même pendant l'animation d'agrandissement de la fenêtre
  let frame = 0;
  new ResizeObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      render();
    });
  }).observe(host);

  function setMode(next, instant = false) {
    mode = next === 'troops' ? 'troops' : 'tiles';
    modeTabs.forEach((tab) => {
      const active = tab.dataset.series === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    modePill.sync(instant);
    if (!report) return;
    renderSeriesList();
    render();
  }

  modeTabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.series)));

  return {
    setReport(next, { keepView = false } = {}) {
      const previous = keepView ? new Map(series.filter((s) => !s.isPlayer).map((s) => [s.entityId, s.visible])) : null;
      report = next;
      highlighted = null;
      buildSeries(previous);
      filters.render(report.markers);
      setMode(keepView ? mode : 'tiles', true);
    },
    refresh: render,
  };
}

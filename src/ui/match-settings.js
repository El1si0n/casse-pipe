/**
 * Rôle : Fenêtre flottante Paramètres de l'écran titre, ouverte au-dessus du dock (onglet Modes, puis 3 onglets de réglages à rubriques titrées, réinitialisation, pastille des réglages modifiés).
 * Exports : initMatchSettings.
 * Dépendances : src/config/match-rules.js, src/config/factions.js (effectifs automatiques), src/state/match-rules.js, src/ui/floating-window.js, src/ui/mode-picker.js, src/ui/sliding-pill.js.
 */

import { computeFactionCounts } from '../config/factions.js';
import { RULE_GROUPS } from '../config/match-rules.js';
import { countCustomRules, defaultRules, normalizeRules } from '../state/match-rules.js';
import { createFloatingWindow } from './floating-window.js';
import { createModePicker } from './mode-picker.js';
import { attachSlidingPill } from './sliding-pill.js';

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (tag === 'button') n.type = 'button';
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

// onChange(previous) : appelé après chaque modification avec les anciens réglages, app.config.rules étant déjà à jour
export function initMatchSettings({ dom, app, onChange }) {
  const openBtn = dom.btnMatchSettings;
  const syncers = [];

  function commit(patch) {
    const previous = app.config.rules;
    app.config.rules = normalizeRules({ ...previous, ...patch });
    onChange(previous);
    sync();
  }

  function autoCount(key) {
    const counts = computeFactionCounts(app.config.size);
    return key === 'nations' ? counts.nations : counts.bots;
  }

  function buildRow(rule) {
    const row = node('div', 'rule-row');
    const head = node('div', 'rule-head');
    const label = node('span', 'rule-label', rule.label);
    label.id = `rule-${rule.key}`;
    head.appendChild(label);
    if (rule.note) head.appendChild(node('span', 'rule-note', rule.note));
    row.appendChild(head);
    return { row, labelId: label.id };
  }

  function buildChoice(rule) {
    const { row, labelId } = buildRow(rule);
    const group = node('div', 'win-seg');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', labelId);
    const buttons = rule.options.map((option) => {
      const btn = node('button', 'win-seg-btn', option.label);
      btn.setAttribute('role', 'radio');
      btn.addEventListener('click', () => commit({ [rule.key]: option.value }));
      group.appendChild(btn);
      return btn;
    });
    row.appendChild(group);
    const pill = attachSlidingPill(group, { itemSelector: '.win-seg-btn', pillClass: 'win-pill' });
    syncers.push((rules) => {
      buttons.forEach((btn, i) => {
        const active = rule.options[i].value === rules[rule.key];
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
      });
      pill.sync();
      const inert = Boolean(rule.inertWhen) && rules[rule.inertWhen.key] === rule.inertWhen.value;
      row.classList.toggle('is-inert', inert);
      row.inert = inert;
    });
    return row;
  }

  function buildCount(rule) {
    const { row, labelId } = buildRow(rule);
    const value = node('span', 'rule-value tabular');
    const line = node('div', 'rule-count');
    const slider = node('input', 'apple-slider rule-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = String(rule.max);
    slider.step = String(rule.step);
    slider.setAttribute('aria-labelledby', labelId);
    slider.addEventListener('input', () => commit({ [rule.key]: Number(slider.value) }));
    const autoTrack = node('div', 'win-seg');
    const auto = node('button', 'win-seg-btn', 'Auto');
    auto.title = 'Selon la taille de la carte';
    auto.addEventListener('click', () => commit({ [rule.key]: 'auto' }));
    autoTrack.appendChild(auto);
    line.append(slider, value, autoTrack);
    row.appendChild(line);
    syncers.push((rules) => {
      const isAuto = rules[rule.key] === 'auto';
      const count = isAuto ? autoCount(rule.key) : rules[rule.key];
      value.textContent = String(count);
      slider.value = String(count);
      auto.classList.toggle('is-active', isAuto);
      auto.setAttribute('aria-pressed', String(isAuto));
    });
    return row;
  }

  function buildSection(section) {
    const block = node('section', 'rule-section');
    block.setAttribute('aria-label', section.label);
    block.appendChild(node('h3', 'rule-section-title', section.label));
    for (const rule of section.rules) block.appendChild(rule.kind === 'count' ? buildCount(rule) : buildChoice(rule));
    return block;
  }

  const modePicker = createModePicker({ getRules: () => app.config.rules, apply: commit });
  syncers.push(modePicker.sync);

  function buildPane({ id, label, content }) {
    const tab = node('button', 'win-tab', label);
    tab.setAttribute('role', 'tab');
    const pane = node('div', 'win-pane settings-pane');
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-label', label);
    pane.append(...content);
    tab.addEventListener('click', () => showPane(id));
    dom.settingsTabs.appendChild(tab);
    dom.settingsBody.appendChild(pane);
    return { id, tab, pane };
  }

  const panes = [
    { id: 'modes', label: 'Modes', content: modePicker.sections },
    ...RULE_GROUPS.map(({ id, label, sections }) => ({ id, label, content: sections.map(buildSection) })),
  ].map(buildPane);
  const tabPill = attachSlidingPill(dom.settingsTabs, { itemSelector: '.win-tab', pillClass: 'win-pill' });
  const settingsWindow = createFloatingWindow({
    el: dom.settingsWindow,
    dragHandle: dom.settingsHead,
    resizeHandle: dom.settingsResize,
    maximizeBtn: dom.btnSettingsMax,
    closeBtn: dom.btnSettingsClose,
    anchor: { el: dom.atlasDock, align: 'end', gap: 16 },
    size: { w: 660, h: 540 },
    onClose: () => markOpen(false),
  });

  function showPane(id) {
    for (const p of panes) {
      const active = p.id === id;
      p.tab.classList.toggle('is-active', active);
      p.tab.setAttribute('aria-selected', String(active));
      p.pane.classList.toggle('is-hidden', !active);
    }
    tabPill.sync();
  }

  function sync() {
    const custom = countCustomRules(app.config.rules);
    for (const update of syncers) update(app.config.rules);
    dom.matchSettingsBadge.replaceChildren(node('span', 'settings-badge-n', custom > 0 ? String(custom) : ''));
    dom.matchSettingsBadge.classList.toggle('is-hidden', custom === 0);
    openBtn.title = custom > 0 ? `Paramètres de partie, ${custom} modifié${custom > 1 ? 's' : ''}` : 'Paramètres de partie';
    dom.btnSettingsReset.disabled = custom === 0;
  }

  function markOpen(open) {
    openBtn.classList.toggle('is-active', open);
    openBtn.setAttribute('aria-expanded', String(open));
  }

  dom.btnSettingsReset.addEventListener('click', () => commit(defaultRules()));
  openBtn.addEventListener('click', () => {
    settingsWindow.toggle();
    markOpen(settingsWindow.isOpen());
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsWindow.isOpen()) settingsWindow.close();
  });

  showPane('modes');
  sync();
  return { sync, close: settingsWindow.close };
}

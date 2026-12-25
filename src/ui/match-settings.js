/**
 * Rôle : Fenêtre flottante Paramètres de l'écran titre, ouverte au-dessus du dock (onglet Modes précédé du nom du joueur, puis 3 onglets de réglages à rubriques titrées ; réglages modifiés marqués d'un point qui rend la valeur d'origine).
 * Exports : initMatchSettings.
 * Dépendances : src/config/match-rules.js, src/config/factions.js (effectifs automatiques), src/config/network.js (longueur du nom), src/state/match-rules.js, src/ui/floating-window.js, src/ui/mode-picker.js, src/ui/sliding-pill.js.
 */

import { computeFactionCounts } from '../config/factions.js';
import { RULE_GROUPS } from '../config/match-rules.js';
import { PLAYER_NAME_MAX } from '../config/network.js';
import { countCustomRules, defaultRules, describeRule, isCustomRule, normalizeRules, whyInert } from '../state/match-rules.js';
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

// onChange(previous) : appelé après chaque modification avec les anciens réglages, app.config.rules étant déjà à jour ; onRename(texte) : nom saisi, à nettoyer
export function initMatchSettings({ dom, app, onChange, onRename }) {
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
    const line = node('div', 'rule-title');
    line.append(label);
    const note = node('span', 'rule-note', rule.note);
    head.append(line, note);
    row.appendChild(head);
    return { row, line, note, labelId: label.id };
  }

  // Réglage modifié : un point, au survol le mot « Rétablir » ; un clic rend la valeur d'origine
  function buildReset(rule) {
    const btn = node('button', 'rule-reset');
    btn.append(node('span', 'rule-reset-label', 'Rétablir'));
    const original = describeRule(rule, rule.def);
    btn.title = `Modifié. Remettre la valeur d’origine : ${original}`;
    btn.setAttribute('aria-label', `${rule.label} modifié, remettre la valeur d’origine : ${original}`);
    btn.addEventListener('click', () => commit({ [rule.key]: rule.def }));
    return btn;
  }

  // Ligne d'un réglage : point s'il est modifié, commande éteinte et raison affichée s'il est sans effet
  function buildRuleRow(rule) {
    const { row, line, note, labelId } = buildRow(rule);
    const control = rule.kind === 'count' ? buildCount(rule, labelId) : buildChoice(rule, labelId);
    row.appendChild(control);
    const reset = buildReset(rule);
    line.append(reset);
    syncers.push((rules) => {
      const why = whyInert(rules, rule);
      note.textContent = why || (rule.notes?.[rules[rule.key]] ?? rule.note ?? '');
      note.hidden = !note.textContent;
      row.classList.toggle('is-inert', why !== '');
      control.inert = why !== '';
      reset.hidden = !isCustomRule(rules, rule);
    });
    return row;
  }

  function buildChoice(rule, labelId) {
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
    const pill = attachSlidingPill(group, { itemSelector: '.win-seg-btn', pillClass: 'win-pill' });
    syncers.push((rules) => {
      buttons.forEach((btn, i) => {
        const active = rule.options[i].value === rules[rule.key];
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
      });
      pill.sync();
    });
    return group;
  }

  function buildCount(rule, labelId) {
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
    syncers.push((rules) => {
      const isAuto = rules[rule.key] === 'auto';
      const count = isAuto ? autoCount(rule.key) : rules[rule.key];
      value.textContent = String(count);
      slider.value = String(count);
      auto.classList.toggle('is-active', isAuto);
      auto.setAttribute('aria-pressed', String(isAuto));
    });
    return line;
  }

  function buildSection(section) {
    const block = node('section', 'rule-section');
    block.setAttribute('aria-label', section.label);
    block.appendChild(node('h3', 'rule-section-title', section.label));
    for (const rule of section.rules) block.appendChild(buildRuleRow(rule));
    return block;
  }

  // Nom du joueur : à lui, pas à la partie ; il reste modifiable chez l'invité d'un salon (.is-own)
  function buildPlayerSection() {
    const { row, labelId } = buildRow({ key: 'player-name', label: 'Votre nom', note: 'Sur la carte, au classement et au salon' });
    row.classList.add('is-own');
    const input = node('input', 'mode-input rule-name');
    input.type = 'text';
    input.maxLength = PLAYER_NAME_MAX;
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.placeholder = 'Vous';
    input.setAttribute('aria-labelledby', labelId);
    input.addEventListener('change', () => onRename(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
    row.appendChild(input);
    syncers.push(() => {
      input.value = app.playerName;
    });
    const block = node('section', 'rule-section');
    block.setAttribute('aria-label', 'Joueur');
    block.append(node('h3', 'rule-section-title', 'Joueur'), row);
    return { block, input };
  }

  const player = buildPlayerSection();
  const modePicker = createModePicker({ getRules: () => app.config.rules, apply: commit });
  syncers.push(modePicker.sync);

  function buildPane({ id, label, content, rules = [] }) {
    const tab = node('button', 'win-tab', label);
    tab.setAttribute('role', 'tab');
    const pane = node('div', 'win-pane settings-pane');
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-label', label);
    pane.append(...content);
    tab.addEventListener('click', () => showPane(id));
    dom.settingsTabs.appendChild(tab);
    dom.settingsBody.appendChild(pane);
    syncers.push((current) => {
      const custom = rules.filter((rule) => isCustomRule(current, rule)).length;
      tab.classList.toggle('has-custom', custom > 0);
      tab.title = custom > 0 ? `${custom} réglage${custom > 1 ? 's' : ''} modifié${custom > 1 ? 's' : ''}` : '';
    });
    return { id, tab, pane };
  }

  const panes = [
    { id: 'modes', label: 'Modes', content: [player.block, ...modePicker.sections] },
    ...RULE_GROUPS.map(({ id, label, sections }) => ({
      id, label, content: sections.map(buildSection), rules: sections.flatMap((section) => section.rules),
    })),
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

  // Quitter le champ valide le nom, sans attendre que le navigateur s'aperçoive que la fenêtre a disparu
  function close() {
    player.input.blur();
    settingsWindow.close();
  }

  showPane('modes');
  sync();
  return { sync, close };
}

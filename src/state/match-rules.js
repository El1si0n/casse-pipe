/**
 * Rôle : Validation d'un jeu de paramètres de partie (valeurs mémorisées ou reçues), défauts, réglages modifiés et réglages propres à la carte.
 * Exports : defaultRules, normalizeRules, hasRules, isModeOn, withoutRules, countCustomRules, listActiveCustomRules, pickMapRules, shapesSameMap, hidesStartMap.
 * Dépendances : src/config/match-rules.js.
 */

import { MAP_RULE_KEYS, MATCH_RULES } from '../config/match-rules.js';

export function defaultRules() {
  const rules = {};
  for (const rule of MATCH_RULES) rules[rule.key] = rule.def;
  return rules;
}

function admit(rule, value) {
  if (rule.kind === 'choice') return rule.options.some((o) => o.value === value) ? value : rule.def;
  if (typeof value !== 'number' || !Number.isFinite(value)) return rule.def;
  return Math.max(0, Math.min(rule.max, Math.round(value)));
}

/** Copie complète et valide : clés inconnues ignorées, valeurs refusées ramenées au défaut. */
export function normalizeRules(source) {
  const from = source && typeof source === 'object' ? source : {};
  const rules = {};
  for (const rule of MATCH_RULES) rules[rule.key] = admit(rule, from[rule.key]);
  // Brouillard mémorisé par une version d'avant ces deux valeurs : son mode va avec la vieille carte
  if (rules.fog && !['relief', 'contour'].includes(from.startMap)) rules.startMap = 'contour';
  // Sans aucun adversaire, la partie serait gagnée à la première tuile prise
  if (rules.nations === 0 && rules.tribes === 0) rules.nations = 1;
  return rules;
}

/** Tous les réglages de patch sont-ils en place ? */
export function hasRules(rules, patch) {
  return Object.keys(patch).every((key) => rules[key] === patch[key]);
}

/** Mode proposé (config/game-modes.js) actif dans ces réglages. */
export function isModeOn(rules, mode) {
  if (!mode.isLoose) return hasRules(rules, mode.rules);
  const defaults = defaultRules();
  return Object.keys(mode.rules).every((key) => rules[key] !== defaults[key]);
}

/** Réglages de patch ramenés à la partie classique, les autres intacts. */
export function withoutRules(rules, patch) {
  const defaults = defaultRules();
  const next = { ...rules };
  for (const key of Object.keys(patch)) next[key] = defaults[key];
  return next;
}

export function countCustomRules(rules) {
  return MATCH_RULES.filter((rule) => rules[rule.key] !== rule.def).length;
}

/** Réglages modifiés qui ont vraiment joué (sans ceux qu'un autre réglage rend sans effet) : [{ label, value }]. */
export function listActiveCustomRules(rules) {
  const list = [];
  for (const rule of MATCH_RULES) {
    const value = rules[rule.key];
    const inert = rule.inertWhen && rules[rule.inertWhen.key] === rule.inertWhen.value;
    if (inert || value === rule.def) continue;
    const option = rule.kind === 'choice' ? rule.options.find((o) => o.value === value) : null;
    list.push({ label: rule.label, value: option ? option.label : String(value) });
  }
  return list;
}

/** Avant que la capitale soit posée, menu compris, le monde ne se montre-t-il qu'en vieille carte ? */
export function hidesStartMap(rules) {
  return rules.startMap === 'contour';
}

/** Réglages transmis au générateur de carte. */
export function pickMapRules(rules) {
  const picked = {};
  for (const key of MAP_RULE_KEYS) picked[key] = rules[key];
  return picked;
}

export function shapesSameMap(a, b) {
  return MAP_RULE_KEYS.every((key) => a[key] === b[key]);
}

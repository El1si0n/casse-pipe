/**
 * Rôle : Validation d'un jeu de paramètres de partie (valeurs mémorisées ou reçues), défauts, réglages modifiés et réglages propres à la carte.
 * Exports : defaultRules, normalizeRules, countCustomRules, listActiveCustomRules, pickMapRules, shapesSameMap.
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
  // Sans aucun adversaire, la partie serait gagnée à la première tuile prise
  if (rules.nations === 0 && rules.tribes === 0) rules.nations = 1;
  return rules;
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

/** Réglages transmis au générateur de carte. */
export function pickMapRules(rules) {
  const picked = {};
  for (const key of MAP_RULE_KEYS) picked[key] = rules[key];
  return picked;
}

export function shapesSameMap(a, b) {
  return MAP_RULE_KEYS.every((key) => a[key] === b[key]);
}

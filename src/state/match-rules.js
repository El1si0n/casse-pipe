/**
 * Rôle : Validation d'un jeu de paramètres de partie (valeurs mémorisées ou reçues), défauts, réglages modifiés et réglages propres à la carte.
 * Exports : defaultRules, normalizeRules, hasRules, isModeOn, withoutRules, whyInert, describeRule, isCustomRule, countCustomRules, listActiveCustomRules, pickMapRules, shapesSameMap, hidesStartMap.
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
  const from = source && typeof source === 'object' ? { ...source } : {};
  // Réglages mémorisés avant leur fusion : l'interdiction est devenue la première valeur du nombre
  if (from.alliances === false) from.alliesMax = 0;
  if (from.landings === false) from.shipsMax = 0;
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
  return Object.keys(mode.rules).every((key) => {
    const accepted = mode.accepts?.[key];
    return rules[key] === mode.rules[key] || accepted === 'any' || Boolean(accepted?.includes(rules[key]));
  });
}

/** Réglages de patch ramenés à la partie classique, les autres intacts. */
export function withoutRules(rules, patch) {
  const defaults = defaultRules();
  const next = { ...rules };
  for (const key of Object.keys(patch)) next[key] = defaults[key];
  return next;
}

/** Raison pour laquelle un autre réglage prive celui-ci de tout effet, '' s'il agit. */
export function whyInert(rules, rule) {
  return rule.inertWhen?.find((condition) => condition.in.includes(rules[condition.key]))?.why ?? '';
}

/** Libellé d'une valeur de ce réglage. */
export function describeRule(rule, value) {
  if (rule.kind === 'choice') return rule.options.find((o) => o.value === value)?.label ?? '';
  return value === 'auto' ? 'Auto' : String(value);
}

export function isCustomRule(rules, rule) {
  return rules[rule.key] !== rule.def;
}

export function countCustomRules(rules) {
  return MATCH_RULES.filter((rule) => isCustomRule(rules, rule)).length;
}

/** Réglages modifiés qui jouent vraiment (sans ceux qu'un autre réglage rend sans effet) : [{ label, value }]. */
export function listActiveCustomRules(rules) {
  return MATCH_RULES
    .filter((rule) => isCustomRule(rules, rule) && !whyInert(rules, rule))
    .map((rule) => ({ label: rule.label, value: describeRule(rule, rules[rule.key]) }));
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

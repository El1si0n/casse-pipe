/**
 * Rôle : Conteneur du renseignement : rapports datés sur les effectifs étrangers et factions qui se touchent.
 * Exports : createIntelState, fileReport, reportedError, areBordering, noteBorder, clearEntityIntel, pruneReports.
 * Dépendances : src/config/intel.js.
 */

import { INTEL_ERROR, INTEL_FRESH, INTEL_LIFE } from '../config/intel.js';

export function createIntelState() {
  return {
    reports: new Map(), // observateur → cible : { targetId, observerId, error, at }
    borders: new Set(), // paires de factions qui se touchent, dernier relevé complet
    draft: new Set(), // relevé en cours
    scanRow: 0,
    salt: null, // tiré de la graine au premier usage : l'erreur ne consomme jamais le hasard de la partie
  };
}

const pairId = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);

/** Écart permis par le dernier rapport de l'observateur sur la cible, vieillissement compris. */
export function reportedError(intel, observerId, targetId, now) {
  const report = intel.reports.get(observerId * 65536 + targetId);
  if (!report) return INTEL_ERROR.far;
  const age = Math.min(1, Math.max(0, now - report.at - INTEL_FRESH) / (INTEL_LIFE - INTEL_FRESH));
  return report.error + (INTEL_ERROR.far - report.error) * age;
}

/** Range un rapport, sauf si l'observateur en sait déjà davantage. */
export function fileReport(intel, observerId, targetId, error, now) {
  if (observerId === targetId || reportedError(intel, observerId, targetId, now) < error) return;
  intel.reports.set(observerId * 65536 + targetId, { observerId, targetId, error, at: now });
}

export function pruneReports(intel, now) {
  for (const [key, report] of intel.reports) {
    if (now - report.at >= INTEL_LIFE) intel.reports.delete(key);
  }
}

export function noteBorder(set, idA, idB) {
  set.add(pairId(idA, idB));
}

export function areBordering(intel, idA, idB) {
  return intel.borders.has(pairId(idA, idB));
}

export function clearEntityIntel(intel, entityId) {
  for (const [key, report] of intel.reports) {
    if (report.observerId === entityId || report.targetId === entityId) intel.reports.delete(key);
  }
}

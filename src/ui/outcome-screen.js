/**
 * Rôle : Écran de fin sobre (titre, résumé, actions, graine copiable), état app.outcomeOpen et fenêtre de statistiques sur données figées, actualisables à la demande. Rouvert depuis le menu en partie.
 * Exports : createOutcomeScreen.
 * Dépendances : src/core/format.js, src/ui/floating-window.js, src/ui/sliding-pill.js, src/ui/outcome-chart.js, src/ui/outcome-summary.js, src/ui/wordmark.js.
 */

import { formatClock, GAP } from '../core/format.js';
import { createFloatingWindow } from './floating-window.js';
import { createOutcomeChart } from './outcome-chart.js';
import { attachSlidingPill } from './sliding-pill.js';
import { renderOutcomeSummary } from './outcome-summary.js';
import { createWordmark } from './wordmark.js';

function plural(n, one, many) {
  return `${n} ${n > 1 ? many : one}`;
}

// Copie figée du compte rendu : la partie continue derrière sans faire bouger le graphique
function snapshotReport(r) {
  const copySeries = (s) => ({ ...s, tiles: s.tiles.slice(), troops: s.troops.slice() });
  return {
    ...r,
    times: r.times.slice(),
    player: copySeries(r.player),
    rivals: r.rivals.map(copySeries),
    markers: r.markers.map((m) => ({ ...m })),
    nationsEliminated: r.nationsEliminated.slice(),
  };
}

// Cause de la fin quand elle ne va pas de soi : abandon, temps écoulé ou seuil atteint par une rivale
function describeCause(report, isWin) {
  if (report.endReason === 'rival') return `${report.leaderName.charAt(0).toUpperCase()}${report.leaderName.slice(1)} contrôle ${Math.floor(report.leaderPct)}% des terres${GAP}`;
  if (report.endReason === 'surrender') return `Abandon${GAP}`;
  if (isWin && report.campPct !== null) return `Votre camp l’emporte avec ${Math.floor(report.campPct)}% des terres${GAP}`;
  if (report.endReason !== 'time') return '';
  return isWin ? `Temps écoulé${GAP}` : `Temps écoulé, ${report.leaderName} en tête${GAP}`;
}

export function createOutcomeScreen({ dom, app, engine, showToast, onNewGame, onReplaySeed, onLobby, onHome, onShown, onContinue }) {
  const chart = createOutcomeChart({
    host: dom.statsChartHost,
    svg: dom.statsChart,
    tooltip: dom.statsTooltip,
    seriesList: dom.statsSeries,
    eventFilters: dom.statsEventFilters,
    modeTabs: dom.statsModeTabs,
  });
  const statsWindow = createFloatingWindow({
    el: dom.statsWindow,
    dragHandle: dom.statsHead,
    resizeHandle: dom.statsResize,
    maximizeBtn: dom.btnStatsMax,
    closeBtn: dom.btnStatsClose,
    onClose: () => {
      dom.btnOutcomeStats.setAttribute('aria-expanded', 'false');
      watch(false);
    },
  });
  const panePill = attachSlidingPill(dom.statsTabs[0].parentElement, { itemSelector: '.win-tab', pillClass: 'win-pill' });
  const verdict = createWordmark(dom.outcomeTitle, { slot: 'outcome', refades: true });
  let currentSeed = '';
  let snapshotAt = 0;
  let watchTimer = 0;

  function loadReport(keepView) {
    const report = snapshotReport(engine.getMatchReport());
    snapshotAt = report.elapsed;
    dom.statsRefreshTime.textContent = formatClock(snapshotAt);
    renderOutcomeSummary(dom.statsSummary, report);
    chart.setReport(report, { keepView });
    syncRefresh();
    return report;
  }

  // Le bouton s'éclaire dès que la partie a avancé depuis la photo affichée
  function syncRefresh() {
    const stale = engine.state === 'PLAYING' && engine.elapsedSeconds - snapshotAt >= 2;
    dom.btnStatsRefresh.disabled = !stale;
    dom.btnStatsRefresh.title = 'Actualiser';
  }

  function watch(on) {
    clearInterval(watchTimer);
    watchTimer = on ? setInterval(syncRefresh, 1000) : 0;
  }

  function setPane(pane, instant = false) {
    dom.statsTabs.forEach((tab) => {
      const active = tab.dataset.pane === pane;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panePill.sync(instant);
    dom.statsPanes.forEach((p) => p.classList.toggle('is-hidden', p.dataset.pane !== pane));
    if (pane === 'chart') chart.refresh();
  }

  function show(outcome) {
    const report = loadReport(false);
    const isWin = outcome === 'victory';
    dom.outcomeTitle.textContent = isWin ? 'Victoire' : 'Défaite';

    const elim = report.nationsEliminated.length + report.tribesAnnexed;
    dom.outcomeSummary.textContent = `${describeCause(report, isWin)}${formatClock(report.elapsed)}${GAP}${report.territoryPct.toFixed(1)}% du territoire${GAP}${plural(elim, 'annexion', 'annexions')}`;
    currentSeed = report.seed;
    dom.outcomeSeedValue.textContent = currentSeed;

    setPane('chart', true);
    open();
  }

  // Retour depuis l'observation : verdict et photo des statistiques restent ceux laissés en partant
  function reopen() {
    if (engine.matchOutcome === null || app.outcomeOpen) return;
    open();
  }

  function open() {
    dom.btnOutcomeContinue.textContent = engine.player?.alive && !engine.player.hasResigned ? 'Continuer' : 'Observer';
    // À plusieurs, une nouvelle partie se décide au salon, où l'hôte ramène tout le monde
    dom.btnOutcomeNew.hidden = dom.btnOutcomeReplay.hidden = engine.isMultiplayer;
    dom.btnOutcomeLobby.hidden = !engine.isMultiplayer || !engine.canSetPace;

    statsWindow.close();
    verdict.change();
    app.outcomeOpen = true;
    dom.outcomeOverlay.classList.remove('is-hidden');
    onShown();
  }

  function hide() {
    app.outcomeOpen = false;
    statsWindow.close();
    dom.outcomeOverlay.classList.add('is-hidden');
  }

  async function copySeed() {
    if (!currentSeed) return;
    try {
      await navigator.clipboard.writeText(currentSeed);
      showToast('Graine copiée', { feedback: true, tone: 'success' });
    } catch {
      showToast(`Graine : ${currentSeed}`, { feedback: true });
    }
  }

  dom.statsTabs.forEach((tab) => tab.addEventListener('click', () => setPane(tab.dataset.pane)));
  dom.btnOutcomeStats.addEventListener('click', () => {
    statsWindow.toggle();
    dom.btnOutcomeStats.setAttribute('aria-expanded', statsWindow.isOpen() ? 'true' : 'false');
    if (statsWindow.isOpen()) {
      syncRefresh();
      watch(true);
      chart.refresh();
    }
  });
  dom.btnStatsRefresh.addEventListener('click', () => loadReport(true));
  dom.btnOutcomeSeed.addEventListener('click', copySeed);
  dom.btnOutcomeNew.addEventListener('click', onNewGame);
  dom.btnOutcomeLobby.addEventListener('click', onLobby);
  dom.btnOutcomeReplay.addEventListener('click', () => onReplaySeed(currentSeed));

  dom.btnOutcomeContinue.addEventListener('click', () => {
    engine.outcomeDismissed = true;
    hide();
    onContinue();
  });

  dom.btnOutcomeHome.addEventListener('click', () => {
    hide();
    onHome();
  });

  // Échap ferme d'abord la fenêtre, avant le menu de partie géré par input.js
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && statsWindow.isOpen()) {
        e.stopPropagation();
        statsWindow.close();
      }
    },
    true
  );

  return { show, reopen, hide };
}

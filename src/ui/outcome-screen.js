/**
 * Rôle : Écran de fin sobre (titre, résumé, actions, graine copiable) et fenêtre de statistiques sur données figées, actualisables à la demande.
 * Exports : createOutcomeScreen.
 * Dépendances : src/core/format.js, src/ui/floating-window.js, src/ui/sliding-pill.js, src/ui/outcome-chart.js, src/ui/outcome-summary.js.
 */

import { formatClock } from '../core/format.js';
import { createFloatingWindow } from './floating-window.js';
import { createOutcomeChart } from './outcome-chart.js';
import { attachSlidingPill } from './sliding-pill.js';
import { renderOutcomeSummary } from './outcome-summary.js';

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

// Cause de la fin quand elle ne va pas de soi : temps écoulé ou seuil atteint par une rivale
function describeCause(report, isWin) {
  if (report.endReason === 'rival') return `${report.leaderName} contrôle ${Math.floor(report.leaderPct)}% des terres · `;
  if (report.endReason !== 'time') return '';
  return isWin ? 'Temps écoulé · ' : `Temps écoulé, ${report.leaderName} en tête · `;
}

export function createOutcomeScreen({ dom, engine, matchLog, showToast, onNewGame, onReplaySeed, onHome, onShown }) {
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
    dom.btnOutcomeContinue.textContent = report.playerAlive ? 'Continuer' : 'Observer';

    const elim = report.nationsEliminated.length + report.tribesAnnexed;
    dom.outcomeSummary.textContent = `${describeCause(report, isWin)}${formatClock(report.elapsed)} · ${report.territoryPct.toFixed(1)}% du territoire · ${plural(elim, 'annexion', 'annexions')}`;
    currentSeed = report.seed;
    dom.outcomeSeedValue.textContent = currentSeed;

    setPane('chart', true);
    statsWindow.close();

    dom.hudDock.classList.add('is-hidden');
    if (matchLog) matchLog.setVisible(false);
    dom.outcomeOverlay.classList.remove('is-hidden');
    if (onShown) onShown(outcome);
  }

  function hide() {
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
  dom.btnOutcomeReplay.addEventListener('click', () => onReplaySeed(currentSeed));

  dom.btnOutcomeContinue.addEventListener('click', () => {
    engine.outcomeDismissed = true;
    hide();
    if (engine.state === 'PLAYING') {
      dom.hudDock.classList.remove('is-hidden');
      if (matchLog) matchLog.setVisible(true);
    }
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

  return { show, hide };
}

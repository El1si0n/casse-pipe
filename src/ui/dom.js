/**
 * Rôle : Centralisation des références DOM de l'interface Casse-Pipe.
 * Exports : queryDom.
 * Dépendances : aucune (DOM navigateur).
 */

export function queryDom() {
  const canvas = document.getElementById('map-canvas');
  return {
    canvas,
    ctx: canvas.getContext('2d'),

    menuOverlay: document.getElementById('menu-overlay'),
    gameHud: document.getElementById('game-hud'),
    appVersion: document.getElementById('app-version'),
    seedInput: document.getElementById('seed-input'),
    btnRerollSeed: document.getElementById('btn-reroll-seed'),
    btnHeroReroll: document.getElementById('btn-hero-reroll'),
    btnPlay: document.getElementById('btn-play'),
    playerColorPicker: document.getElementById('player-color-picker'),
    btnCycleSize: document.getElementById('btn-cycle-size'),
    sizeValueEl: document.getElementById('size-value'),
    btnCycleDiff: document.getElementById('btn-cycle-diff'),
    diffValueEl: document.getElementById('diff-value'),
    atlasTabGroups: document.querySelectorAll('.atlas-tabs'),

    btnIngameMenu: document.getElementById('btn-ingame-menu'),
    ingameMenuPopover: document.getElementById('ingame-menu-popover'),
    btnMenuResume: document.getElementById('btn-menu-resume'),
    btnMenuNewmap: document.getElementById('btn-menu-newmap'),
    btnMenuHome: document.getElementById('btn-menu-home'),
    btnRanking: document.getElementById('btn-ranking'),
    hudRankLabel: document.getElementById('hud-rank-label'),
    rankingPopover: document.getElementById('ranking-popover'),
    rankingAliveCount: document.getElementById('ranking-alive-count'),
    rankingList: document.getElementById('ranking-list'),
    btnLegend: document.getElementById('btn-legend'),
    legendPopover: document.getElementById('legend-popover'),
    legendTabs: document.querySelectorAll('#legend-popover .legend-tab'),
    legendList: document.getElementById('legend-list'),

    spawnPrompt: document.getElementById('spawn-prompt'),
    matchControls: document.getElementById('match-controls'),
    timerReadout: document.getElementById('timer-readout'),
    btnPause: document.getElementById('btn-pause'),
    iconPause: document.getElementById('icon-pause'),
    iconPlay: document.getElementById('icon-play'),
    btnSpeed: document.getElementById('btn-speed'),
    viewToggleBtns: document.querySelectorAll('.view-toggle-btn'),

    terrainInspector: document.getElementById('terrain-inspector'),
    inspectorSwatch: document.getElementById('inspector-swatch'),
    inspectorName: document.getElementById('inspector-name'),
    inspectorStats: document.getElementById('inspector-stats'),

    hudDock: document.getElementById('hud-dock'),
    dockTroops: document.getElementById('dock-troops'),
    dockCap: document.getElementById('dock-cap'),
    dockTerritory: document.getElementById('dock-territory'),
    dockRatioText: document.getElementById('dock-ratio-text'),
    attackSlider: document.getElementById('attack-slider'),
    growthSegments: document.querySelectorAll('#growth-meter .seg-pill'),
    btnCenter: document.getElementById('btn-center'),
    btnNewMap: document.getElementById('btn-new-map'),

    hudToast: document.getElementById('hud-toast'),
    matchLog: document.getElementById('match-log'),
    diplomacyOffers: document.getElementById('diplomacy-offers'),
    mapContextMenu: document.getElementById('map-context-menu'),
    btnCtxAid: document.getElementById('btn-ctx-aid'),
    ctxAidMeta: document.getElementById('ctx-aid-meta'),
    btnCtxAlly: document.getElementById('btn-ctx-ally'),
    ctxAllyLabel: document.getElementById('ctx-ally-label'),
    ctxAllyMeta: document.getElementById('ctx-ally-meta'),
    btnCtxBetray: document.getElementById('btn-ctx-betray'),
    ctxBetrayMeta: document.getElementById('ctx-betray-meta'),
    ctxDipSep: document.getElementById('ctx-dip-sep'),
    btnCtxBoat: document.getElementById('btn-ctx-boat'),
    ctxBoatMeta: document.getElementById('ctx-boat-meta'),

    outcomeOverlay: document.getElementById('outcome-overlay'),
    outcomeTitle: document.getElementById('outcome-title'),
    outcomeSummary: document.getElementById('outcome-summary'),
    btnOutcomeNew: document.getElementById('btn-outcome-new'),
    btnOutcomeContinue: document.getElementById('btn-outcome-continue'),
    btnOutcomeHome: document.getElementById('btn-outcome-home'),
  };
}

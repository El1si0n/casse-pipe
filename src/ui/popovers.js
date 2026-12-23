/**
 * Rôle : Contrôleur des panneaux latéraux (menu compact en partie, légende, classement).
 * Exports : createPopoversController.
 * Dépendances : src/game/intel.js, src/ui/legend.js, src/ui/screen-mode.js (holdConfirm injecté : appui long pour abandonner).
 */

import { troopsLabel } from '../game/intel.js';
import { createLegendController } from './legend.js';
import { isCompactScreen } from './screen-mode.js';

export function createPopoversController({ dom, engine, camera, holdConfirm, onNewMap, onLobby, onGoHome, onOutcome, syncUIState }) {
  const legend = createLegendController(dom, () => engine.viewMode, () => engine.climateLens);

  function populateLegend() {
    legend.populate();
  }

  function closeSidePopovers() {
    holdConfirm.cancel();
    dom.ingameMenuPopover.classList.add('is-hidden');
    dom.legendPopover.classList.add('is-hidden');
    dom.rankingPopover.classList.add('is-hidden');
    dom.btnIngameMenu.classList.remove('is-active');
    dom.btnLegend.classList.remove('is-active');
    dom.btnRanking.classList.remove('is-active');
    dom.btnIngameMenu.setAttribute('aria-expanded', 'false');
    dom.btnLegend.setAttribute('aria-expanded', 'false');
    dom.btnRanking.setAttribute('aria-expanded', 'false');
  }

  function hasOpenPopover() {
    return (
      !dom.ingameMenuPopover.classList.contains('is-hidden') ||
      !dom.legendPopover.classList.contains('is-hidden') ||
      !dom.rankingPopover.classList.contains('is-hidden')
    );
  }

  function updateRankingUI() {
    if (!engine.map || engine.state === 'MENU') return;
    // Classement entre nations uniquement : les tribus neutres ne sont pas des rivales pour la victoire.
    const board = engine.getLeaderboard().filter((e) => e.type !== 'bot');
    const totalLand = Math.max(1, engine.map.totalPassableLand);

    const playerRankIdx = board.findIndex((e) => e.isPlayer);
    let rankText = '#';
    if (playerRankIdx !== -1) rankText = `#${playerRankIdx + 1}/${board.length}`;
    else if (engine.state === 'PLAYING') rankText = 'Éliminé';
    dom.hudRankLabel.textContent = rankText;
    dom.btnRanking.title =
      playerRankIdx !== -1
        ? `Classement : ${playerRankIdx + 1}e sur ${board.length} nations (Tab)`
        : 'Classement des nations (Tab)';

    if (dom.rankingPopover.classList.contains('is-hidden')) return;

    const nationAlive = board.length;
    dom.rankingAliveCount.textContent = nationAlive > 1 ? `${nationAlive} nations en lice` : `${nationAlive} nation en lice`;

    const topRows = board.slice(0, 6);
    if (!topRows.some((e) => e.isPlayer) && playerRankIdx !== -1) {
      topRows.push(board[playerRankIdx]);
    }

    let html = '';
    for (let i = 0; i < topRows.length; i++) {
      const ent = topRows[i];
      const rankNum = board.indexOf(ent) + 1;
      const pct = ((ent.tileCount / totalLand) * 100).toFixed(1);
      const cls = `rank-row${ent.isPlayer ? ' is-player' : ''}${rankNum === 1 ? ' is-leader' : ''}`;
      let badge = '';
      if (engine.state === 'PLAYING' && !ent.isPlayer && ent.type !== 'bot') {
        if (engine.areAlliedWithPlayer(ent.id)) {
          badge = '<span class="rank-badge is-ally">Allié</span>';
        } else if (engine.getTruceRemainingWithPlayer(ent.id) > 0) {
          badge = '<span class="rank-badge is-truce">Trêve</span>';
        }
      }
      html += `
        <button type="button" class="${cls}" data-entity-id="${ent.id}" title="Centrer sur ${ent.name}">
          <span class="rank-pos tabular">${rankNum}</span>
          <span class="rank-dot" style="background:${ent.palette.hex}"></span>
          <span class="rank-name">${ent.name}</span>
          ${badge}
          <span class="rank-troops tabular">${troopsLabel(engine.world, ent)}</span>
          <span class="rank-pct tabular">${pct}%</span>
        </button>
      `;
    }
    if (html !== lastRankingHtml) {
      lastRankingHtml = html;
      dom.rankingList.innerHTML = html;
    }
  }

  let lastRankingHtml = '';

  function focusRankRow(target) {
    const row = target.closest('.rank-row[data-entity-id]');
    if (!row || !camera) return;
    const ent = engine.getEntity(Number(row.dataset.entityId));
    if (!ent || !ent.alive) return;
    camera.flyTo(ent.labelX || ent.centerX, ent.labelY || ent.centerY, Math.max(camera.zoom, 2.35), 0.48);
    // Sur téléphone, le classement couvre la carte : il s'efface devant la nation choisie
    if (isCompactScreen()) closeSidePopovers();
  }

  // pointerdown : la liste est regénérée en continu, un click (down+up) serait perdu.
  dom.rankingList.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    focusRankRow(e.target);
  });
  dom.rankingList.addEventListener('click', (e) => {
    if (e.detail === 0) focusRankRow(e.target);
  });

  dom.btnIngameMenu.addEventListener('click', () => {
    const wasHidden = dom.ingameMenuPopover.classList.contains('is-hidden');
    closeSidePopovers();
    if (wasHidden) {
      dom.ingameMenuPopover.classList.remove('is-hidden');
      dom.btnIngameMenu.classList.add('is-active');
      dom.btnIngameMenu.setAttribute('aria-expanded', 'true');
    }
  });

  dom.btnMenuResume.addEventListener('click', () => {
    closeSidePopovers();
    if (engine.paused) {
      engine.requestPace({ paused: false });
      syncUIState();
    }
  });

  dom.btnMenuOutcome.addEventListener('click', () => {
    closeSidePopovers();
    onOutcome();
  });

  holdConfirm.bindButton(dom.btnMenuNewmap, () => {
    closeSidePopovers();
    onNewMap();
  });

  holdConfirm.bindButton(dom.btnMenuLobby, () => {
    closeSidePopovers();
    onLobby();
  });

  // L'écran de fin s'ouvre quand l'ordre s'applique
  holdConfirm.bindButton(dom.btnMenuSurrender, () => {
    closeSidePopovers();
    engine.command({ type: 'surrender' });
  });

  holdConfirm.bindButton(dom.btnMenuHome, () => {
    closeSidePopovers();
    onGoHome();
  });

  dom.btnLegend.addEventListener('click', () => {
    const wasHidden = dom.legendPopover.classList.contains('is-hidden');
    closeSidePopovers();
    if (wasHidden) {
      dom.legendPopover.classList.remove('is-hidden');
      dom.btnLegend.classList.add('is-active');
      dom.btnLegend.setAttribute('aria-expanded', 'true');
    }
  });

  dom.btnRanking.addEventListener('click', () => {
    const wasHidden = dom.rankingPopover.classList.contains('is-hidden');
    closeSidePopovers();
    if (wasHidden) {
      dom.rankingPopover.classList.remove('is-hidden');
      dom.btnRanking.classList.add('is-active');
      dom.btnRanking.setAttribute('aria-expanded', 'true');
      updateRankingUI();
    }
  });

  return { populateLegend, closeSidePopovers, hasOpenPopover, updateRankingUI };
}

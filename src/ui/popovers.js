/**
 * Rôle : Contrôleur des panneaux latéraux (menu compact en partie, légende, classement).
 * Exports : createPopoversController.
 * Dépendances : src/game/camps.js, src/game/intel.js, src/ui/legend.js, src/ui/screen-mode.js (holdConfirm injecté : appui long pour abandonner).
 */

import { campName, isCampAlly, sideTiles } from '../game/camps.js';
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

  // En coalition : terres de chaque camp encore debout, au-dessus des nations
  function campRowsHtml(board, totalLand) {
    const heads = new Map();
    for (const ent of board) if (ent.camp > 0 && !heads.has(ent.camp)) heads.set(ent.camp, ent);
    return [...heads.values()]
      .map((ent) => ({ ent, tiles: sideTiles(engine.world, ent), isOurs: ent.isPlayer || isCampAlly(ent, engine.player) }))
      .sort((a, b) => b.tiles - a.tiles)
      .map(({ ent, tiles, isOurs }) => `
        <div class="rank-camp${isOurs ? ' is-ours' : ''}">
          <span class="rank-name">${isOurs ? 'Votre camp' : campName(ent.camp, engine.rules)}</span>
          <span class="rank-pct tabular">${((tiles / totalLand) * 100).toFixed(1)}%</span>
        </div>
      `)
      .join('');
  }

  function updateRankingUI() {
    if (!engine.map || engine.state === 'MENU') return;
    // Classement entre nations uniquement : les tribus neutres ne sont pas des rivales pour la victoire.
    // Dans le brouillard, on ne se mesure qu'aux nations rencontrées.
    const board = engine.getLeaderboard().filter((e) => e.type !== 'bot' && engine.hasMetPlayer(e));
    const totalLand = Math.max(1, engine.map.totalPassableLand);

    const playerRankIdx = board.findIndex((e) => e.isPlayer);
    let rankText = '#';
    if (playerRankIdx !== -1) rankText = `#${playerRankIdx + 1}/${board.length}`;
    else if (engine.state === 'PLAYING') rankText = 'Éliminé';
    dom.hudRankLabel.textContent = rankText;
    dom.btnRanking.title =
      playerRankIdx !== -1
        ? `Classement : ${playerRankIdx + 1}e sur ${board.length} nations${engine.fog ? ' connues' : ''} (Tab)`
        : 'Classement des nations (Tab)';

    if (dom.rankingPopover.classList.contains('is-hidden')) return;

    const nationAlive = board.length;
    const s = nationAlive > 1 ? 's' : '';
    dom.rankingAliveCount.textContent = `${nationAlive} nation${s} ${engine.fog ? `connue${s}` : 'en lice'}`;

    const topRows = board.slice(0, 6);
    if (!topRows.some((e) => e.isPlayer) && playerRankIdx !== -1) {
      topRows.push(board[playerRankIdx]);
    }

    let html = campRowsHtml(board, totalLand);
    for (let i = 0; i < topRows.length; i++) {
      const ent = topRows[i];
      const rankNum = board.indexOf(ent) + 1;
      const pct = ((ent.tileCount / totalLand) * 100).toFixed(1);
      const cls = `rank-row${ent.isPlayer ? ' is-player' : ''}${rankNum === 1 ? ' is-leader' : ''}`;
      let badge = '';
      if ((engine.state === 'PLAYING' || ent.camp > 0) && !ent.isPlayer && ent.type !== 'bot') {
        if (engine.areAlliedWithPlayer(ent.id)) {
          badge = '<span class="rank-badge is-ally">Allié</span>';
        } else if (engine.getTruceRemainingWithPlayer(ent.id) > 0) {
          badge = '<span class="rank-badge is-truce">Trêve</span>';
        } else if (engine.rules.camps > 2) { // à deux camps, qui n'est pas allié est en face
          badge = `<span class="rank-badge">${campName(ent.camp, engine.rules)}</span>`;
        }
      }
      html += `
        <button type="button" class="${cls}" data-entity-id="${ent.id}" title="Centrer sur ${engine.nameOf(ent.id)}">
          <span class="rank-pos tabular">${rankNum}</span>
          <span class="rank-dot" style="background:${ent.palette.hex}"></span>
          <span class="rank-name">${engine.nameOf(ent.id)}</span>
          ${badge}
          <span class="rank-troops tabular">${engine.whereIs(ent)?.isLive ? troopsLabel(engine.world, ent) : ''}</span>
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
    const at = engine.whereIs(ent);
    if (!at) return; // connue par ouï-dire : personne n'a encore vu ses terres
    camera.flyTo(at.x, at.y, Math.max(camera.zoom, 2.35), 0.48);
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

/**
 * Rôle : Scène animée de la carte « Seul contre tous » : un pays encerclé tient tête aux colonnes de six nations liguées.
 * Exports : versus (init(tile), draw(tile, dt)).
 * Dépendances : src/ui/mode-map.js, src/ui/mode-pixels.js. tile : voir src/ui/mode-scenes.js.
 */

import { bakeMap, bakeTints, drawBanner, drawColumn, drawFire, drawMap } from './mode-map.js';
import { PALETTES, drawFlag, valueFbm, valueNoise } from './mode-pixels.js';

const { blue, coral, amber, rose, red, violet } = PALETTES;

const LAND_PALETTES = [null, blue, coral, amber, rose, red, violet, amber];
const LEAGUE = [[0.09, 0.5], [0.24, 0.94], [0.27, 0.2], [0.91, 0.5], [0.76, 0.94], [0.73, 0.2]];

export const versus = {
  init(tile) {
    const { width: W, height: H, viewHeight: V, unit: u } = tile;
    tile.map = bakeMap(W, H, 207, u, (x) => 0.42 - Math.max(0, (W * 0.04 - x) / W) * 9 - Math.max(0, (x - W * 0.96) / W) * 9);
    tile.tints = bakeTints(tile.map, LAND_PALETTES, 0.44);
    tile.center = [Math.round(W * 0.5), Math.round(V * 0.58)];
    tile.capitals = LEAGUE.map(([x, y]) => [Math.round(x * W), Math.round(y * V)]);
    tile.owners = new Uint8Array(W * H);
    // Partage des terres de la ligue, sous le pays du milieu dont le contour bouge à chaque image
    tile.league = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!tile.map.land[y * W + x]) continue;
        const wx = x + (valueFbm(x / (7 * u), y / (7 * u), 4) - 0.5) * 13 * u;
        const wy = y + (valueFbm(x / (7 * u), y / (7 * u), 9) - 0.5) * 13 * u;
        let best = Infinity;
        tile.capitals.forEach(([cx, cy], k) => {
          const distance = Math.hypot(wx - cx, wy - cy);
          if (distance >= best) return;
          best = distance;
          tile.league[y * W + x] = k + 2;
        });
      }
    }
  },

  draw(tile, dt) {
    const { width: W, height: H, viewHeight: V, inner, outer, time, map, owners, league, center, capitals, energy, unit: u } = tile;
    const [cx, cy] = center;
    // Étendue du pays assiégé dans une direction : il plie d'un côté et repousse de l'autre
    const reach = (angle) => V * (0.44 + 0.05 * Math.sin(time * 0.7) + (valueNoise(Math.cos(angle) * 2 + 9, Math.sin(angle) * 2 + time * 0.5, 6) - 0.5) * 0.36);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const dx = (x - cx) * 0.72;
        const isHeld = Math.hypot(dx, y - cy) < reach(Math.atan2(y - cy, dx));
        owners[i] = map.land[i] ? (isHeld ? 1 : league[i]) : 0;
      }
    }
    drawMap(inner, tile.tints, owners);

    capitals.forEach((capital, k) => {
      const angle = Math.atan2(capital[1] - cy, (capital[0] - cx) * 0.72);
      const edge = reach(angle) + 1;
      const target = [cx + (Math.cos(angle) * edge) / 0.72, cy + Math.sin(angle) * edge];
      drawColumn(inner, capital, target, (time * 0.24 + k * 0.29) % 1, LAND_PALETTES[k + 2]);
    });
    const isFront = (i) => owners[i] === 1 && (owners[i - 1] > 1 || owners[i + 1] > 1 || owners[i - W] > 1 || owners[i + W] > 1);
    drawFire(tile, dt, isFront, (x) => (x < cx ? -1 : 1));
    capitals.forEach(([x, y], k) => drawFlag(inner, x, y, LAND_PALETTES[k + 2], time + k * 0.17));
    drawFlag(inner, cx, cy, blue, time);

    // Un seul étendard au-dessus de la carte
    drawBanner(outer, cx, 3, 6 + Math.round(5 * energy * u), blue, time, 1);
  },
};

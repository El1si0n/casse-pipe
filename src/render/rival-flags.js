/**
 * Rôle : Drapeaux des autres joueurs pendant le choix des capitales : positions reçues, déplacement adouci entre deux messages, nom sous chaque drapeau.
 * Exports : RivalFlags.
 * Dépendances : src/config/network.js, src/render/hud-canvas.js (drawSpawnFlag).
 */

import { AIM_REPEAT_MS } from '../config/network.js';
import { drawSpawnFlag } from './hud-canvas.js';

const GLIDE_MS = 90;
const FADE_MS = 220;
// Trois rappels manqués : ce joueur n'est plus là, son drapeau s'efface
const SILENCE_MS = AIM_REPEAT_MS * 3;

export class RivalFlags {
  constructor() {
    this.flags = new Map(); // rang à la table → { x, y, toX, toY, heardAt, alpha }
    this.drawnAt = 0;
  }

  clear() {
    this.flags.clear();
  }

  /** Dernière case visée par le joueur assis à ce rang. */
  moveTo(seat, x, y) {
    const flag = this.flags.get(seat);
    const heardAt = performance.now();
    if (flag && flag.alpha > 0) Object.assign(flag, { toX: x, toY: y, heardAt });
    else this.flags.set(seat, { x, y, toX: x, toY: y, heardAt, alpha: 0 });
  }

  draw(ctx, viewWidth, viewHeight, camera, engine) {
    const now = performance.now();
    const elapsed = Math.min(200, now - this.drawnAt);
    this.drawnAt = now;
    const glide = 1 - Math.exp(-elapsed / GLIDE_MS);

    for (const [seat, flag] of this.flags) {
      const human = engine.humans[seat];
      // Capitale fondée : son territoire, nom compris, remplace le drapeau
      if (!human || human.isPlayer || human.alive || human.hasLeft) continue;
      const isHere = now - flag.heardAt < SILENCE_MS;
      flag.alpha = Math.max(0, Math.min(1, flag.alpha + (isHere ? elapsed : -elapsed) / FADE_MS));
      if (flag.alpha === 0) continue;
      flag.x += (flag.toX - flag.x) * glide;
      flag.y += (flag.toY - flag.y) * glide;

      ctx.save();
      ctx.globalAlpha = flag.alpha;
      drawSpawnFlag(ctx, viewWidth, viewHeight, camera, flag.x, flag.y, human.palette);
      this.drawName(ctx, viewWidth, viewHeight, camera, flag, human);
      ctx.restore();
    }
  }

  drawName(ctx, viewWidth, viewHeight, camera, flag, human) {
    const x = viewWidth * 0.5 + (flag.x + 0.5 - camera.x) * camera.zoom;
    const y = viewHeight * 0.5 + (flag.y + 0.5 - camera.y) * camera.zoom + Math.max(2.2, camera.zoom) * 0.5 + 4;
    const [r, g, b] = human.palette.border.map((c) => Math.round(c + (255 - c) * 0.35));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
    ctx.shadowColor = 'rgba(4, 7, 11, 0.94)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillText(human.name, x, y);
  }
}

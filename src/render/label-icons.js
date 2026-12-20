/**
 * Rôle : Dessin vectoriel des icônes de labels sur carte (couronne leader, alliance, guerre, trahison).
 * Exports : drawLeaderCrown, drawAllianceIcon, drawWarIcon, drawBetrayalIcon.
 * Dépendances : aucune (Canvas 2D).
 */

export function drawLeaderCrown(ctx, sx, cy) {
  ctx.save();
  ctx.shadowColor = 'rgba(255, 159, 10, 0.45)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ff9f0a';
  ctx.beginPath();
  ctx.moveTo(sx - 4.8, cy + 2.6);
  ctx.lineTo(sx - 5.6, cy - 2.2);
  ctx.lineTo(sx - 2.2, cy);
  ctx.lineTo(sx, cy - 3.5);
  ctx.lineTo(sx + 2.2, cy);
  ctx.lineTo(sx + 5.6, cy - 2.2);
  ctx.lineTo(sx + 4.8, cy + 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawAllianceIcon(ctx, rightEdgeX, centerY, titleSize, strokeColor, shadowColor) {
  const r = Math.max(2.5, titleSize * 0.24);
  const sep = r * 1.12;
  const cxRight = rightEdgeX - r;
  const cxLeft = cxRight - sep;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.25, titleSize * 0.115);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;

  ctx.beginPath();
  ctx.arc(cxLeft, centerY, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cxRight, centerY, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

export function drawWarIcon(ctx, rightEdgeX, centerY, titleSize, shadowColor) {
  const s = Math.max(3.6, titleSize * 0.34);
  const cx = rightEdgeX - s;

  ctx.save();
  ctx.strokeStyle = '#ff6961';
  ctx.lineWidth = Math.max(1.3, titleSize * 0.12);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;

  // Deux lames croisées + gardes minimalistes
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.85, centerY + s * 0.85);
  ctx.lineTo(cx + s * 0.85, centerY - s * 0.85);
  ctx.moveTo(cx + s * 0.85, centerY + s * 0.85);
  ctx.lineTo(cx - s * 0.85, centerY - s * 0.85);
  ctx.moveTo(cx - s * 0.72, centerY + s * 0.22);
  ctx.lineTo(cx - s * 0.22, centerY + s * 0.72);
  ctx.moveTo(cx + s * 0.72, centerY + s * 0.22);
  ctx.lineTo(cx + s * 0.22, centerY + s * 0.72);
  ctx.stroke();

  ctx.restore();
}

export function drawBetrayalIcon(ctx, rightEdgeX, centerY, titleSize, isAgainstPlayer, shadowColor) {
  const r = Math.max(2.6, titleSize * 0.245);
  const sep = r * 1.15;
  const cxRight = rightEdgeX - r;
  const cxLeft = cxRight - sep;

  ctx.save();
  ctx.strokeStyle = isAgainstPlayer ? '#ff6961' : 'rgba(255, 138, 128, 0.88)';
  ctx.lineWidth = Math.max(1.3, titleSize * 0.12);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;

  ctx.beginPath();
  ctx.arc(cxLeft, centerY, r, Math.PI * 0.62, Math.PI * 1.72);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cxRight, centerY, r, -Math.PI * 0.38, Math.PI * 0.72);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cxLeft - r * 0.85, centerY + r * 1.05);
  ctx.lineTo(cxRight + r * 0.85, centerY - r * 1.05);
  ctx.stroke();

  ctx.restore();
}

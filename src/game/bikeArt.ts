import type { BikeFrame, RimStyle, VisualConfig } from '../types/bike';
import type { TimeOfDay } from '../types/world';
import { hexToRgba, shadeColor, TAU } from '../utils/math';

export interface BikeDrawOptions {
  frame: BikeFrame;
  visual: VisualConfig;
  swingarmLengthFactor: number;
  wheelRotation: number;
  tuck: boolean;
  wheelieAngle: number;
  ghost?: boolean;
  nosActive?: boolean;
  throttle?: number;
  time?: number;
  heat?: number;
  isRival?: boolean;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function bodyGradient(ctx: CanvasRenderingContext2D, color: string, ghost: boolean): CanvasGradient {
  const g = ctx.createLinearGradient(0, -128, 0, -16);
  if (ghost) {
    g.addColorStop(0, '#67e8f9');
    g.addColorStop(0.45, '#0e7490');
    g.addColorStop(1, '#083344');
  } else {
    g.addColorStop(0, shadeColor(color, 38));
    g.addColorStop(0.35, color);
    g.addColorStop(0.8, shadeColor(color, -22));
    g.addColorStop(1, shadeColor(color, -46));
  }
  return g;
}

function drawRim(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  style: RimStyle,
  accent: string,
  ghost: boolean,
): void {
  const rimR = radius * 0.68;
  // tire
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fillStyle = ghost ? '#083344' : '#0b0b0e';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ghost ? 'rgba(103,232,249,0.8)' : '#1f1f25';
  ctx.stroke();

  // tire sheen
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 3.5, -2.45, -1.15);
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.35)' : 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // rim bed
  ctx.beginPath();
  ctx.arc(cx, cy, rimR, 0, TAU);
  ctx.fillStyle = ghost ? 'rgba(8,51,68,0.75)' : '#15161b';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ghost ? 'rgba(103,232,249,0.7)' : '#52525b';
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  if (style === 'spoke') {
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.85)' : '#d4d4d8';
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a + 0.15) * rimR * 0.93, Math.sin(a + 0.15) * rimR * 0.93);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (style === '5spoke') {
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.9)' : '#e4e4e7';
    for (let i = 0; i < 5; i += 1) {
      ctx.save();
      ctx.rotate((i / 5) * TAU);
      ctx.beginPath();
      ctx.moveTo(-3.4, -3);
      ctx.lineTo(-2.1, -rimR * 0.94);
      ctx.lineTo(2.1, -rimR * 0.94);
      ctx.lineTo(3.4, -3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    // racing Y-spokes with accent
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.95)' : '#f4f4f5';
    ctx.lineWidth = 3.3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i / 6) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(0, -rimR * 0.46);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -rimR * 0.46);
      ctx.lineTo(-rimR * 0.32, -rimR * 0.92);
      ctx.moveTo(0, -rimR * 0.46);
      ctx.lineTo(rimR * 0.32, -rimR * 0.92);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.95, 0, TAU);
    ctx.strokeStyle = ghost ? '#22d3ee' : accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // brake disc + hub
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.46, 0, TAU);
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.45)' : 'rgba(161,161,170,0.5)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, TAU);
  ctx.fillStyle = ghost ? '#22d3ee' : '#71717a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, TAU);
  ctx.fillStyle = ghost ? '#083344' : '#18181b';
  ctx.fill();
  ctx.restore();
}

function drawExhaust(
  ctx: CanvasRenderingContext2D,
  style: VisualConfig['exhaustStyle'],
  frontX: number,
  pivotX: number,
  ghost: boolean,
  time: number,
  nosActive: boolean,
  accent: string,
): void {
  const portX = pivotX + 30;
  const portY = -20;
  // header pipe
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (style === 'classic') {
    ctx.strokeStyle = ghost ? '#67e8f9' : '#9ca3af';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(portX, portY);
    ctx.quadraticCurveTo(portX - 12, -6, pivotX - 4, -14);
    ctx.lineTo(4, -22);
    ctx.stroke();
    // long chrome muffler
    const g = ctx.createLinearGradient(0, -36, 0, -16);
    g.addColorStop(0, ghost ? '#a5f3fc' : '#f4f4f5');
    g.addColorStop(0.45, ghost ? '#22d3ee' : '#a1a1aa');
    g.addColorStop(1, ghost ? '#0e7490' : '#3f3f46');
    roundedRectPath(ctx, -52, -36, 62, 18, 8);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.8)' : '#27272a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = ghost ? 'rgba(8,51,68,0.6)' : 'rgba(24,24,27,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-40 + i * 4, -32);
      ctx.lineTo(-40 + i * 4, -22);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(-52, -27, 3.5, 8, 0, 0, TAU);
    ctx.fillStyle = '#09090b';
    ctx.fill();
  } else if (style === 'round') {
    ctx.strokeStyle = ghost ? '#67e8f9' : '#3f3f46';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(portX, portY);
    ctx.quadraticCurveTo(portX - 14, -8, pivotX - 8, -18);
    ctx.lineTo(4, -24);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, -25);
    ctx.lineTo(-40, -34);
    ctx.strokeStyle = ghost ? '#22d3ee' : '#27272a';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, -27);
    ctx.lineTo(-40, -36);
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.4)' : 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-43, -35, 4.5, 8.5, 0.22, 0, TAU);
    ctx.fillStyle = '#09090b';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (style === 'trioval') {
    ctx.strokeStyle = ghost ? '#67e8f9' : '#3f3f46';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(portX, portY);
    ctx.quadraticCurveTo(portX - 10, -8, pivotX - 2, -16);
    ctx.lineTo(6, -22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -28);
    ctx.lineTo(-44, -39);
    ctx.lineTo(-52, -31);
    ctx.lineTo(-48, -21);
    ctx.lineTo(-8, -16);
    ctx.closePath();
    const g = ctx.createLinearGradient(-52, -39, 6, -16);
    if (ghost) {
      g.addColorStop(0, '#a5f3fc');
      g.addColorStop(1, '#0e7490');
    } else {
      g.addColorStop(0, '#52525b');
      g.addColorStop(0.5, '#18181b');
      g.addColorStop(1, '#27272a');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-51, -30, 3.2, 8, 0.12, 0, TAU);
    ctx.fillStyle = '#050507';
    ctx.fill();
  } else {
    // titanium
    ctx.strokeStyle = ghost ? '#67e8f9' : '#64748b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(portX, portY);
    ctx.quadraticCurveTo(portX - 12, -7, pivotX - 2, -15);
    ctx.lineTo(4, -21);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -29);
    ctx.lineTo(-42, -41);
    ctx.lineTo(-54, -35);
    ctx.lineTo(-50, -24);
    ctx.lineTo(-8, -15);
    ctx.closePath();
    const g = ctx.createLinearGradient(-54, -36, 4, -24);
    if (ghost) {
      g.addColorStop(0, '#a5f3fc');
      g.addColorStop(1, '#0e7490');
    } else {
      g.addColorStop(0, '#93c5fd');
      g.addColorStop(0.35, '#a78bfa');
      g.addColorStop(0.7, '#e2e8f0');
      g.addColorStop(1, '#64748b');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(224,242,254,0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-53, -31, 3.4, 7.4, 0.2, 0, TAU);
    ctx.fillStyle = '#050507';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Exhaust flame glow when NOS is active
  if (nosActive) {
    const flicker = 0.7 + 0.3 * Math.sin(time * 48);
    const g = ctx.createRadialGradient(-58, -31, 1, -58, -31, 34 * flicker);
    g.addColorStop(0, 'rgba(191,219,254,0.95)');
    g.addColorStop(0.35, 'rgba(59,130,246,0.75)');
    g.addColorStop(1, 'rgba(37,99,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-52, -36);
    ctx.quadraticCurveTo(-74, -40 - 6 * flicker, -88 - 10 * flicker, -31);
    ctx.quadraticCurveTo(-72, -25 + 5 * flicker, -52, -26);
    ctx.closePath();
    ctx.fill();
  }
  void frontX;
}

function drawDecals(
  ctx: CanvasRenderingContext2D,
  style: VisualConfig['decalStyle'],
  accent: string,
  accent2: string,
  ghost: boolean,
): void {
  if (style === 'none') return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (style === 'stripe') {
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, -62);
    ctx.lineTo(104, -78);
    ctx.stroke();
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.65)' : accent2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -53);
    ctx.lineTo(112, -69);
    ctx.stroke();
  } else if (style === 'flame') {
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.75)' : accent;
    for (let i = 0; i < 4; i += 1) {
      const x = 10 + i * 22;
      const y = -66 - (i % 2) * 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8, y - 13, x + 20, y - 6);
      ctx.quadraticCurveTo(x + 12, y - 4, x + 18, y + 4);
      ctx.quadraticCurveTo(x + 7, y + 2, x, y);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // cyber
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 2;
    const pts: Array<[number, number]> = [
      [4, -68],
      [24, -78],
      [42, -72],
      [52, -60],
      [72, -56],
      [82, -68],
      [104, -74],
      [118, -66],
    ];
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = ghost ? '#a5f3fc' : accent;
    for (const [x, y] of [
      [24, -78],
      [52, -60],
      [82, -68],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.5)' : accent2;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(33, -75);
    ctx.lineTo(33, -63);
    ctx.moveTo(62, -64);
    ctx.lineTo(62, -55);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRider(
  ctx: CanvasRenderingContext2D,
  opts: {
    tuck: boolean;
    ghost: boolean;
    handlebarX: number;
    handlebarY: number;
    bodyColor: string;
    accent: string;
  },
): void {
  const { tuck, ghost, handlebarX, handlebarY } = opts;
  const suit = ghost ? 'rgba(14,116,144,0.85)' : '#18181b';
  const suitHi = ghost ? 'rgba(103,232,249,0.8)' : '#27272a';
  const accent = ghost ? '#a5f3fc' : opts.accent;
  const helmet = ghost ? '#22d3ee' : opts.bodyColor;

  const hipX = 56;
  const hipY = -88;
  const shoulderX = tuck ? 94 : 70;
  const shoulderY = tuck ? -114 : -132;
  const headX = shoulderX + (tuck ? 17 : 8);
  const headY = shoulderY - (tuck ? 9 : 16);

  // far leg (slightly darker)
  ctx.strokeStyle = ghost ? 'rgba(8,51,68,0.8)' : '#111114';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX + 4, hipY + 2);
  ctx.lineTo(70, -62);
  ctx.lineTo(64, -37);
  ctx.stroke();

  // torso
  const torsoGrad = ctx.createLinearGradient(hipX, hipY, shoulderX, shoulderY);
  torsoGrad.addColorStop(0, suit);
  torsoGrad.addColorStop(0.6, suitHi);
  torsoGrad.addColorStop(1, ghost ? 'rgba(34,211,238,0.9)' : '#27272a');
  ctx.strokeStyle = torsoGrad;
  ctx.lineWidth = 23;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();
  // back / accent stripe
  ctx.strokeStyle = accent;
  ctx.lineWidth = tuck ? 5 : 6;
  ctx.beginPath();
  ctx.moveTo(hipX + 8, hipY - 4);
  ctx.lineTo(shoulderX + 8, shoulderY + 2);
  ctx.stroke();
  // spine protector hint
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.5)' : 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hipX - 1, hipY - 8);
  ctx.lineTo(shoulderX - 2, shoulderY + 8);
  ctx.stroke();

  // near leg: hip -> knee -> footpeg
  ctx.strokeStyle = suitHi;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY + 1);
  ctx.lineTo(tuck ? 80 : 86, tuck ? -66 : -70);
  ctx.lineTo(tuck ? 72 : 78, -38);
  ctx.stroke();
  // knee accent + boot
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tuck ? 76 : 82, tuck ? -68 : -72);
  ctx.lineTo(tuck ? 81 : 87, tuck ? -65 : -69);
  ctx.stroke();
  ctx.strokeStyle = ghost ? '#a5f3fc' : '#09090b';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(tuck ? 72 : 78, -38);
  ctx.lineTo(tuck ? 86 : 93, -32);
  ctx.stroke();

  // arm: shoulder -> elbow -> hand on handlebar
  ctx.strokeStyle = suitHi;
  ctx.lineWidth = 9;
  const elbowX = tuck ? shoulderX + 19 : shoulderX + 25;
  const elbowY = tuck ? shoulderY + 5 : shoulderY + 17;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + 2);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(handlebarX, handlebarY);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(shoulderX + 4, shoulderY);
  ctx.lineTo(elbowX, elbowY - 3);
  ctx.stroke();
  // glove
  ctx.beginPath();
  ctx.arc(handlebarX + 2, handlebarY + 1, 5.2, 0, TAU);
  ctx.fillStyle = ghost ? '#a5f3fc' : '#09090b';
  ctx.fill();

  // helmet
  ctx.beginPath();
  ctx.arc(headX, headY, 12.5, 0, TAU);
  const hg = ctx.createRadialGradient(headX - 4, headY - 5, 2, headX, headY, 14);
  if (ghost) {
    hg.addColorStop(0, '#a5f3fc');
    hg.addColorStop(1, '#0e7490');
  } else {
    hg.addColorStop(0, shadeColor(helmet, 45));
    hg.addColorStop(0.55, helmet);
    hg.addColorStop(1, shadeColor(helmet, -40));
  }
  ctx.fillStyle = hg;
  ctx.fill();
  // accent stripe over helmet
  ctx.beginPath();
  ctx.arc(headX, headY, 12.5, -2.2, -0.75);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // visor
  ctx.beginPath();
  ctx.moveTo(headX + 2.5, headY - 5);
  ctx.quadraticCurveTo(headX + 13, headY - 5, headX + 12.5, headY + 1.5);
  ctx.quadraticCurveTo(headX + 9, headY + 5.5, headX + 3.5, headY + 3.5);
  ctx.closePath();
  ctx.fillStyle = ghost ? 'rgba(8,51,68,0.85)' : '#0f172a';
  ctx.fill();
  ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(103,232,249,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // helmet vent
  ctx.fillStyle = ghost ? '#a5f3fc' : 'rgba(0,0,0,0.4)';
  ctx.fillRect(headX - 9, headY - 4, 6, 2);
}

/**
 * Draw a fully customized motorcycle + rider, facing right.
 * Origin (x, groundY): rear tire contact patch. Wheelies rotate around this point.
 */
export function drawBike(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale: number,
  opts: BikeDrawOptions,
): void {
  const { frame, visual, ghost = false } = opts;
  const time = opts.time ?? 0;
  const bodyColor = ghost ? '#0e7490' : visual.bodyColor;
  const accent = ghost ? '#67e8f9' : visual.accentColor;
  const accent2 = ghost ? '#a5f3fc' : '#f8fafc';
  const swing = opts.swingarmLengthFactor || 1;
  const frontX = 152 + (swing - 1) * 150;
  const pivotX = 56 + (swing - 1) * 70;
  const handlebarX = frontX - 27;
  const handlebarY = -103;

  // ── Ground underglow & shadow (not rotated) ────────────────────────────────
  ctx.save();
  const shadowWidth = (frontX + 42) * scale;
  if (!ghost) {
    ctx.beginPath();
    ctx.ellipse(x + shadowWidth * 0.44, groundY + 5 * scale, shadowWidth * 0.58, 9 * scale, 0, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
  }
  if (visual.underglowColor && !ghost) {
    const glowX = x + shadowWidth * 0.45;
    const glowY = groundY + 4 * scale;
    const g = ctx.createRadialGradient(glowX, glowY, 2, glowX, glowY, 120 * scale);
    g.addColorStop(0, hexToRgba(visual.underglowColor, 0.55));
    g.addColorStop(0.45, hexToRgba(visual.underglowColor, 0.24));
    g.addColorStop(1, hexToRgba(visual.underglowColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(glowX, glowY, 128 * scale, 26 * scale, 0, 0, TAU);
    ctx.fill();
    // reflection streak on road
    const rg = ctx.createLinearGradient(glowX, glowY, glowX, glowY + 46 * scale);
    rg.addColorStop(0, hexToRgba(visual.underglowColor, 0.3));
    rg.addColorStop(1, hexToRgba(visual.underglowColor, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(glowX, glowY + 18 * scale, 95 * scale, 34 * scale, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x, groundY);
  ctx.rotate((-opts.wheelieAngle * Math.PI) / 180);
  ctx.scale(scale, scale);
  if (ghost) {
    ctx.globalAlpha = 0.64;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
  }

  const R = 26;
  const rearCy = -R;
  const frontCy = -R;

  // ── Wheels ─────────────────────────────────────────────────────────────────
  drawRim(ctx, 0, rearCy, R, opts.wheelRotation, visual.rimStyle, accent, ghost);
  drawRim(ctx, frontX, frontCy, R, opts.wheelRotation, visual.rimStyle, accent, ghost);

  // ── Rear fender / hugger ───────────────────────────────────────────────────
  if (frame === 'classic') {
    ctx.beginPath();
    ctx.arc(0, rearCy, R + 5, -2.65, -1.05);
    ctx.strokeStyle = ghost ? '#67e8f9' : '#d4d4d8';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, rearCy, R + 3, -2.5, -1.15);
    ctx.strokeStyle = ghost ? '#0e7490' : shadeColor(bodyColor, -25);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // ── Swingarm + chain ───────────────────────────────────────────────────────
  ctx.strokeStyle = ghost ? '#22d3ee' : '#27272a';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, rearCy);
  ctx.lineTo(pivotX + 9, -36);
  ctx.stroke();
  ctx.strokeStyle = ghost ? '#a5f3fc' : '#71717a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1, rearCy - 2);
  ctx.lineTo(pivotX + 8, -39);
  ctx.stroke();
  // chain
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.55)' : 'rgba(113,113,122,0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, rearCy + 7);
  ctx.lineTo(pivotX + 6, -24);
  ctx.stroke();
  ctx.setLineDash([]);

  // ── Engine block ───────────────────────────────────────────────────────────
  const engineGrad = ctx.createLinearGradient(pivotX, -44, pivotX, -8);
  engineGrad.addColorStop(0, ghost ? '#0e7490' : '#52525b');
  engineGrad.addColorStop(1, ghost ? '#083344' : '#18181b');
  roundedRectPath(ctx, pivotX + 1, -44, 48, 34, 7);
  ctx.fillStyle = engineGrad;
  ctx.fill();
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.7)' : '#27272a';
  ctx.lineWidth = 2;
  ctx.stroke();
  // cooling fins
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.6)' : 'rgba(212,212,216,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(pivotX + 7, -39 + i * 6);
    ctx.lineTo(pivotX + 30, -39 + i * 6);
    ctx.stroke();
  }
  // engine cover circle
  ctx.beginPath();
  ctx.arc(pivotX + 37, -25, 8.5, 0, TAU);
  ctx.fillStyle = ghost ? '#083344' : '#3f3f46';
  ctx.fill();
  ctx.strokeStyle = ghost ? '#a5f3fc' : '#71717a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // hot engine glow
  if ((opts.heat ?? 0) > 85 && !ghost) {
    const heatAlpha = Math.min(0.5, ((opts.heat ?? 0) - 85) / 30);
    const hg = ctx.createRadialGradient(pivotX + 20, -24, 2, pivotX + 20, -24, 34);
    hg.addColorStop(0, `rgba(255,120,40,${heatAlpha})`);
    hg.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(pivotX + 20, -24, 34, 0, TAU);
    ctx.fill();
  }

  // shock absorber
  ctx.strokeStyle = ghost ? '#22d3ee' : accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pivotX + 8, -36);
  ctx.lineTo(pivotX - 8, -72);
  ctx.stroke();
  ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.6)' : '#18181b';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.moveTo(pivotX + 8, -36);
  ctx.lineTo(pivotX - 8, -72);
  ctx.stroke();
  ctx.setLineDash([]);

  const bodyGrad = bodyGradient(ctx, bodyColor, ghost);

  // ── Frame-specific bodywork ────────────────────────────────────────────────
  if (frame === 'wave') {
    // rear tail
    ctx.beginPath();
    ctx.moveTo(-36, -60);
    ctx.quadraticCurveTo(-24, -80, 4, -84);
    ctx.lineTo(68, -82);
    ctx.lineTo(70, -60);
    ctx.lineTo(4, -56);
    ctx.lineTo(-22, -46);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -45);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // step-through main body + leg shield
    ctx.beginPath();
    ctx.moveTo(66, -80);
    ctx.lineTo(128, -98);
    ctx.quadraticCurveTo(146, -94, 148, -82);
    ctx.quadraticCurveTo(146, -56, 126, -38);
    ctx.quadraticCurveTo(108, -26, 90, -30);
    ctx.lineTo(76, -40);
    ctx.lineTo(62, -64);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -45);
    ctx.stroke();

    // inner leg shield dark insert
    ctx.beginPath();
    ctx.moveTo(116, -84);
    ctx.quadraticCurveTo(134, -80, 138, -70);
    ctx.quadraticCurveTo(132, -54, 116, -42);
    ctx.lineTo(104, -46);
    ctx.quadraticCurveTo(118, -60, 116, -84);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(8,51,68,0.7)' : 'rgba(0,0,0,0.2)';
    ctx.fill();

    // front shield accent swoosh
    ctx.beginPath();
    ctx.moveTo(128, -93);
    ctx.quadraticCurveTo(142, -88, 143, -78);
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // small side cover
    ctx.beginPath();
    ctx.moveTo(30, -62);
    ctx.lineTo(66, -68);
    ctx.lineTo(70, -48);
    ctx.lineTo(40, -42);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#0e7490' : shadeColor(bodyColor, -25);
    ctx.fill();

    // seat
    ctx.beginPath();
    ctx.moveTo(-10, -84);
    ctx.quadraticCurveTo(22, -96, 66, -89);
    ctx.lineTo(108, -82);
    ctx.quadraticCurveTo(106, -73, 92, -72);
    ctx.lineTo(38, -72);
    ctx.lineTo(2, -76);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#18181b';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, -80);
    ctx.quadraticCurveTo(40, -86, 100, -80);
    ctx.stroke();

    // handlebar
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#3f3f46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(frontX - 14, -106);
    ctx.lineTo(frontX - 36, -100);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(frontX - 38, -100, 3.2, 0, TAU);
    ctx.fillStyle = '#09090b';
    ctx.fill();

    // fork
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#9ca3af';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(frontX - 13, -98);
    ctx.lineTo(frontX, -R);
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#67e8f9' : '#3f3f46';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(frontX - 4, -62);
    ctx.lineTo(frontX, -R);
    ctx.stroke();

    // front fender
    ctx.beginPath();
    ctx.arc(frontX, frontCy, R + 3.5, -2.6, -1.15);
    ctx.strokeStyle = ghost ? '#67e8f9' : bodyColor;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // round headlight
    ctx.beginPath();
    ctx.arc(frontX + 5, -80, 10.5, 0, TAU);
    ctx.fillStyle = ghost ? '#a5f3fc' : '#1f2937';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(frontX + 6.5, -80, 7.6, 0, TAU);
    const lightOn = opts.throttle !== undefined ? opts.throttle > 0.05 : true;
    ctx.fillStyle = ghost ? '#cffafe' : lightOn ? '#fef3c7' : '#d6d3d1';
    if (!ghost) {
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = lightOn ? 12 : 3;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (frame === 'classic') {
    // long chrome rear fender + tail light
    ctx.beginPath();
    ctx.moveTo(-46, -62);
    ctx.quadraticCurveTo(-34, -82, -4, -86);
    ctx.lineTo(36, -86);
    ctx.lineTo(38, -72);
    ctx.lineTo(2, -72);
    ctx.lineTo(-24, -58);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -45);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // chrome grab rail
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#d4d4d8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-40, -72);
    ctx.quadraticCurveTo(-18, -91, 24, -90);
    ctx.stroke();

    // tail light
    ctx.beginPath();
    ctx.ellipse(-45, -65, 4.5, 6.5, -0.25, 0, TAU);
    ctx.fillStyle = '#ef4444';
    if (!ghost) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 12;
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    // classic teardrop tank
    ctx.beginPath();
    ctx.moveTo(64, -78);
    ctx.quadraticCurveTo(78, -96, 106, -90);
    ctx.quadraticCurveTo(128, -86, 132, -72);
    ctx.quadraticCurveTo(124, -54, 98, -55);
    ctx.quadraticCurveTo(76, -56, 62, -68);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : '#e5e7eb';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // tank knee pad
    ctx.beginPath();
    ctx.ellipse(104, -70, 13, 8, -0.15, 0, TAU);
    ctx.fillStyle = ghost ? 'rgba(8,51,68,0.6)' : 'rgba(0,0,0,0.28)';
    ctx.fill();
    // exposed frame tube
    ctx.strokeStyle = ghost ? '#67e8f9' : '#52525b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pivotX, -46);
    ctx.quadraticCurveTo(52, -68, 66, -82);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(64, -70);
    ctx.lineTo(128, -86);
    ctx.stroke();

    // side cover
    roundedRectPath(ctx, 34, -66, 30, 24, 6);
    ctx.fillStyle = ghost ? '#0e7490' : shadeColor(bodyColor, -18);
    ctx.fill();
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.6)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // long bench seat (brown leather)
    ctx.beginPath();
    ctx.moveTo(-6, -85);
    ctx.quadraticCurveTo(16, -96, 60, -89);
    ctx.lineTo(98, -82);
    ctx.quadraticCurveTo(98, -73, 86, -72);
    ctx.lineTo(18, -73);
    ctx.quadraticCurveTo(0, -75, -6, -81);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#33231a';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, -83);
    ctx.quadraticCurveTo(30, -89, 88, -80);
    ctx.stroke();
    ctx.setLineDash([]);

    // chrome front fender
    ctx.beginPath();
    ctx.arc(frontX, frontCy, R + 4.5, -2.78, -1.0);
    ctx.strokeStyle = ghost ? '#67e8f9' : '#e4e4e7';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // fork chrome
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#d4d4d8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(frontX - 15, -102);
    ctx.lineTo(frontX, -R);
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#67e8f9' : '#71717a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(frontX - 4, -62);
    ctx.lineTo(frontX, -R);
    ctx.stroke();

    // handlebar
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#d4d4d8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(frontX - 16, -108);
    ctx.lineTo(frontX - 37, -103);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(frontX - 39, -103, 3.3, 0, TAU);
    ctx.fillStyle = '#09090b';
    ctx.fill();

    // big round chrome headlight
    ctx.beginPath();
    ctx.arc(frontX + 7, -82, 13.5, 0, TAU);
    ctx.fillStyle = ghost ? '#67e8f9' : '#d4d4d8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(frontX + 8.5, -82, 10.2, 0, TAU);
    ctx.fillStyle = ghost ? '#cffafe' : '#fef9c3';
    if (!ghost) {
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = 18;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ghost ? 'rgba(165,243,252,0.6)' : 'rgba(63,63,70,0.7)';
    ctx.lineWidth = 1.2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(frontX + 8.5 + i * 3.2, -89);
      ctx.lineTo(frontX + 8.5 + i * 3.2, -75);
      ctx.stroke();
    }
  } else if (frame === 'x150') {
    // sharp tail
    ctx.beginPath();
    ctx.moveTo(-42, -68);
    ctx.lineTo(-10, -88);
    ctx.lineTo(46, -86);
    ctx.lineTo(56, -68);
    ctx.lineTo(4, -58);
    ctx.lineTo(-28, -46);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -48);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // tail accent slash
    ctx.beginPath();
    ctx.moveTo(-24, -76);
    ctx.lineTo(14, -82);
    ctx.lineTo(20, -70);
    ctx.lineTo(-16, -62);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.6)' : hexToRgba(accent, 0.9);
    ctx.fill();

    // angular tank shroud
    ctx.beginPath();
    ctx.moveTo(54, -82);
    ctx.lineTo(96, -98);
    ctx.lineTo(138, -92);
    ctx.lineTo(144, -74);
    ctx.lineTo(118, -52);
    ctx.lineTo(88, -50);
    ctx.lineTo(62, -64);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -48);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // vent insert
    ctx.beginPath();
    ctx.moveTo(94, -78);
    ctx.lineTo(126, -84);
    ctx.lineTo(134, -74);
    ctx.lineTo(114, -60);
    ctx.lineTo(96, -64);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(8,51,68,0.7)' : 'rgba(0,0,0,0.32)';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(100 + i * 8, -73 + i * 2);
      ctx.lineTo(126 + i * 2, -78 + i * 2);
      ctx.stroke();
    }

    // underbelly / belly pan
    ctx.beginPath();
    ctx.moveTo(60, -44);
    ctx.lineTo(104, -48);
    ctx.lineTo(126, -32);
    ctx.lineTo(102, -17);
    ctx.lineTo(66, -23);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#1f2937';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(72, -26);
    ctx.lineTo(104, -20);
    ctx.stroke();

    // step seat
    ctx.beginPath();
    ctx.moveTo(2, -86);
    ctx.quadraticCurveTo(34, -94, 76, -86);
    ctx.lineTo(86, -78);
    ctx.lineTo(72, -70);
    ctx.lineTo(12, -74);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#131316';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, -82);
    ctx.lineTo(72, -81);
    ctx.stroke();

    // aggressive front cowl
    ctx.beginPath();
    ctx.moveTo(126, -99);
    ctx.lineTo(154, -108);
    ctx.lineTo(172, -93);
    ctx.lineTo(167, -74);
    ctx.lineTo(145, -63);
    ctx.lineTo(128, -71);
    ctx.lineTo(121, -86);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -48);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // windscreen
    ctx.beginPath();
    ctx.moveTo(150, -108);
    ctx.lineTo(163, -122);
    ctx.lineTo(172, -104);
    ctx.lineTo(159, -108);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.45)' : 'rgba(125,211,252,0.28)';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(224,242,254,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // LED headlight
    ctx.beginPath();
    ctx.moveTo(149, -92);
    ctx.lineTo(168, -88);
    ctx.lineTo(166, -80);
    ctx.lineTo(148, -83);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#cffafe' : '#e0f2fe';
    if (!ghost) {
      ctx.shadowColor = '#7dd3fc';
      ctx.shadowBlur = 16;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    // accent slash on cowl
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(132, -82);
    ctx.lineTo(150, -72);
    ctx.stroke();

    // handlebar / triple clamp
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#27272a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(frontX - 10, -104);
    ctx.lineTo(frontX - 32, -99);
    ctx.stroke();
    ctx.fillStyle = ghost ? '#a5f3fc' : '#18181b';
    ctx.beginPath();
    ctx.arc(frontX - 34, -99, 3.4, 0, TAU);
    ctx.fill();

    // USD fork
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#d4d4d8';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(frontX - 12, -96);
    ctx.lineTo(frontX - 2, -58);
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(frontX - 2, -58);
    ctx.lineTo(frontX, -R);
    ctx.stroke();

    // front fender
    ctx.beginPath();
    ctx.arc(frontX, frontCy, R + 4, -2.5, -1.15);
    ctx.strokeStyle = ghost ? '#67e8f9' : bodyColor;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    // sonic 150R — full fairing hyper underbone
    // sharp tail
    ctx.beginPath();
    ctx.moveTo(-48, -66);
    ctx.lineTo(-14, -92);
    ctx.lineTo(52, -88);
    ctx.lineTo(60, -68);
    ctx.lineTo(4, -56);
    ctx.lineTo(-30, -43);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -50);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // tail fin accent
    ctx.beginPath();
    ctx.moveTo(-34, -68);
    ctx.lineTo(-14, -86);
    ctx.lineTo(6, -82);
    ctx.lineTo(-12, -58);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.6)' : accent;
    ctx.fill();

    // side fairing / winglet
    ctx.beginPath();
    ctx.moveTo(76, -56);
    ctx.lineTo(126, -62);
    ctx.lineTo(136, -48);
    ctx.lineTo(112, -37);
    ctx.lineTo(84, -41);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#18181b';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(88, -50);
    ctx.lineTo(124, -53);
    ctx.stroke();

    // huge front fairing
    ctx.beginPath();
    ctx.moveTo(62, -80);
    ctx.lineTo(96, -102);
    ctx.lineTo(140, -116);
    ctx.lineTo(172, -106);
    ctx.quadraticCurveTo(184, -94, 180, -82);
    ctx.quadraticCurveTo(172, -62, 148, -48);
    ctx.lineTo(112, -45);
    ctx.lineTo(84, -58);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : shadeColor(bodyColor, -50);
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // dark beltline
    ctx.beginPath();
    ctx.moveTo(96, -86);
    ctx.quadraticCurveTo(136, -96, 176, -88);
    ctx.strokeStyle = ghost ? 'rgba(8,51,68,0.8)' : 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();

    // winglet black fin
    ctx.beginPath();
    ctx.moveTo(150, -60);
    ctx.lineTo(186, -52);
    ctx.lineTo(176, -44);
    ctx.lineTo(142, -48);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#0e7490' : '#18181b';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // windscreen
    ctx.beginPath();
    ctx.moveTo(142, -116);
    ctx.quadraticCurveTo(152, -136, 170, -128);
    ctx.lineTo(180, -104);
    ctx.quadraticCurveTo(160, -110, 142, -116);
    ctx.closePath();
    ctx.fillStyle = ghost ? 'rgba(165,243,252,0.5)' : 'rgba(56,189,248,0.25)';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#a5f3fc' : 'rgba(224,242,254,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // twin LED eyes
    ctx.fillStyle = ghost ? '#cffafe' : '#e0f2fe';
    if (!ghost) {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    ctx.moveTo(152, -96);
    ctx.lineTo(176, -91);
    ctx.lineTo(175, -86);
    ctx.lineTo(150, -90);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(146, -86);
    ctx.lineTo(170, -82);
    ctx.lineTo(168, -77);
    ctx.lineTo(144, -81);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // DRL accent slash
    ctx.strokeStyle = ghost ? '#a5f3fc' : accent;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(120, -84);
    ctx.quadraticCurveTo(140, -66, 162, -58);
    ctx.stroke();

    // belly pan
    ctx.beginPath();
    ctx.moveTo(62, -42);
    ctx.lineTo(110, -44);
    ctx.lineTo(130, -30);
    ctx.lineTo(104, -15);
    ctx.lineTo(68, -22);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#18181b';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // seat
    ctx.beginPath();
    ctx.moveTo(0, -84);
    ctx.quadraticCurveTo(32, -94, 78, -84);
    ctx.lineTo(92, -76);
    ctx.lineTo(74, -68);
    ctx.lineTo(14, -72);
    ctx.closePath();
    ctx.fillStyle = ghost ? '#083344' : '#131316';
    ctx.fill();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(6, -80);
    ctx.lineTo(76, -79);
    ctx.stroke();

    // fork visible below fairing
    ctx.strokeStyle = ghost ? '#a5f3fc' : '#d4d4d8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(frontX - 6, -62);
    ctx.lineTo(frontX, -R);
    ctx.stroke();
    ctx.strokeStyle = ghost ? '#67e8f9' : accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(frontX - 4, -48);
    ctx.lineTo(frontX, -R);
    ctx.stroke();
  }

  // ── Decals ─────────────────────────────────────────────────────────────────
  if (!ghost) {
    drawDecals(ctx, visual.decalStyle, accent, accent2, ghost);
  } else {
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawDecals(ctx, visual.decalStyle === 'none' ? 'stripe' : visual.decalStyle, accent, accent2, true);
    ctx.restore();
  }

  // ── Exhaust ────────────────────────────────────────────────────────────────
  drawExhaust(ctx, visual.exhaustStyle, frontX, pivotX, ghost, time, opts.nosActive ?? false, accent);

  // ── Tail light ─────────────────────────────────────────────────────────────
  ctx.beginPath();
  ctx.ellipse(-41, -63, 4.2, 5.6, -0.25, 0, TAU);
  ctx.fillStyle = '#ef4444';
  if (!ghost) {
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 11;
  }
  ctx.fill();
  ctx.shadowBlur = 0;

  // ── Rider ──────────────────────────────────────────────────────────────────
  drawRider(ctx, {
    tuck: opts.tuck,
    ghost,
    handlebarX,
    handlebarY,
    bodyColor,
    accent,
  });

  if (ghost) {
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Draw an atmospheric neon showroom preview for the garage canvas. */
export function drawGaragePreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: BikeDrawOptions,
  elapsed: number,
  timeOfDay: TimeOfDay = 'night',
): void {
  const w = width;
  const h = height;
  ctx.clearRect(0, 0, w, h);

  // background gradient shifts smoothly by time of day
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (timeOfDay === 'morning') {
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.5, '#334155');
    bg.addColorStop(0.79, '#1f2430');
    bg.addColorStop(1, '#0c0f16');
  } else if (timeOfDay === 'afternoon') {
    bg.addColorStop(0, '#2a1828');
    bg.addColorStop(0.48, '#4a2530');
    bg.addColorStop(0.79, '#241a24');
    bg.addColorStop(1, '#0b080d');
  } else if (timeOfDay === 'evening') {
    bg.addColorStop(0, '#0f1328');
    bg.addColorStop(0.52, '#1d1b38');
    bg.addColorStop(0.79, '#181826');
    bg.addColorStop(1, '#07070c');
  } else {
    bg.addColorStop(0, '#07070b');
    bg.addColorStop(0.52, '#10121c');
    bg.addColorStop(0.79, '#161621');
    bg.addColorStop(1, '#060609');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const floorY = h * 0.79;

  // subtle architectural wall ribs
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  const ribSpacing = Math.max(36, w / 16);
  for (let x = 0; x < w; x += ribSpacing) {
    ctx.fillRect(x, 0, 1.5, floorY);
  }
  ctx.restore();

  // ambient colored wall wash
  ctx.save();
  const glowA = ctx.createLinearGradient(0, 0, w, h);
  glowA.addColorStop(0, 'rgba(249,115,22,0.16)');
  glowA.addColorStop(0.45, 'rgba(6,182,212,0.07)');
  glowA.addColorStop(1, 'rgba(139,92,246,0.14)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, w, floorY);

  // overhead studio softbox bar
  const boxW = Math.min(w * 0.56, 360);
  const boxX = (w - boxW) / 2;
  const boxY = Math.max(12, h * 0.05);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.shadowColor = '#f8fafc';
  ctx.shadowBlur = 22;
  ctx.fillRect(boxX, boxY, boxW, 4);
  ctx.shadowBlur = 0;

  // volumetric spotlight cone from softbox onto the bike
  const beam = ctx.createLinearGradient(w * 0.5, boxY, w * 0.5, floorY + 20);
  beam.addColorStop(0, 'rgba(248,250,252,0.14)');
  beam.addColorStop(0.55, 'rgba(248,250,252,0.04)');
  beam.addColorStop(1, 'rgba(248,250,252,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(boxX, boxY + 4);
  ctx.lineTo(boxX + boxW, boxY + 4);
  ctx.lineTo(w * 0.86, floorY + 12);
  ctx.lineTo(w * 0.14, floorY + 12);
  ctx.closePath();
  ctx.fill();

  // neon back wall strips
  const lineY = h * 0.21;
  ctx.strokeStyle = 'rgba(249,115,22,0.42)';
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(w * 0.07, lineY);
  ctx.lineTo(w * 0.93, lineY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(6,182,212,0.34)';
  ctx.shadowColor = '#06b6d4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.15, lineY + 11);
  ctx.lineTo(w * 0.85, lineY + 11);
  ctx.stroke();
  ctx.restore();

  // subtle drifting showroom dust motes
  ctx.save();
  for (let i = 0; i < 18; i += 1) {
    const px = ((i * 73.1 + elapsed * (4 + (i % 3) * 2)) % (w + 40)) - 20;
    const py = h * 0.12 + ((i * 41.7 + Math.sin(elapsed * 0.7 + i) * 14) % (floorY * 0.82));
    const r = 0.8 + (i % 3) * 0.5;
    const alpha = 0.14 + 0.12 * Math.sin(elapsed * 1.4 + i * 1.9);
    ctx.fillStyle = `rgba(248,250,252,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // glossy showroom floor
  const floor = ctx.createLinearGradient(0, floorY, 0, h);
  floor.addColorStop(0, '#1c1d28');
  floor.addColorStop(0.28, '#12131a');
  floor.addColorStop(1, '#060609');
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY, w, h - floorY);

  // horizon seam highlight
  const seam = ctx.createLinearGradient(0, 0, w, 0);
  seam.addColorStop(0, 'rgba(255,255,255,0)');
  seam.addColorStop(0.5, 'rgba(249,115,22,0.22)');
  seam.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = seam;
  ctx.fillRect(0, floorY - 1, w, 2);

  // perspective floor grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = -5; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * w * 0.075, floorY);
    ctx.lineTo(w / 2 + i * w * 0.28, h);
    ctx.stroke();
  }
  for (let i = 1; i <= 4; i += 1) {
    const y = floorY + ((h - floorY) * i * i) / 18;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // rim light halo behind bike
  const backGlow = ctx.createRadialGradient(w * 0.5, h * 0.55, 8, w * 0.5, h * 0.55, w * 0.46);
  backGlow.addColorStop(0, hexToRgba(opts.visual.bodyColor, 0.28));
  backGlow.addColorStop(0.55, hexToRgba(opts.visual.accentColor, 0.06));
  backGlow.addColorStop(1, hexToRgba(opts.visual.bodyColor, 0));
  ctx.fillStyle = backGlow;
  ctx.fillRect(0, 0, w, h);

  const scale = Math.max(0.72, Math.min(1.55, w / 470));
  const swing = opts.swingarmLengthFactor || 1;
  const bikeLen = (152 + (swing - 1) * 150 + 70) * scale;
  const originX = w * 0.5 - bikeLen * 0.47;
  const groundY = floorY + (h - floorY) * 0.04;

  // grounded shadow ellipse on the showroom floor
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    w * 0.5,
    groundY + 4 * scale,
    12 * scale,
    w * 0.5,
    groundY + 4 * scale,
    bikeLen * 0.52,
  );
  shadowGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  shadowGrad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, groundY + 4 * scale, bikeLen * 0.52, 14 * scale, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // underglow reflection pool on polished floor
  if (opts.visual.underglowColor) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const uGlow = ctx.createRadialGradient(
      w * 0.5,
      groundY + 8 * scale,
      4 * scale,
      w * 0.5,
      groundY + 8 * scale,
      bikeLen * 0.42,
    );
    uGlow.addColorStop(0, hexToRgba(opts.visual.underglowColor, 0.34));
    uGlow.addColorStop(0.6, hexToRgba(opts.visual.underglowColor, 0.1));
    uGlow.addColorStop(1, hexToRgba(opts.visual.underglowColor, 0));
    ctx.fillStyle = uGlow;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, groundY + 8 * scale, bikeLen * 0.42, 18 * scale, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // subtle breathing float
  const bob = Math.sin(elapsed * 1.4) * 1.2;
  drawBike(ctx, originX, groundY + bob, scale, {
    ...opts,
    wheelRotation: opts.wheelRotation + elapsed * 0.15,
    wheelieAngle: 0,
    tuck: false,
    time: elapsed,
    throttle: 0.2,
    heat: 0,
  });

  // soft floor reflection bar matching bike paint
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bar = ctx.createLinearGradient(originX, 0, originX + bikeLen, 0);
  bar.addColorStop(0, 'rgba(0,0,0,0)');
  bar.addColorStop(0.5, hexToRgba(opts.visual.bodyColor, 0.22));
  bar.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bar;
  ctx.fillRect(originX, groundY + 6 * scale, bikeLen, 6 * scale);
  ctx.restore();

  // subtle vignette for studio depth
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

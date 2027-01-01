// Everything that moves: water, slope arrows, mechanisms, cup, ball and aim.

import { MARK_COLORS } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  type JumpForecast,
  BALL_R,
  CUP_R,
  TRAIN_CAR_R,
  doorOpening,
  paddleAngle,
  pendulumAt,
  sliderAt,
  trainCar,
  type Ball,
} from '../logic/physics';
import type { Hole, Mechanism, Vec } from '../logic/types';
import type { BallSkin } from '../content/balls';
import { paintBar, trace, traceSoft, greensPath } from './course';
import type { Theme } from './themes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

/** High contrast: rings every pond, since the ball cannot be hit out of one. */
export function drawHazardEdges(ctx: Ctx, hole: Hole): void {
  if (!getPlayerSettings().highContrast) return;
  ctx.save();
  greensPath(ctx, hole);
  ctx.clip();
  for (const patch of hole.patches ?? []) {
    if (patch.kind !== 'water') continue;
    traceSoft(ctx, patch.poly);
    ctx.setLineDash([]);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.setLineDash([10, 6]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = MARK_COLORS.danger;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWater(ctx: Ctx, hole: Hole, t: number): void {
  for (const patch of hole.patches ?? []) {
    if (patch.kind !== 'water') continue;
    ctx.save();
    greensPath(ctx, hole);
    ctx.clip();
    traceSoft(ctx, patch.poly);
    ctx.clip();
    const xs = patch.poly.map(v => v.x);
    const ys = patch.poly.map(v => v.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    ctx.strokeStyle = 'rgba(220, 246, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let y = y0 + 14, row = 0; y < y1; y += 24, row++) {
      const drift = ((t * 14 + row * 37) % 60) - 60;
      for (let x = x0 + drift; x < x1; x += 60) {
        const lift = Math.sin(t * 2 + row + x * 0.05) * 2;
        ctx.beginPath();
        ctx.moveTo(x, y + lift);
        ctx.quadraticCurveTo(x + 9, y - 5 + lift, x + 18, y + lift);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Bridges sit over the water.
    for (const b of hole.bridges ?? []) {
      ctx.fillStyle = '#c98f55';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let x = b.x; x < b.x + b.w; x += 18) {
        ctx.fillStyle = 'rgba(80, 45, 15, 0.45)';
        ctx.fillRect(x, b.y, 2, b.h);
      }
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(b.x, b.y - 2, b.w, 4);
      ctx.fillRect(b.x, b.y + b.h - 2, b.w, 4);
    }
  }
}

function chevron(ctx: Ctx, x: number, y: number, ux: number, uy: number, size: number, alpha: number): void {
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - ux * size - uy * size, y - uy * size + ux * size);
  ctx.lineTo(x, y);
  ctx.lineTo(x - ux * size + uy * size, y - uy * size - ux * size);
  ctx.stroke();
}

/** Arrows that slide downhill, faster where the ground is steeper. */
export function drawSlopeFlow(ctx: Ctx, hole: Hole, t: number): void {
  for (const s of hole.slopes ?? []) {
    if (s.kind === 'mound') {
      const out = s.push > 0 ? 1 : -1;
      const rate = Math.abs(s.push) / 260;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.39;
        const k = (((t * rate + i * 0.13) % 1) + 1) % 1;
        const f = out > 0 ? 0.2 + k * 0.66 : 0.86 - k * 0.6;
        chevron(
          ctx,
          s.x + Math.cos(a) * s.r * f,
          s.y + Math.sin(a) * s.r * f,
          Math.cos(a) * out,
          Math.sin(a) * out,
          5.5,
          0.75 * Math.sin(k * Math.PI)
        );
      }
    } else {
      const len = Math.hypot(s.gx, s.gy) || 1;
      const ux = s.gx / len;
      const uy = s.gy / len;
      const rate = len / 110;
      for (let ix = 0.5; ix * 46 < s.rect.w; ix++) {
        for (let iy = 0.5; iy * 46 < s.rect.h; iy++) {
          const k = ((t * rate + (ix + iy) * 0.21) % 1 + 1) % 1;
          chevron(
            ctx,
            s.rect.x + ix * 46 + ux * (k - 0.5) * 26,
            s.rect.y + iy * 46 + uy * (k - 0.5) * 26,
            ux,
            uy,
            6,
            0.7 * Math.sin(k * Math.PI)
          );
        }
      }
    }
  }
}

export function drawTunnels(ctx: Ctx, hole: Hole, theme: Theme, t: number): void {
  for (const pipe of hole.tunnels ?? []) {
    // The run of pipe under the felt, so it is plain where a ball will surface.
    ctx.strokeStyle = 'rgba(8,20,10,0.22)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 17]);
    ctx.lineDashOffset = -t * 26;
    ctx.beginPath();
    ctx.moveTo(pipe.in.x, pipe.in.y);
    ctx.lineTo(pipe.out.x, pipe.out.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    for (const [end, entry] of [[pipe.in, true], [pipe.out, false]] as const) {
      // A bolted collar, unlike the cup, which is flush and flagged.
      disc(ctx, end.x + 3, end.y + 6, 22, 'rgba(0,0,0,0.28)');
      disc(ctx, end.x, end.y + 2, 22, theme.railDark);
      disc(ctx, end.x, end.y - 1, 21, theme.accent);
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.5;
        disc(ctx, end.x + Math.cos(a) * 17.5, end.y - 1 + Math.sin(a) * 17.5, 2, '#fff6e2');
      }
      disc(ctx, end.x, end.y - 1, 14, '#8b95a5');
      disc(ctx, end.x, end.y, 12, '#14100f');
      ctx.strokeStyle = '#fff6e2';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      // The mouth swirls inward; the outlet shows which way it spits.
      if (entry) {
        for (let i = 0; i < 3; i++) {
          const a = t * 3 + (i * TAU) / 3;
          ctx.moveTo(end.x + Math.cos(a) * 9, end.y + Math.sin(a) * 9);
          ctx.arc(end.x, end.y, 9, a, a + 0.9);
        }
        ctx.stroke();
      } else {
        const ux = Math.cos(pipe.angle);
        const uy = Math.sin(pipe.angle);
        ctx.moveTo(end.x + ux * 25 - uy * 8, end.y + uy * 25 + ux * 8);
        ctx.lineTo(end.x + ux * 35, end.y + uy * 35);
        ctx.lineTo(end.x + ux * 25 + uy * 8, end.y + uy * 25 - ux * 8);
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
  }
}

export function drawBumpers(ctx: Ctx, hole: Hole, theme: Theme, flash: readonly number[]): void {
  const list = hole.bumpers ?? [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const hot = Math.max(0, flash[i] ?? 0);
    const { reducedMotion, flashes } = getPlayerSettings();
    // A struck bumper swells; with Reduce motion it lights instead, if it may.
    const r = b.r * (1 + (reducedMotion ? 0 : hot * 0.22));
    disc(ctx, b.x + 5, b.y + 8, r, 'rgba(20,10,0,0.28)');
    disc(ctx, b.x, b.y + 2, r, theme.railDark);
    disc(ctx, b.x, b.y - 2, r - 1, b.kick ? theme.accent : theme.rail);
    disc(ctx, b.x, b.y - 3, r * 0.64, hot > 0 && flashes ? '#fff7d1' : '#fdf6e6');
    disc(ctx, b.x, b.y - 3, r * 0.36, b.kick ? theme.accent : theme.railDark);
    disc(ctx, b.x - r * 0.32, b.y - r * 0.4 - 2, r * 0.14, 'rgba(255,255,255,0.85)');
  }
}

function drawSlider(ctx: Ctx, m: Extract<Mechanism, { kind: 'slider' }>, theme: Theme, t: number): void {
  const c = sliderAt(m, t);
  // The slot it rides in.
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.setLineDash([2, 10]);
  ctx.beginPath();
  ctx.moveTo(m.from.x, m.from.y);
  ctx.lineTo(m.to.x, m.to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const x = c.x - m.w / 2;
  const y = c.y - m.h / 2;
  ctx.fillStyle = 'rgba(20,10,0,0.3)';
  ctx.fillRect(x + 7, y + 9, m.w, m.h);
  if (m.look === 'gnome') {
    disc(ctx, c.x, c.y + 6, m.w / 2, '#2f6fbf');
    disc(ctx, c.x, c.y - 4, m.w * 0.34, '#f6c9a4');
    disc(ctx, c.x, c.y + 3, m.w * 0.27, '#f4f1ea');
    ctx.fillStyle = '#d9372c';
    ctx.beginPath();
    ctx.moveTo(c.x - m.w * 0.42, c.y - 8);
    ctx.quadraticCurveTo(c.x - 4, c.y - 14, c.x + 6, c.y - 30);
    ctx.quadraticCurveTo(c.x + 10, c.y - 14, c.x + m.w * 0.42, c.y - 8);
    ctx.closePath();
    ctx.fill();
    disc(ctx, c.x - 4, c.y - 4, 1.8, '#3a2a20');
    disc(ctx, c.x + 4, c.y - 4, 1.8, '#3a2a20');
    disc(ctx, c.x, c.y - 1, 2.6, '#eda882');
    return;
  }
  ctx.fillStyle = theme.accent;
  ctx.fillRect(x, y, m.w, m.h);
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillRect(x, y, m.w, 5);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x, y + m.h - 5, m.w, 5);
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 6, y + 6, m.w - 12, m.h - 12);
}

function drawPaddle(ctx: Ctx, m: Extract<Mechanism, { kind: 'paddle' }>, theme: Theme, t: number): void {
  disc(ctx, m.x, m.y, m.length, 'rgba(0,0,0,0.07)');
  for (let arm = 0; arm < m.arms; arm++) {
    const a = paddleAngle(m, arm, t);
    paintBar(ctx, m, { x: m.x + Math.cos(a) * m.length, y: m.y + Math.sin(a) * m.length }, 5, theme);
  }
  disc(ctx, m.x, m.y, 9, theme.railDark);
  disc(ctx, m.x - 1, m.y - 2, 6, theme.accent);
}

function drawDoor(ctx: Ctx, m: Extract<Mechanism, { kind: 'door' }>, theme: Theme, t: number): void {
  const open = doorOpening(m, t);
  const vertical = Math.abs(m.b.y - m.a.y) > Math.abs(m.b.x - m.a.x);
  const mx = (m.a.x + m.b.x) / 2;
  const len = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  // A lamp over the gap: a ring when shut, a tick when open.
  const lamp = (x: number, y: number) => {
    disc(ctx, x, y, 9, '#2a2420');
    disc(ctx, x, y, 7, open > 0 ? '#5fd36c' : '#f0564a');
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (open > 0) {
      ctx.moveTo(x - 3.5, y);
      ctx.lineTo(x - 1, y + 3);
      ctx.lineTo(x + 4, y - 3);
    } else {
      ctx.moveTo(x - 3, y - 3);
      ctx.lineTo(x + 3, y + 3);
      ctx.moveTo(x + 3, y - 3);
      ctx.lineTo(x - 3, y + 3);
    }
    ctx.stroke();
  };
  if (m.look === 'portcullis') {
    const reach = 1 - open;
    // The sill and posts stay, so the gate is there to be timed even when up.
    ctx.strokeStyle = 'rgba(40, 36, 32, 0.45)';
    ctx.lineWidth = 8;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(m.a.x, m.a.y);
    ctx.lineTo(m.b.x, m.b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const end of [m.a, m.b]) {
      ctx.fillStyle = '#4a4744';
      ctx.fillRect(end.x - 14, end.y - 9, 28, 18);
      ctx.fillStyle = '#d8d5ce';
      ctx.fillRect(end.x - 11, end.y - 7, 22, 6);
    }
    ctx.strokeStyle = '#3d3b39';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(m.a.x, m.a.y);
    ctx.lineTo(m.a.x + (m.b.x - m.a.x) * reach, m.a.y + (m.b.y - m.a.y) * reach);
    ctx.stroke();
    for (let d = 8; d < len * reach; d += 13) {
      const x = m.a.x + ((m.b.x - m.a.x) * d) / len;
      const y = m.a.y + ((m.b.y - m.a.y) * d) / len;
      ctx.fillStyle = '#d8d5ce';
      if (vertical) ctx.fillRect(x - 9, y - 2, 18, 4);
      else ctx.fillRect(x - 2, y - 9, 4, 18);
    }
    lamp(m.a.x, m.a.y - 2);
    return;
  }
  if (m.look === 'drawbridge') {
    const lift = 1 - open;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(mx - 20 + 6, m.a.y + 8, 40, len);
    ctx.fillStyle = '#20394e';
    ctx.fillRect(mx - 16, m.a.y, 32, len);
    // The deck folds up out of the way when open.
    const wide = 10 + 22 * lift;
    ctx.fillStyle = '#b9793f';
    ctx.fillRect(mx - wide / 2, m.a.y, wide, len);
    ctx.fillStyle = '#7d4b22';
    for (let y = m.a.y + 6; y < m.b.y; y += 14) ctx.fillRect(mx - wide / 2, y, wide, 3);
    lamp(mx, m.a.y - 6);
    return;
  }
  // Windmill: the sail that covers the doorway, then the mill over the wall.
  if (open <= 0.98) {
    const reach = 1 - open;
    ctx.fillStyle = '#7a4a26';
    ctx.fillRect(mx - 7, m.a.y, 14, len * reach);
    ctx.fillStyle = '#f7f1e1';
    ctx.fillRect(mx - 4, m.a.y + 3, 8, Math.max(0, len * reach - 6));
  }
  const hx = mx;
  const hy = m.a.y - 46;
  ctx.save();
  ctx.translate(hx, hy + 50);
  ctx.scale(1.22, 1.22);
  ctx.translate(-hx, -(hy + 50));
  ctx.fillStyle = 'rgba(20,10,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(hx + 14, hy + 52, 34, 12, 0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c4483a';
  ctx.beginPath();
  ctx.moveTo(hx - 27, hy + 50);
  ctx.lineTo(hx - 16, hy - 6);
  ctx.lineTo(hx + 16, hy - 6);
  ctx.lineTo(hx + 27, hy + 50);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2685a';
  ctx.beginPath();
  ctx.moveTo(hx - 27, hy + 50);
  ctx.lineTo(hx - 16, hy - 6);
  ctx.lineTo(hx - 6, hy - 6);
  ctx.lineTo(hx - 10, hy + 50);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f6ecd4';
  ctx.beginPath();
  ctx.moveTo(hx - 21, hy - 4);
  ctx.quadraticCurveTo(hx, hy - 34, hx + 21, hy - 4);
  ctx.closePath();
  ctx.fill();
  const spin = (t / m.period) * TAU * 0.5;
  ctx.save();
  ctx.translate(hx, hy + 2);
  ctx.rotate(spin);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    ctx.fillStyle = '#7a4a26';
    ctx.fillRect(0, -2, 44, 4);
    ctx.fillStyle = '#fbf5e6';
    ctx.fillRect(12, 2, 32, 11);
    ctx.fillStyle = 'rgba(122,74,38,0.5)';
    for (let x = 18; x < 44; x += 8) ctx.fillRect(x, 2, 1.5, 11);
  }
  ctx.restore();
  disc(ctx, hx, hy + 2, 6, '#3a2a1c');
  ctx.restore();
  lamp(mx, m.b.y + 8);
}

function drawPendulum(ctx: Ctx, m: Extract<Mechanism, { kind: 'pendulum' }>, theme: Theme, t: number): void {
  const bob = pendulumAt(m, t);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = m.r * 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.length, m.angle - m.swing, m.angle + m.swing);
  ctx.stroke();
  disc(ctx, bob.x + 7, bob.y + 11, m.r, 'rgba(0,0,0,0.28)');
  ctx.strokeStyle = '#4a3b2c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(m.x, m.y);
  ctx.lineTo(bob.x, bob.y);
  ctx.stroke();
  disc(ctx, bob.x, bob.y, m.r, '#55504a');
  disc(ctx, bob.x - 2, bob.y - 3, m.r * 0.72, '#8d877e');
  disc(ctx, bob.x - m.r * 0.35, bob.y - m.r * 0.4, m.r * 0.18, '#ece7dd');
  disc(ctx, m.x, m.y, 9, theme.railDark);
  disc(ctx, m.x - 1, m.y - 2, 5, theme.railLight);
}

function drawTurntable(ctx: Ctx, m: Extract<Mechanism, { kind: 'turntable' }>, theme: Theme, t: number): void {
  disc(ctx, m.x + 4, m.y + 6, m.r + 3, 'rgba(0,0,0,0.25)');
  disc(ctx, m.x, m.y, m.r + 3, theme.railDark);
  disc(ctx, m.x, m.y, m.r - 2, '#3b2d6b');
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(t * m.speed);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6);
    ctx.strokeStyle = i % 2 ? theme.accent : theme.railLight;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.quadraticCurveTo(m.r * 0.55, m.r * 0.05 * Math.sign(m.speed), m.r * 0.78, -m.r * 0.42 * Math.sign(m.speed));
    ctx.stroke();
  }
  ctx.restore();
  disc(ctx, m.x, m.y, 8, theme.railLight);
}

function drawTrain(ctx: Ctx, m: Extract<Mechanism, { kind: 'train' }>, theme: Theme, t: number): void {
  // Sleepers and rails.
  ctx.save();
  trace(ctx, m.track);
  ctx.strokeStyle = 'rgba(90, 58, 30, 0.75)';
  ctx.lineWidth = 20;
  ctx.setLineDash([5, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
  trace(ctx, m.track);
  ctx.strokeStyle = 'rgba(226, 230, 240, 0.85)';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.restore();
  trace(ctx, m.track);
  ctx.strokeStyle = 'rgba(66, 140, 74, 0.92)';
  ctx.lineWidth = 9;
  ctx.stroke();

  const paints = ['#e2493b', '#f2b631', '#2f7de1', '#46a85a', '#9b5cd0'];
  for (let car = m.cars - 1; car >= 0; car--) {
    const c = trainCar(m, car, t);
    disc(ctx, c.x + 5, c.y + 8, TRAIN_CAR_R, 'rgba(0,0,0,0.25)');
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = '#2b2b30';
    for (const x of [-9, 7]) {
      ctx.fillRect(x - 3, -15, 8, 5);
      ctx.fillRect(x - 3, 10, 8, 5);
    }
    ctx.fillStyle = car === 0 ? '#c4302a' : paints[car % paints.length];
    ctx.fillRect(-14, -11, 28, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(-14, -11, 28, 6);
    if (car === 0) {
      disc(ctx, 7, 0, 8, '#31313a');
      disc(ctx, 7, -1, 4, '#70707c');
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(13, -4, 4, 8);
    } else {
      disc(ctx, 0, 0, 5, 'rgba(255,255,255,0.75)');
    }
    ctx.restore();
  }
}

export function drawMechanisms(ctx: Ctx, hole: Hole, theme: Theme, t: number): void {
  for (const m of hole.mechanisms ?? []) {
    if (m.kind === 'slider') drawSlider(ctx, m, theme, t);
    else if (m.kind === 'paddle') drawPaddle(ctx, m, theme, t);
    else if (m.kind === 'door') drawDoor(ctx, m, theme, t);
    else if (m.kind === 'pendulum') drawPendulum(ctx, m, theme, t);
    else if (m.kind === 'turntable') drawTurntable(ctx, m, theme, t);
    else drawTrain(ctx, m, theme, t);
  }
}

export function drawCup(ctx: Ctx, cup: Vec, theme: Theme, t: number, flagLift: number): void {
  disc(ctx, cup.x, cup.y, CUP_R + 3, 'rgba(255,255,255,0.75)');
  disc(ctx, cup.x, cup.y, CUP_R + 0.5, '#0d0b08');
  disc(ctx, cup.x, cup.y + 2.5, CUP_R - 2.5, '#2a241c');
  // The pin lifts out of the way as the ball closes in.
  const lift = flagLift * 34;
  const alpha = 1 - flagLift * 0.5;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cup.x, cup.y);
  ctx.lineTo(cup.x + 30, cup.y + 12);
  ctx.stroke();
  const top = cup.y - 56 - lift;
  ctx.strokeStyle = '#f7f3ea';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cup.x, cup.y - lift);
  ctx.lineTo(cup.x, top);
  ctx.stroke();
  const wave = Math.sin(t * 4) * 3;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.moveTo(cup.x + 1, top);
  ctx.quadraticCurveTo(cup.x + 14, top + 2 + wave, cup.x + 30, top + 8 - wave * 0.5);
  ctx.quadraticCurveTo(cup.x + 14, top + 12 + wave, cup.x + 1, top + 18);
  ctx.closePath();
  ctx.fill();
  disc(ctx, cup.x, top - 2, 3, '#ffd23f');
  ctx.globalAlpha = 1;
}

export function drawBallSkin(ctx: Ctx, x: number, y: number, r: number, skin: BallSkin, roll: number, heading: number): void {
  disc(ctx, x, y, r, skin.shade);
  disc(ctx, x - r * 0.12, y - r * 0.14, r * 0.86, skin.base);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  // The marking scrolls with the roll so speed is visible.
  const span = r * 2.4;
  const shift = ((roll % span) + span) % span;
  ctx.translate(x, y);
  ctx.rotate(heading);
  for (const off of [shift, shift - span]) {
    const cx = off - r * 0.4;
    if (skin.pattern === 'dimple') {
      for (const [dx, dy] of [[0, -r * 0.45], [r * 0.35, r * 0.1], [-r * 0.3, r * 0.42], [r * 0.75, -r * 0.3]]) {
        disc(ctx, cx + dx, dy, r * 0.13, skin.mark);
      }
    } else if (skin.pattern === 'stripe') {
      ctx.fillStyle = skin.mark;
      ctx.fillRect(cx - r * 0.22, -r, r * 0.44, r * 2);
    } else if (skin.pattern === 'star') {
      ctx.fillStyle = skin.mark;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const d = i % 2 ? r * 0.25 : r * 0.62;
        ctx.lineTo(cx + Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.fill();
    } else if (skin.pattern === 'swirl') {
      ctx.strokeStyle = skin.mark;
      ctx.lineWidth = r * 0.22;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.5, -r);
      ctx.bezierCurveTo(cx + r * 0.7, -r * 0.4, cx - r * 0.7, r * 0.4, cx + r * 0.5, r);
      ctx.stroke();
    } else {
      disc(ctx, cx, 0, r * 0.55, skin.mark);
      disc(ctx, cx, -r * 0.18, r * 0.15, skin.shade);
      disc(ctx, cx, r * 0.18, r * 0.18, skin.shade);
    }
  }
  ctx.restore();
  disc(ctx, x - r * 0.34, y - r * 0.38, r * 0.24, 'rgba(255,255,255,0.9)');
}

export function drawBall(ctx: Ctx, ball: Ball, skin: BallSkin, sink: number, cup: Vec, heading: number): void {
  if (ball.pipe >= 0) return;
  let x = ball.x;
  let y = ball.y;
  let r = BALL_R;
  if (ball.sunk) {
    if (sink >= 1) return;
    // Circle the lip once, then drop.
    const spin = sink * 9;
    const rad = (1 - sink) * 5;
    x = cup.x + Math.cos(spin) * rad;
    y = cup.y + Math.sin(spin) * rad + sink * 4;
    r = BALL_R * (1 - sink * 0.55);
  }
  const k = ball.air > 0 && ball.airTime > 0 ? 1 - ball.air / ball.airTime : 0;
  const height = Math.sin(k * Math.PI) * (ball.airTime * 80);
  if (!ball.sunk) disc(ctx, x + 3 + height * 0.3, y + 5, r * (1 - height * 0.006), 'rgba(0,0,0,0.3)');
  drawBallSkin(ctx, x, y - height, r * (1 + height * 0.008), skin, ball.travel, heading);
}

export const FORECAST_LABEL = {
  lands: 'Jump lands here',
  splash: 'Jump splashes!',
  slow: 'Too soft to jump',
} as const;

const FORECAST_COLOR = {
  lands: '#8ff06a',
  splash: '#ff6b5e',
  slow: '#ffd23f',
} as const;

/** The pad's verdict on this putt: the flight, where it comes down, and in words. */
export function drawForecast(
  ctx: Ctx,
  forecast: JumpForecast,
  font: string
): void {
  const { kind, from, to } = forecast;
  const color = FORECAST_COLOR[kind];
  ctx.save();
  ctx.lineCap = 'round';
  if (kind !== 'slow') {
    for (const [width, stroke] of [
      [6, 'rgba(20,20,10,0.55)'],
      [3, color],
    ] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.setLineDash([8, 9]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(
        (from.x + to.x) / 2,
        Math.min(from.y, to.y) - 62,
        to.x,
        to.y
      );
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  for (const [width, stroke] of [
    [7, 'rgba(20,20,10,0.6)'],
    [3.5, color],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    ctx.arc(to.x, to.y, 14, 0, TAU);
    // A tick for safe, a cross for wet: told apart without colour
    if (kind === 'lands') {
      ctx.moveTo(to.x - 6, to.y);
      ctx.lineTo(to.x - 1, to.y + 5);
      ctx.lineTo(to.x + 7, to.y - 5);
    } else if (kind === 'splash') {
      ctx.moveTo(to.x - 6, to.y - 6);
      ctx.lineTo(to.x + 6, to.y + 6);
      ctx.moveTo(to.x + 6, to.y - 6);
      ctx.lineTo(to.x - 6, to.y + 6);
    }
    ctx.stroke();
  }
  const label = FORECAST_LABEL[kind];
  ctx.font = font;
  const w = ctx.measureText(label).width + 22;
  const x = Math.max(w / 2 + 66, Math.min(734 - w / 2, to.x));
  const y = Math.min(540, to.y + 36);
  ctx.fillStyle = 'rgba(28, 22, 14, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 16, w, 32, 9);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

export interface AimState {
  angle: number;
  /** 0..1 */
  power: number;
  /** Power of the previous stroke, as a reference mark. */
  last: number | null;
  dragging: boolean;
  pointer: Vec | null;
}

export const powerColor = (p: number): string => (p < 0.4 ? '#ffffff' : p < 0.75 ? '#ffe066' : '#ff9a3c');

/** Direction dots and a power dial. It shows where you point, not where it goes. */
export function drawAim(ctx: Ctx, ball: Vec, aim: AimState, font: string, t: number): void {
  const ux = Math.cos(aim.angle);
  const uy = Math.sin(aim.angle);
  if (aim.dragging && aim.pointer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(aim.pointer.x, aim.pointer.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(aim.pointer.x, aim.pointer.y, 14, 0, TAU);
    ctx.stroke();
  }
  const reach = 46 + aim.power * 120;
  const march = (t * 26) % 14;
  for (let d = 16 + march; d < reach; d += 14) {
    const fade = 1 - (d / reach) * 0.55;
    ctx.globalAlpha = fade;
    disc(ctx, ball.x + ux * d, ball.y + uy * d, 4.2, 'rgba(20,20,10,0.5)');
    disc(ctx, ball.x + ux * d, ball.y + uy * d, 2.8, powerColor(aim.power));
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = powerColor(aim.power);
  ctx.strokeStyle = 'rgba(20,20,10,0.6)';
  ctx.lineWidth = 2;
  const hx = ball.x + ux * (reach + 9);
  const hy = ball.y + uy * (reach + 9);
  ctx.beginPath();
  ctx.moveTo(hx + ux * 8, hy + uy * 8);
  ctx.lineTo(hx - uy * 7 - ux * 4, hy + ux * 7 - uy * 4);
  ctx.lineTo(hx + uy * 7 - ux * 4, hy - ux * 7 - uy * 4);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();

  // Power dial: an arc round the ball that fills clockwise from the top.
  const R = 24;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(20,20,10,0.45)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, R, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = powerColor(aim.power);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, R, -Math.PI / 2, -Math.PI / 2 + aim.power * TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,20,10,0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 4;
    ctx.beginPath();
    ctx.moveTo(ball.x + Math.cos(a) * (R - 4), ball.y + Math.sin(a) * (R - 4));
    ctx.lineTo(ball.x + Math.cos(a) * (R + 4), ball.y + Math.sin(a) * (R + 4));
    ctx.stroke();
  }
  if (aim.last !== null) {
    const a = -Math.PI / 2 + aim.last * TAU;
    ctx.strokeStyle = '#4ee1ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x + Math.cos(a) * (R - 6), ball.y + Math.sin(a) * (R - 6));
    ctx.lineTo(ball.x + Math.cos(a) * (R + 8), ball.y + Math.sin(a) * (R + 8));
    ctx.stroke();
  }

  // The number sits above the ball (below it when aiming up), clear of the pull.
  const lx = ball.x;
  const above = uy > -0.45 && ball.y - 52 > 84;
  const ly = above ? ball.y - 48 : Math.min(578, ball.y + 48);
  const label = `${Math.round(aim.power * 100)}`;
  ctx.fillStyle = 'rgba(28, 22, 14, 0.82)';
  ctx.beginPath();
  ctx.roundRect(lx - 24, ly - 15, 48, 30, 9);
  ctx.fill();
  ctx.fillStyle = powerColor(aim.power);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, lx, ly + 1);
}

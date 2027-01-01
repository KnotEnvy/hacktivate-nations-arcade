// Everything painted on or standing in the sand that is not a fighter:
// attack warnings, swing trails, traps, the closing ring, crowd gifts.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import { displayFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { chargedHeavy, reachScale, startupOf } from '../sim/fighter';
import { hazardPhase } from '../sim/hazards';
import { clamp, TAU } from '../sim/math';
import type { Fighter, Gift, Hazard, Relic, Shape, World } from '../sim/types';
import { CREAM, CX, CY, INK, SQUASH, sx, sy } from './view';

const DANGER = '#e8323f';

/** Traces a hit shape in floor space, centred on the current origin. */
function trace(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  face: number,
  scale: number,
  grow = 1
): void {
  ctx.beginPath();
  if (shape.t === 'circle') {
    ctx.arc(
      Math.cos(face) * shape.off * scale,
      Math.sin(face) * shape.off * scale,
      shape.r * scale * grow,
      0,
      TAU
    );
  } else if (shape.t === 'arc') {
    ctx.moveTo(0, 0);
    ctx.arc(
      0,
      0,
      shape.reach * scale * grow,
      face - shape.half,
      face + shape.half
    );
    ctx.closePath();
  } else {
    const c = Math.cos(face);
    const s = Math.sin(face);
    const len = shape.len * scale * grow;
    const w = (shape.width * scale) / 2;
    ctx.moveTo(-s * -w, c * -w);
    ctx.lineTo(c * len + s * w, s * len - c * w);
    ctx.lineTo(c * len - s * w, s * len + c * w);
    ctx.lineTo(-s * w, c * w);
    ctx.closePath();
  }
}

/** A warning: the whole footprint, with a fill that reaches the edge on time. */
function warning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shape: Shape,
  face: number,
  scale: number,
  progress: number,
  color: string,
  strong: boolean
): void {
  ctx.save();
  ctx.translate(sx(x), sy(y));
  ctx.scale(1, SQUASH);
  trace(ctx, shape, face, scale);
  ctx.globalAlpha = strong ? 0.18 : 0.12;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = strong ? INK : 'rgba(42,26,48,0.55)';
  ctx.lineWidth = strong ? 4 : 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = strong ? 2.2 : 1.6;
  if (!strong) ctx.setLineDash([9, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  trace(ctx, shape, face, scale, clamp(progress, 0.05, 1));
  ctx.globalAlpha = strong ? 0.42 : 0.34;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawTelegraphs(ctx: CanvasRenderingContext2D, w: World): void {
  for (const f of w.fighters) {
    if (f.state === 'attack' && f.move && !f.isPlayer) {
      const startup = startupOf(f, f.move);
      if (f.t >= startup) continue;
      const heavy = f.move.id === f.loadout.heavy.id;
      const red = !!f.move.unblockable;
      // Quick jabs only get a whisper; committed blows are marked clearly.
      if (!heavy && !red && startup < 0.12) continue;
      warning(
        ctx,
        f.x,
        f.y,
        f.move.shape,
        f.face,
        reachScale(f),
        f.t / startup,
        red ? DANGER : CREAM,
        red || heavy
      );
    } else if (f.state === 'charge') {
      const max = f.loadout.charge;
      const m = chargedHeavy(f, f.charge);
      warning(
        ctx,
        f.x,
        f.y,
        m.shape,
        f.face,
        reachScale(f),
        f.charge / max,
        f.isPlayer ? CREAM : m.unblockable ? DANGER : CREAM,
        !f.isPlayer
      );
    } else if (f.state === 'script' && f.script) {
      f.script.strikes.forEach((s, i) => {
        const warn = s.warn ?? 0;
        if (!warn || f.t >= s.at || f.t < s.at - warn) return;
        const z = f.zones[i];
        const face = (s.anchor === 'self' ? f.face : z.face) + (s.turn ?? 0);
        warning(
          ctx,
          z.x,
          z.y,
          s.shape,
          face,
          reachScale(f),
          (f.t - (s.at - warn)) / warn,
          f.isPlayer ? CREAM : s.hit.unblockable || !s.hit.dmg ? DANGER : CREAM,
          !f.isPlayer
        );
      });
    }
  }
}

/** The smear a weapon leaves while it can actually hit. */
export function drawSwipe(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  color: string
): void {
  if (f.state === 'script' && f.script) {
    f.script.strikes.forEach((s, i) => {
      if (f.t < s.at || f.t > s.at + Math.max(0.16, s.dur)) return;
      if (!s.hit.dmg || s.shape.t !== 'circle') {
        if (s.shape.t === 'line' && s.hit.dmg) beam(ctx, f, i);
        return;
      }
      const z = f.zones[i];
      const k = clamp((f.t - s.at) / Math.max(0.16, s.dur), 0, 1);
      ctx.save();
      ctx.translate(sx(z.x), sy(z.y));
      ctx.scale(1, SQUASH);
      const r = s.shape.r * f.scale;
      const spin = f.t * 17;
      ctx.lineCap = 'round';
      for (let n = 0; n < 3; n++) {
        const a = spin + (n / 3) * TAU;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.82 + n * 0.07), a, a + 1.5);
        ctx.strokeStyle = n === 1 ? color : CREAM;
        ctx.lineWidth = 9 - k * 6;
        ctx.globalAlpha = s.every ? 0.75 : 1 - k * 0.7;
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    });
    return;
  }
  if (f.state !== 'attack' || !f.move) return;
  const m = f.move;
  const startup = startupOf(f, m);
  const after = f.t - startup;
  const linger = m.active + 0.08;
  if (after < 0 || after > linger) return;
  const k = clamp(after / m.active, 0, 1);
  const fade = 1 - clamp((after - m.active) / 0.08, 0, 1);
  const scale = reachScale(f);
  const heavy = m.id === f.loadout.heavy.id;

  ctx.save();
  ctx.translate(sx(f.x), sy(f.y) - 24 * f.scale);
  ctx.scale(1, SQUASH);
  ctx.globalAlpha = 0.85 * fade;
  const s = m.shape;
  if (s.t === 'arc') {
    // Sweeps alternate side to side along the string.
    const dir = f.combo % 2 === 0 ? -1 : 1;
    const from = f.face - s.half * dir;
    const to = from + s.half * 2 * dir * Math.min(1, 0.45 + k * 0.6);
    const outer = s.reach * scale;
    ctx.beginPath();
    ctx.arc(0, 0, outer, from, to, dir < 0);
    ctx.arc(
      Math.cos(f.face) * 5,
      Math.sin(f.face) * 5,
      outer * (heavy ? 0.45 : 0.62),
      to,
      from,
      dir > 0
    );
    ctx.closePath();
    ctx.fillStyle = heavy ? color : CREAM;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = heavy ? CREAM : color;
    ctx.stroke();
  } else if (s.t === 'line') {
    ctx.rotate(f.face);
    const len = s.len * scale * Math.min(1, 0.5 + k * 0.55);
    const half = (s.width * scale) / 2;
    ctx.fillStyle = heavy ? color : CREAM;
    ctx.beginPath();
    ctx.moveTo(14, -half * 0.7);
    ctx.lineTo(len, 0);
    ctx.lineTo(14, half * 0.7);
    ctx.lineTo(30, 0);
    ctx.fill();
    ctx.fillRect(len * 0.3, -half - 2, len * 0.55, 2.4);
    ctx.fillRect(len * 0.42, half, len * 0.45, 2.4);
  } else {
    const cx = Math.cos(f.face) * s.off * scale;
    const cy = Math.sin(f.face) * s.off * scale;
    ctx.translate(0, 24 / SQUASH);
    ctx.beginPath();
    ctx.arc(cx, cy, s.r * scale * (0.55 + k * 0.45), 0, TAU);
    ctx.strokeStyle = heavy ? color : CREAM;
    ctx.lineWidth = 10 - k * 6;
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function beam(ctx: CanvasRenderingContext2D, f: Fighter, i: number): void {
  const s = f.script!.strikes[i];
  const z = f.zones[i];
  if (s.shape.t !== 'line') return;
  ctx.save();
  ctx.translate(sx(z.x), sy(z.y));
  ctx.scale(1, SQUASH);
  ctx.rotate(z.face + (s.turn ?? 0));
  const len = s.shape.len * f.scale;
  const w = s.shape.width * f.scale;
  ctx.fillStyle = CREAM;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(10, -w * 0.45, len, w * 0.9);
  ctx.fillStyle = '#ff7b5a';
  ctx.fillRect(10, -w * 0.2, len, w * 0.4);
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawRing(ctx: CanvasRenderingContext2D, w: World): void {
  if (w.ringRadius >= w.radius - 0.5) {
    // A short flicker warns that it is about to start closing.
    const left = w.ringDelay - w.time;
    if (left > 3 || !blink(Math.floor(left * 4) % 2 ? 0 : 1)) return;
  }
  const r = w.ringRadius;
  ctx.save();
  ctx.translate(CX, CY);
  ctx.scale(1, SQUASH);
  ctx.beginPath();
  ctx.arc(0, 0, w.radius, 0, TAU);
  ctx.arc(0, 0, r - 0.5, 0, TAU, true);
  ctx.fillStyle = 'rgba(190, 38, 52, 0.34)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#ffd9a0';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 10]);
  const idle = idleTime(w.time);
  ctx.lineDashOffset = -idle * 26;
  ctx.stroke();
  ctx.setLineDash([]);
  // Sun teeth biting inward.
  ctx.fillStyle = DANGER;
  for (let i = 0; i < 36; i++) {
    const t = (i / 36) * TAU + idle * 0.15;
    const h = 8 + Math.sin(idle * 6 + i * 2.3) * 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(t - 0.035) * r, Math.sin(t - 0.035) * r);
    ctx.lineTo(Math.cos(t) * (r - h), Math.sin(t) * (r - h));
    ctx.lineTo(Math.cos(t + 0.035) * r, Math.sin(t + 0.035) * r);
    ctx.fill();
  }
  ctx.restore();
}

function floorDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string | null,
  width = 2
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * SQUASH, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** The parts of a trap that lie flat, drawn under the fighters. */
export function drawHazardFloor(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number
): void {
  const x = sx(h.x);
  const y = sy(h.y);
  const phase = hazardPhase(h);
  // Which of its two warning shades a trap shows; the bright one if held.
  const lit = blink(Math.floor(time * 10) % 2 ? 0 : 1) === 1;
  if (h.kind === 'spikes') {
    const jitter = phase === 'warn' ? Math.sin(time * 70) * 1.6 : 0;
    floorDisc(ctx, x + jitter, y, h.r, '#8d7466', INK, 3);
    floorDisc(ctx, x + jitter, y, h.r * 0.74, '#a98f7c', null);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const d = i === 6 ? 0 : h.r * 0.5;
      floorDisc(
        ctx,
        x + jitter + Math.cos(a) * d,
        y + Math.sin(a) * d * SQUASH,
        5,
        INK,
        null
      );
      // A tip left showing, so the plate never reads as a drain.
      const tx = x + jitter + Math.cos(a) * d;
      const ty = y + Math.sin(a) * d * SQUASH;
      ctx.beginPath();
      ctx.moveTo(tx - 3.5, ty + 1);
      ctx.lineTo(tx, ty - (phase === 'warn' ? 11 : 7));
      ctx.lineTo(tx + 3.5, ty + 1);
      ctx.closePath();
      ctx.fillStyle = '#e8e0d4';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
    if (phase === 'warn') {
      ctx.setLineDash([7, 5]);
      floorDisc(
        ctx,
        x,
        y,
        h.r + 5,
        lit ? 'rgba(232,50,63,0.28)' : 'rgba(232,50,63,0.12)',
        DANGER,
        3
      );
      ctx.setLineDash([]);
    }
  } else if (h.kind === 'vent') {
    floorDisc(ctx, x, y, h.r, '#c08a66', '#7a4a44', 3);
    floorDisc(
      ctx,
      x,
      y,
      h.r * 0.74,
      phase === 'idle' ? '#a87359' : lit ? '#ffb057' : '#e0562f',
      null
    );
    ctx.strokeStyle = '#6d4038';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      const w = Math.sqrt(1 - (i / 2.9) ** 2) * h.r * 0.74;
      ctx.beginPath();
      ctx.moveTo(x - w, y + i * 9 * SQUASH * 1.3);
      ctx.lineTo(x + w, y + i * 9 * SQUASH * 1.3);
      ctx.stroke();
    }
    if (phase === 'warn')
      floorDisc(ctx, x, y, h.r + 5, 'rgba(232,50,63,0.14)', DANGER, 2.5);
  } else if (h.kind === 'sink') {
    floorDisc(ctx, x, y, h.r, '#a9c4cf', '#6f8e9c', 2.5);
    floorDisc(ctx, x - 6, y - 3, h.r * 0.7, '#bdd6de', null);
    ctx.strokeStyle = '#f7fbfc';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const k = (time * 0.35 + i / 3) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath();
      ctx.ellipse(x, y, h.r * k, h.r * k * SQUASH, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (h.kind === 'geyser') {
    if (phase === 'idle') return;
    floorDisc(ctx, x, y, h.r, 'rgba(255,255,255,0.45)', DANGER, 3);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = ((i * 7) % 10) / 10;
      const k = (time * 3 + i * 0.37) % 1;
      floorDisc(
        ctx,
        x + Math.cos(a) * h.r * d,
        y + Math.sin(a) * h.r * d * SQUASH - k * 8,
        2 + k * 4,
        '#f4fbff',
        '#6f8e9c',
        1
      );
    }
  } else if (h.kind === 'stone' && phase === 'warn') {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(CX, CY, 330, 330 * SQUASH, 0, 0, TAU);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(1, SQUASH);
    ctx.rotate(h.angle);
    ctx.fillStyle = lit ? 'rgba(232,50,63,0.34)' : 'rgba(232,50,63,0.2)';
    ctx.fillRect(0, -h.r - 8, 820, (h.r + 8) * 2);
    ctx.fillStyle = CREAM;
    for (let d = (time * 220) % 46; d < 820; d += 46) {
      ctx.beginPath();
      ctx.moveTo(d, -13);
      ctx.lineTo(d + 15, 0);
      ctx.lineTo(d, 13);
      ctx.lineTo(d + 6, 0);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Upright parts of a trap; `near` picks the half in front of the post. */
export function drawHazardTop(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number,
  near: boolean
): void {
  const x = sx(h.x);
  const y = sy(h.y);
  const phase = hazardPhase(h);
  ctx.lineCap = 'round';
  if (h.kind === 'sweeper') {
    for (const turn of [0, Math.PI]) {
      const a = h.angle + turn;
      if (Math.sin(a) >= 0 !== near) continue;
      const ex = CX + Math.cos(a) * h.r;
      const ey = CY + Math.sin(a) * h.r * SQUASH - 20;
      for (const [w, color] of [
        [19, INK],
        [14, '#f4ead2'],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(CX, CY - 20);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.strokeStyle = '#a23e48';
      ctx.lineWidth = 14;
      ctx.setLineDash([16, 18]);
      ctx.stroke();
      ctx.setLineDash([]);
      // A rag bag on the tip, so the reach is obvious.
      ctx.beginPath();
      ctx.arc(ex, ey, 12, 0, TAU);
      ctx.fillStyle = '#a23e48';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (near) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 36;
      ctx.beginPath();
      ctx.moveTo(CX, CY);
      ctx.lineTo(CX, CY - 34);
      ctx.stroke();
      ctx.strokeStyle = '#8a5a3b';
      ctx.lineWidth = 31;
      ctx.stroke();
      floorDisc(ctx, CX, CY - 38, 15, '#c9a768', INK, 3);
    }
    return;
  }
  if (!near || phase !== 'on') return;
  if (h.kind === 'spikes') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * TAU;
      const d = i === 8 ? 0 : h.r * 0.56;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * SQUASH;
      ctx.beginPath();
      ctx.moveTo(px - 6, py);
      ctx.lineTo(px, py - 25);
      ctx.lineTo(px + 6, py);
      ctx.closePath();
      ctx.fillStyle = '#e4d3ae';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  } else if (h.kind === 'vent') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      const d = i === 0 ? 0 : h.r * 0.55;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * SQUASH + 4;
      const tall = 34 + Math.sin(time * 23 + i * 2) * 12;
      for (const [s, color] of [
        [1, '#e0462f'],
        [0.6, '#ff9a4d'],
        [0.3, '#fff0b8'],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(px - 11 * s, py);
        ctx.quadraticCurveTo(
          px - 13 * s,
          py - tall * s * 0.6,
          px + 3,
          py - tall * (0.4 + s * 0.7)
        );
        ctx.quadraticCurveTo(px + 13 * s, py - tall * s * 0.5, px + 11 * s, py);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
  } else if (h.kind === 'geyser') {
    for (let i = 0; i < 12; i++) {
      const k = i / 11;
      const r = 17 - k * 9;
      floorDisc(
        ctx,
        x + Math.sin(time * 30 + i) * 5,
        y - k * 86,
        r,
        i % 2 ? '#f4fbff' : '#cfe6ee',
        '#6f8e9c',
        1.5
      );
    }
  } else if (h.kind === 'stone') {
    const roll = time * 14;
    floorDisc(ctx, x, y, h.r * 1.1, 'rgba(42,26,48,0.3)', null);
    const cy = y - h.r * 0.82;
    ctx.beginPath();
    ctx.arc(x, cy, h.r, 0, TAU);
    ctx.fillStyle = '#9b8a86';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, cy, h.r * 0.68, 0, TAU);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = roll * (h.vx >= 0 ? 1 : -1) + (i / 4) * TAU;
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x + Math.cos(a) * h.r * 0.68, cy + Math.sin(a) * h.r * 0.68);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, cy, 6, 0, TAU);
    ctx.fillStyle = '#6b4a3a';
    ctx.fill();
    ctx.stroke();
  }
}

export function drawGift(
  ctx: CanvasRenderingContext2D,
  g: Gift,
  time: number
): void {
  const x = sx(g.x);
  const ground = sy(g.y);
  const height = Math.max(0, g.fall) * 190;
  const y = ground - height - 12 - (g.fall > 0 ? 0 : Math.sin(time * 5) * 2);
  floorDisc(ctx, x, ground, 13, 'rgba(42,26,48,0.28)', null);
  // About to vanish: it blinks, or stands faded when flashes are off.
  const leaving = g.fall <= 0 && g.life < 2.5;
  if (g.fall <= 0) {
    if (leaving && !blink(Math.floor(g.life * 8) % 2 ? 0 : 1)) return;
    const k = (time * 1.4) % 1;
    ctx.globalAlpha = 1 - k;
    floorDisc(ctx, x, ground, 12 + k * 14, 'rgba(0,0,0,0)', CREAM, 2.5);
    ctx.globalAlpha = 1;
  } else {
    // A little cloth canopy on the way down.
    ctx.beginPath();
    ctx.arc(x, y - 22, 17, Math.PI, 0);
    ctx.quadraticCurveTo(x, y - 30, x - 17, y - 22);
    ctx.fillStyle = '#d45d9c';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 22);
    ctx.lineTo(x, y - 7);
    ctx.lineTo(x + 16, y - 22);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (leaving && !getPlayerSettings().flashes) ctx.globalAlpha = 0.55;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  if (g.kind === 'gourd') {
    ctx.fillStyle = '#4fae72';
    ctx.beginPath();
    ctx.arc(x, y + 3, 9.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - 8, 5.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.fillRect(x - 1.6, y - 1, 3.2, 9);
    ctx.fillRect(x - 4.5, y + 2, 9, 3.2);
  } else {
    ctx.fillStyle = '#e0462f';
    ctx.beginPath();
    ctx.rect(x - 10, y - 5, 20, 13);
    ctx.fill();
    ctx.stroke();
    floorDisc(ctx, x, y - 5, 10, CREAM, INK, 2.4);
    ctx.fillStyle = INK;
    ctx.font = displayFont(13, 900);
    ctx.textAlign = 'center';
    ctx.fillText('S', x, y + 7);
  }
  ctx.globalAlpha = 1;
}

/** The prize: a standard in a circle, filling toward whoever holds it. */
export function drawRelic(
  ctx: CanvasRenderingContext2D,
  relic: Relic,
  time: number
): void {
  const x = sx(relic.x);
  const y = sy(relic.y);
  const r = relic.r;
  const hold = Math.abs(relic.hold);
  const tone = relic.hold >= 0 ? '#2fb5a6' : DANGER;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, SQUASH);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = 'rgba(47, 181, 166, 0.16)';
  ctx.fill();
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = -time * 24;
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  if (hold > 0.02) {
    ctx.beginPath();
    ctx.arc(0, 0, r - 7, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(hold, 0, 1));
    ctx.strokeStyle = tone;
    ctx.lineWidth = 8;
    // A rival's hold is broken into dashes, so it is not told by colour alone.
    if (getPlayerSettings().highContrast && relic.hold < 0) {
      ctx.setLineDash([10, 6]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  // The standard itself.
  const bob = Math.sin(time * 3) * 2;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 46);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 46 + bob);
  ctx.lineTo(x + 24, y - 39 + bob);
  ctx.lineTo(x, y - 30 + bob);
  ctx.closePath();
  ctx.fillStyle = '#e2649f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fill();
}

/** A raised guard: a thick bow held toward the threat. */
export function drawGuard(ctx: CanvasRenderingContext2D, f: Fighter): void {
  const r = f.radius + 17;
  ctx.save();
  ctx.translate(sx(f.x), sy(f.y) - 30 * f.scale);
  ctx.scale(1, 0.82);
  for (const [width, color] of [
    [11, INK],
    [6.5, '#bcd0ff'],
    [2, CREAM],
  ] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, r, f.face - 0.95, f.face + 0.95);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/** Ground marks for what a rival brought: a partner, a boon, or rage. */
export function drawBadges(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  if (f.isPlayer || (!f.team && !f.mark && !f.enraged) || f.image) return;
  const x = sx(f.x);
  const y = sy(f.y) + 1;
  const r = f.radius * 1.7;
  if (f.team && f.team < 9) {
    // Partners share a colour and a count of pips.
    const color = f.team === 1 ? '#8fe3d8' : '#ffb3d0';
    for (let i = 0; i < f.team + 1; i++) {
      const a = Math.PI / 2 + (i - f.team / 2) * 0.55;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * SQUASH, 4.5, 0, TAU);
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fill();
    }
  }
  if (f.mark || f.enraged) {
    ctx.strokeStyle = f.enraged ? DANGER : '#bcd0ff';
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + time * (f.enraged ? 4 : 1.2);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * SQUASH);
      ctx.lineTo(x + Math.cos(a) * (r + 9), y + Math.sin(a) * (r + 9) * SQUASH);
      ctx.stroke();
    }
  }
}

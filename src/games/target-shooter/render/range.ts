// The live range: rails, chains, wheels and hatches, and the targets on them,
// drawn far to near so what stands in front is painted last.

import type { DrillRun } from '../core/drill';
import { poseOf } from '../core/pose';
import type { Depth, Pose, Target } from '../core/types';
import type { Stream } from '../content/streams';
import {
  COUNTER_Y,
  drawBeam,
  drawChain,
  drawHatch,
  drawRail,
  drawScreen,
  drawTrolley,
} from './booth';
import {
  bar,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  BULB,
  INK,
  text,
  WOOD,
  WOOD_HI,
  WOOD_LO,
  type Ctx,
} from './kit';
import { sprite, SPRITE_BOX, SPRITE_R } from './sprites';

/** How far below its centre a rail target stands. */
const STEM = 14;
const DEPTHS: readonly Depth[] = [3, 2, 1];

export interface RangeView {
  run: DrillRun;
  time: number;
  highContrast: boolean;
  still: boolean;
  /** Lamps lit by a warning, keyed by "x,y", with time left. */
  lamps: ReadonlyMap<string, number>;
}

/** Draw a target's sprite at `pose`, `scale` times its hit radius. */
export function drawSprite(
  ctx: Ctx,
  target: Target,
  x: number,
  y: number,
  r: number,
  tilt: number,
  squashX = 1,
  squashY = 1
): void {
  const layer = sprite(target.kind, target.decoy, target.id);
  const k = r / SPRITE_R;
  ctx.save();
  ctx.translate(x, y);
  if (tilt) ctx.rotate(tilt);
  ctx.scale(k * squashX, k * squashY);
  ctx.drawImage(
    layer.canvas,
    -SPRITE_BOX / 2,
    -SPRITE_BOX / 2,
    SPRITE_BOX,
    SPRITE_BOX
  );
  ctx.restore();
}

function supports(ctx: Ctx, view: RangeView): void {
  const { run } = view;
  const streams = run.def.phases[run.phase].streams;
  const needsBeam = streams.some(
    s => s.type === 'swing' || hasRopes(s) || (s.type === 'orbit' && s.cy < 280)
  );
  if (needsBeam) drawBeam(ctx);

  for (const stream of streams) {
    if (stream.type === 'orbit') wheel(ctx, view, stream);
    if (stream.type === 'popup') planks(ctx, stream);
    if (stream.type === 'fixed') {
      cabinet(ctx, stream, run.def.id === 'steam-organ');
      shelves(ctx, view, stream);
    }
  }
}

const TIMBER = ['#5a3424', '#3a2016', '#1e0f0a'] as const;

/** A dim leg from something standing down to the counter. */
function post(ctx: Ctx, x: number, from: number, w = 9): void {
  if (from >= COUNTER_Y) return;
  bar(ctx, x - w / 2, from, w, COUNTER_Y - from, TIMBER, 3);
}

/** The shelf each row of pop-ups hides behind. */
function planks(ctx: Ctx, stream: Extract<Stream, { type: 'popup' }>): void {
  const barrel = stream.kinds.length === 1 && stream.kinds[0] === 'bottle';
  const rows = new Map<string, { y: number; xs: number[] }>();
  for (const [x, y, depth] of stream.slots) {
    const scale = depth === 1 ? 1 : depth === 2 ? 0.82 : 0.68;
    const foot = y + 27 * scale + 40 * scale * (barrel ? 1.3 : 0.75);
    const key = `${y}:${depth}`;
    const row = rows.get(key) ?? { y: foot - 2, xs: [] };
    row.xs.push(x);
    rows.set(key, row);
  }
  for (const { y, xs } of rows.values()) {
    const left = Math.min(...xs) - 48;
    const right = Math.max(...xs) + 48;
    post(ctx, left + 8, y);
    post(ctx, right - 8, y);
    bar(ctx, left, y, right - left, 10, [WOOD_HI, WOOD, WOOD_LO], 3);
  }
}

/** The casework behind a bank of little doors. */
function cabinet(
  ctx: Ctx,
  stream: Extract<Stream, { type: 'fixed' }>,
  organ: boolean
): void {
  const doors = stream.items.filter(i => i.shutter);
  if (doors.length < 2) return;
  const xs = doors.map(i => i.x);
  const ys = doors.map(i => i.y);
  const left = Math.min(...xs) - 54;
  const right = Math.max(...xs) + 54;
  const top = Math.min(...ys) - 50;
  const foot = Math.min(COUNTER_Y, Math.max(...ys) + 58);
  const mid = (left + right) / 2;
  post(ctx, left + 18, foot, 14);
  post(ctx, right - 18, foot, 14);
  if (organ) {
    // Pipes standing over the case, tallest at the ends.
    const n = 15;
    for (let i = 0; i < n; i++) {
      const x = left + 14 + (i * (right - left - 40)) / (n - 1);
      const tall = 28 + Math.abs(i - (n - 1) / 2) * 6;
      bar(
        ctx,
        x,
        top - tall,
        12,
        tall + 6,
        ['#a9853f', '#6e4a1c', '#33200c'],
        5
      );
      ctx.fillStyle = INK;
      ctx.fillRect(x + 2, top - 16, 8, 4);
    }
  } else {
    ctx.fillStyle = '#35191f';
    ctx.beginPath();
    ctx.moveTo(left - 14, top + 4);
    ctx.lineTo(mid, top - 58);
    ctx.lineTo(right + 14, top + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = BRASS_LO;
    ctx.lineWidth = 4;
    ctx.stroke();
    // A clock face in the gable.
    ctx.fillStyle = '#c9b494';
    ctx.beginPath();
    ctx.arc(mid, top - 18, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(mid, top - 29);
    ctx.lineTo(mid, top - 18);
    ctx.lineTo(mid + 8, top - 14);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(48, 24, 28, 0.94)';
  ctx.fillRect(left, top, right - left, foot - top);
  ctx.strokeStyle = 'rgba(12, 4, 8, 0.55)';
  ctx.lineWidth = 2;
  for (let x = left + 34; x < right - 8; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, foot);
    ctx.stroke();
  }
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 4;
  ctx.strokeRect(left, top, right - left, foot - top);
}

const hasRopes = (s: Stream): boolean =>
  s.type === 'fixed' && s.items.some(i => i.kind === 'rope');

function trestle(ctx: Ctx, cx: number, cy: number, spread: number): void {
  const mid = (cy + COUNTER_Y) / 2;
  for (const [color, width] of [
    [TIMBER[2], 14],
    [TIMBER[1], 8],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(cx - spread, COUNTER_Y);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + spread, COUNTER_Y);
    ctx.moveTo(cx - spread / 2, mid);
    ctx.lineTo(cx + spread / 2, mid);
    ctx.stroke();
  }
}

function tower(ctx: Ctx, cx: number, cy: number): void {
  ctx.fillStyle = '#35191f';
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy);
  ctx.lineTo(cx - 92, COUNTER_Y);
  ctx.lineTo(cx + 92, COUNTER_Y);
  ctx.lineTo(cx + 34, cy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = TIMBER[0];
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let y = cy + 30; y < COUNTER_Y; y += 30) {
    const w = 34 + (58 * (y - cy)) / (COUNTER_Y - cy);
    ctx.beginPath();
    ctx.moveTo(cx - w, y);
    ctx.lineTo(cx + w, y);
    ctx.stroke();
  }
}

/** Spokes and a hub for anything that goes round. */
function wheel(
  ctx: Ctx,
  view: RangeView,
  stream: Extract<Stream, { type: 'orbit' }>
): void {
  const { run } = view;
  const live = run.targets.filter(
    t => !t.gone && t.motion.type === 'orbit' && t.motion.r === stream.r
  );
  if (!live.length) return;
  const boss = run.def.boss;
  const { cx, cy, r } = stream;
  if (cy < 280 && !boss) drawChain(ctx, cx, 93, cx, cy, 1);
  else if (run.def.id === 'windmill') tower(ctx, cx, cy);
  else trestle(ctx, cx, cy, boss ? r * 0.62 : r * 0.45);
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = boss ? 5 : 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = boss ? 6 : 3.5;
  for (const t of live) {
    const p = poseOf(t, run.movers, run.time);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  const spinner =
    live[0].motion.type === 'orbit'
      ? run.movers.spinners[live[0].motion.spinner]
      : null;
  const hub = boss ? 26 : 14;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spinner?.angle ?? 0);
  ctx.fillStyle = BRASS_LO;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -hub - 6, 8, 10);
  }
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.arc(0, 0, hub, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = BRASS_HI;
  ctx.beginPath();
  ctx.arc(-hub * 0.25, -hub * 0.25, hub * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, hub * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Ledges under standing glass, and rope rigs with their trays. */
function shelves(
  ctx: Ctx,
  view: RangeView,
  stream: Extract<Stream, { type: 'fixed' }>
): void {
  const { run } = view;
  const rope = stream.items.find(i => i.kind === 'rope');
  if (rope) {
    const loads = stream.items.filter(i => i.kind !== 'rope');
    const xs = loads.map(i => i.x);
    const trayY = loads[0].y + 27;
    const left = Math.min(...xs) - 22;
    const right = Math.max(...xs) + 22;
    const up = run.targets.some(
      t => t.kind === 'rope' && t.group === rope.group && !t.gone
    );
    if (!up) return;
    ctx.strokeStyle = '#c9a56a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rope.x, 93);
    ctx.lineTo(rope.x, rope.y);
    ctx.moveTo(rope.x, rope.y);
    ctx.lineTo(left + 4, trayY);
    ctx.moveTo(rope.x, rope.y);
    ctx.lineTo(right - 4, trayY);
    ctx.stroke();
    bar(ctx, left, trayY, right - left, 9, [WOOD_HI, WOOD, WOOD_LO], 3);
    return;
  }
  const rows = new Map<number, number[]>();
  for (const item of stream.items) {
    if (item.kind === 'bottle') {
      const list = rows.get(item.y) ?? [];
      list.push(item.x);
      rows.set(item.y, list);
    } else if (item.kind === 'gear' || item.kind === 'valve') {
      post(ctx, item.x, item.y);
    } else if (item.kind === 'bell') {
      ctx.strokeStyle = BRASS_LO;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(item.x - 34, item.y + 50);
      ctx.quadraticCurveTo(item.x - 40, item.y - 48, item.x, item.y - 44);
      ctx.stroke();
    } else if (item.kind === 'vane' || item.kind === 'hub') {
      post(ctx, item.x, item.y, 13);
    } else if (item.kind === 'deflector') {
      post(ctx, item.x, item.y + 20, 8);
      bar(ctx, item.x - 16, item.y + 24, 32, 7, BRASS_STOPS, 3);
    }
  }
  for (const [y, xs] of rows) {
    if (xs.length < 2) continue;
    const under = y + 26;
    bar(
      ctx,
      Math.min(...xs) - 30,
      under,
      Math.max(...xs) - Math.min(...xs) + 60,
      8,
      [WOOD_HI, WOOD, WOOD_LO],
      3
    );
  }
}

/** Boards with doors behind anything that hides behind a shutter. */
function shutterBox(ctx: Ctx, target: Target, open: number): void {
  if (target.motion.type !== 'fixed') return;
  const { x, y } = target.motion;
  const s = target.r * 1.45;
  if (target.kind === 'hub') {
    ctx.strokeStyle = BRASS_LO;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }
  bar(ctx, x - s, y - s, s * 2, s * 2, [WOOD_HI, WOOD, WOOD_LO], 8);
  ctx.fillStyle = '#160a12';
  ctx.fillRect(x - s + 7, y - s + 7, s * 2 - 14, s * 2 - 14);
  ctx.strokeStyle = open > 0 ? BRASS_HI : BRASS_LO;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - s + 5, y - s + 5, s * 2 - 10, s * 2 - 10);
}

function shutterDoors(ctx: Ctx, target: Target, open: number): void {
  if (target.motion.type !== 'fixed') return;
  const { x, y } = target.motion;
  const s = target.r * 1.45 - 7;
  const w = s * (1 - open);
  if (w < 1) return;
  for (const side of [-1, 1]) {
    const left = side < 0 ? x - s : x + s - w;
    bar(ctx, left, y - s, w, s * 2, [WOOD_HI, WOOD, WOOD_LO], 2);
    ctx.strokeStyle = WOOD_LO;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left + 2, y - s + 4, Math.max(0, w - 4), s * 2 - 8);
    if (w > 9) {
      ctx.fillStyle = BRASS_HI;
      ctx.beginPath();
      ctx.arc(side < 0 ? x - s + w - 6 : x + s - w + 6, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTarget(ctx: Ctx, view: RangeView, t: Target): void {
  const { run, time, still, highContrast } = view;
  const pose = poseOf(t, run.movers, run.time);
  const shut = t.shutter !== null;
  if (!pose.visible && !shut) return;

  const age = run.time - t.born;
  const since = run.time - t.struck;
  // A struck target that is still standing rocks on its mount.
  const flinch = since < 0.35 ? Math.sin(since * 42) * (0.35 - since) : 0;
  const enter = still ? 1 : Math.min(1, 0.55 + age * 3);
  let r =
    t.r * (t.motion.type === 'fixed' || t.motion.type === 'orbit' ? enter : 1);
  let tilt = pose.tilt + flinch;
  let squash = 1;

  if (t.motion.type === 'rail') {
    const rail = run.movers.rails[t.motion.rail];
    const railY = pose.y + t.r + STEM * (t.r / 31);
    drawTrolley(
      ctx,
      pose.x,
      pose.y + t.r * 0.7,
      railY,
      (rail.travelled / 9) * Math.sign(rail.speed),
      t.r / 31
    );
    tilt += still ? 0 : Math.sin(time * 5 + t.id) * 0.03;
  } else if (t.motion.type === 'swing') {
    const { px, py } = t.motion;
    drawChain(
      ctx,
      px,
      py,
      pose.x - Math.sin(-pose.tilt) * t.r * 0.9,
      pose.y - Math.cos(pose.tilt) * t.r * 0.9,
      0.6 + t.r / 90
    );
  } else if (t.motion.type === 'drift') {
    ctx.strokeStyle = 'rgba(246, 231, 200, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pose.x, pose.y - t.r * 0.8);
    ctx.quadraticCurveTo(pose.x - 14, pose.y - 70, pose.x - 4, pose.y - 120);
    ctx.stroke();
  }
  if (t.kind === 'duck' && t.motion.type === 'rail') {
    // Ducks face the way their belt runs.
    squash = Math.sign(run.movers.rails[t.motion.rail].speed) || 1;
  }
  if (t.kind === 'clay') {
    // A spinning disc shows its edge now and then.
    tilt = Math.sin(age * 9 + t.id) * 0.28;
  }
  if (t.kind === 'star' && !still) {
    tilt = Math.sin(time * 3 + t.id) * 0.2;
    r *= 1 + Math.sin(time * 9) * 0.05;
  }
  if (t.kind === 'deflector') tilt = t.angle;

  if (shut) {
    shutterBox(ctx, t, pose.visible ? pose.up : 0);
    if (!pose.visible) {
      shutterDoors(ctx, t, 0);
      return;
    }
  }

  if (highContrast) {
    ctx.strokeStyle = t.decoy ? '#ffffff' : INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pose.x, pose.y, t.r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawSprite(ctx, t, pose.x, pose.y, r, tilt, squash);

  if (t.order >= 0) bellNumber(ctx, view, t, pose);
  if (t.maxHp > 1) health(ctx, t, pose);
  if (shut) shutterDoors(ctx, t, pose.up);
  if (since < 0.09) {
    ctx.fillStyle = `rgba(255, 248, 220, ${0.65 * (1 - since / 0.09)})`;
    ctx.beginPath();
    ctx.arc(pose.x, pose.y, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function bellNumber(ctx: Ctx, view: RangeView, t: Target, pose: Pose): void {
  const ringing = view.run.def.sequence || view.run.def.boss;
  if (!ringing) return;
  const lit = t.order === view.run.nextOrder;
  if (lit) {
    ctx.strokeStyle = BULB;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(
      pose.x,
      pose.y,
      t.r * (1.28 + (view.still ? 0 : Math.sin(view.time * 8) * 0.08)),
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
  ctx.fillStyle = lit ? BULB : 'rgba(22, 11, 22, 0.85)';
  ctx.beginPath();
  ctx.arc(pose.x, pose.y + 4, t.r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, String(t.order + 1), pose.x, pose.y + 5, {
    size: Math.round(t.r * 0.66),
    color: lit ? INK : '#f6e7c8',
    display: true,
  });
}

/** A segmented brass gauge under a part that takes more than one shot. */
function health(ctx: Ctx, t: Target, pose: Pose): void {
  const w = Math.max(34, t.r * 1.8);
  const x = pose.x - w / 2;
  const y = pose.y + t.r + 5;
  ctx.fillStyle = INK;
  ctx.fillRect(x - 2, y - 2, w + 4, 9);
  const seg = w / t.maxHp;
  ctx.fillStyle = BRASS_HI;
  for (let i = 0; i < t.hp; i++) {
    ctx.fillRect(x + i * seg, y, Math.max(1, seg - 1.2), 5);
  }
}

export function drawRange(ctx: Ctx, view: RangeView): void {
  const { run } = view;
  const streams = run.def.phases[run.phase].streams;

  supports(ctx, view);

  for (const depth of DEPTHS) {
    for (const rail of run.movers.rails) {
      if (rail.depth !== depth) continue;
      const stream = streams.find(
        s => s.type === 'rail' && s.y === rail.y && s.depth === depth
      );
      const size = stream?.type === 'rail' ? (stream.size ?? 1) : 1;
      const r = 31 * (depth === 1 ? 1 : depth === 2 ? 0.82 : 0.68) * size;
      drawRail(ctx, rail.y + r + STEM * (r / 31) + 3, depth);
    }
    for (const t of run.targets) {
      if (t.gone || t.depth !== depth) continue;
      drawTarget(ctx, view, t);
    }
    // Hatches stand in front of what rises out of them.
    for (const s of streams) {
      if (s.type !== 'popup') continue;
      for (const [x, y, d] of s.slots) {
        if (d !== depth) continue;
        const scale = depth === 1 ? 1 : depth === 2 ? 0.82 : 0.68;
        const busy = run.targets.some(
          t =>
            !t.gone &&
            t.motion.type === 'popup' &&
            t.motion.x === x &&
            t.motion.y === y
        );
        const warned = view.lamps.has(`${x},${y}`);
        drawHatch(
          ctx,
          x,
          y,
          scale,
          warned ? (Math.sin(view.time * 30) > 0 ? 1 : 0.5) : busy ? 0.75 : 0.1,
          s.kinds.length === 1 && s.kinds[0] === 'bottle'
        );
      }
    }
    for (const screen of run.screens) {
      if (screen.depth === depth) {
        drawScreen(ctx, screen.x, screen.y, screen.w, screen.h);
      }
    }
  }
}

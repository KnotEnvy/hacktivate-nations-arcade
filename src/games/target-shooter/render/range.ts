// The live range: rails, chains, wheels and hatches, and the targets on them,
// drawn far to near so what stands in front is painted last.

import { mark, screenFlash } from '@/games/shared/fx/comfort';
import type { DrillRun } from '../core/drill';
import { poseOf } from '../core/pose';
import type { Depth, Pose, Target } from '../core/types';
import { DEPTH_SIZE, RADIUS } from '../content/rules';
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
import type { MachineShow } from './machines/wreck';
import { placeOf } from './places';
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
  /** The contraption, in a boss fight. */
  machine: MachineShow | null;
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
  const boss = Boolean(view.machine);
  const needsBeam = streams.some(
    s =>
      s.type === 'swing' ||
      hasRopes(s) ||
      (!boss && s.type === 'orbit' && s.cy < 280)
  );
  if (needsBeam) drawBeam(ctx);

  for (const stream of streams) {
    if (stream.type === 'popup') planks(ctx, stream);
    // A contraption holds its own parts up.
    if (boss) continue;
    if (stream.type === 'orbit') wheel(ctx, view, stream);
    if (stream.type === 'fixed') shelves(ctx, view, stream);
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
  const { cx, cy, r } = stream;
  if (cy < 280) drawChain(ctx, cx, 93, cx, cy, 1);
  else trestle(ctx, cx, cy, r * 0.45);
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3.5;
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
  const hub = 14;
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

/** The wheels under a target riding a rail, drawn before the painted flat. */
function trolley(ctx: Ctx, view: RangeView, t: Target): void {
  if (t.motion.type !== 'rail') return;
  const pose = poseOf(t, view.run.movers, view.run.time);
  if (!pose.visible) return;
  const rail = view.run.movers.rails[t.motion.rail];
  const k = t.r / RADIUS.plate;
  drawTrolley(
    ctx,
    pose.x,
    pose.y + t.r * 0.7,
    pose.y + t.r + STEM * k,
    (rail.travelled / 9) * Math.sign(rail.speed),
    k
  );
}

function drawTarget(ctx: Ctx, view: RangeView, t: Target): void {
  const { run, time, still, highContrast } = view;
  const pose = poseOf(t, run.movers, run.time);
  const shut = t.shutter !== null;
  if (!pose.visible && !shut) return;

  const age = run.time - t.born;
  const since = run.time - t.struck;
  // A struck target that is still standing rocks on its mount.
  const flinch = !still && since < 0.35 ? Math.sin(since * 42) * (0.35 - since) : 0;
  const enter = still ? 1 : Math.min(1, 0.55 + age * 3);
  let r =
    t.r * (t.motion.type === 'fixed' || t.motion.type === 'orbit' ? enter : 1);
  let tilt = pose.tilt + flinch;
  let squash = 1;

  if (t.motion.type === 'rail') {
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
    tilt = still ? 0.14 : Math.sin(age * 9 + t.id) * 0.28;
  }
  if (t.kind === 'star' && !still) {
    tilt = Math.sin(time * 3 + t.id) * 0.2;
    r *= 1 + Math.sin(time * 9) * 0.05;
  }
  if (t.kind === 'deflector') tilt = t.angle;

  // A cover is drawn twice: the recess behind, then what closes over.
  const cover = (front: boolean) => {
    if (!shut || t.motion.type !== 'fixed') return;
    const { x, y } = t.motion;
    const open = pose.visible ? pose.up : 0;
    view.machine?.machine.shutter(ctx, t, x, y, open, front);
  };
  cover(false);
  if (!pose.visible) {
    cover(true);
    return;
  }

  drawSprite(ctx, t, pose.x, pose.y, r, tilt, squash);

  if (t.order >= 0) bellNumber(ctx, view, t, pose);
  if (t.maxHp > 1) health(ctx, t, pose);
  cover(true);
  // A dashed ring is a target to hit; square corners are a decoy to leave.
  if (highContrast) mark(ctx, t.decoy ? 'danger' : 'pickup', pose.x, pose.y, t.r + 4);
  if (since < 0.09) {
    ctx.fillStyle = `rgba(255, 248, 220, ${screenFlash(0.65 * (1 - since / 0.09))})`;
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
  const place = placeOf(run.def.booth);
  const t0 = view.still ? 0 : view.time;

  view.machine?.draw(ctx, view.still);
  supports(ctx, view);

  for (const depth of DEPTHS) {
    const rails: number[] = [];
    for (const rail of run.movers.rails) {
      if (rail.depth !== depth) continue;
      const stream = streams.find(
        s => s.type === 'rail' && s.y === rail.y && s.depth === depth
      );
      const size = stream?.type === 'rail' ? (stream.size ?? 1) : 1;
      const r = RADIUS.plate * DEPTH_SIZE[depth] * size;
      const y = rail.y + r + STEM * (r / RADIUS.plate) + 3;
      drawRail(ctx, y, depth);
      rails.push(y);
    }
    for (const t of run.targets) {
      if (!t.gone && t.depth === depth) trolley(ctx, view, t);
    }
    // The painted flat in front of a far rail: the counter does for the near.
    if (depth > 1) {
      for (const y of rails) place.flat(ctx, y - 9, depth, t0);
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
        const scale = DEPTH_SIZE[depth];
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

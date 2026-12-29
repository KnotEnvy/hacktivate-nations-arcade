// Turns a phase's streams into targets as time passes: belts feed them on,
// pop-ups raise them, launchers throw them and empty hooks are restocked.

import type { ItemSpec, Stream } from '../content/streams';
import { DEPTH_SIZE, POINTS, RADIUS, type Difficulty } from '../content/rules';
import type { Movers } from './pose';
import type { Depth, DrillEvent, Motion, Target, TargetKind } from './types';

export interface SpawnContext {
  time: number;
  targets: Target[];
  movers: Movers;
  difficulty: Difficulty;
  events: DrillEvent[];
  rng: () => number;
  nextId: () => number;
  /** Extra size and speed from a gauntlet's modifier. */
  size: number;
  speed: number;
  extraDecoys: number;
}

interface Slot {
  /** The target now in this slot, or -1. */
  id: number;
  /** When to refill; Infinity while occupied or never. */
  due: number;
}

export interface StreamState {
  index: number;
  stream: Stream;
  next: number;
  slots: Slot[];
  /** Index into movers.rails or movers.spinners. */
  mover: number;
  lastSlot: number;
  decoyRun: number;
  count: number;
  /** A pop-up that has been signalled but not yet raised. */
  pending: Array<{ at: number; slot: number }>;
}

const pick = <T>(list: readonly T[], rng: () => number): T =>
  list[Math.floor(rng() * list.length) % list.length];

function makeTarget(
  ctx: SpawnContext,
  state: StreamState,
  spec: ItemSpec,
  motion: Motion,
  slot: number,
  dies = Infinity
): Target {
  const r =
    RADIUS[spec.kind] *
    DEPTH_SIZE[spec.depth] *
    ctx.difficulty.size *
    ctx.size *
    (spec.size ?? 1);
  const target: Target = {
    id: ctx.nextId(),
    kind: spec.kind,
    decoy: Boolean(spec.decoy),
    depth: spec.depth,
    r,
    motion,
    born: ctx.time,
    dies,
    hp: spec.hp ?? 1,
    maxHp: spec.hp ?? 1,
    points: POINTS[spec.kind],
    key: Boolean(spec.key),
    stream: state.index,
    slot,
    order: spec.order ?? -1,
    group: spec.group ?? '',
    angle: spec.angle ?? 0,
    shutter: spec.shutter ?? null,
    gone: false,
    struck: -9,
  };
  ctx.targets.push(target);
  return target;
}

/** Decides whether the next random target wears the cross. */
function rollDecoy(
  ctx: SpawnContext,
  state: StreamState,
  share: number
): boolean {
  const wanted = share > 0 ? share + ctx.extraDecoys : ctx.extraDecoys;
  // Never open on a decoy, and never more than two in a row.
  const decoy = state.count > 0 && state.decoyRun < 2 && ctx.rng() < wanted;
  state.decoyRun = decoy ? state.decoyRun + 1 : 0;
  state.count += 1;
  return decoy;
}

function spawnSpec(ctx: SpawnContext, state: StreamState, slot: number): void {
  const s = state.stream;
  const hold = state.slots[slot];
  let target: Target;
  if (s.type === 'fixed') {
    const item = s.items[slot];
    target = makeTarget(
      ctx,
      state,
      item,
      { type: 'fixed', x: item.x, y: item.y },
      slot
    );
  } else if (s.type === 'swing') {
    const item = s.items[slot];
    target = makeTarget(
      ctx,
      state,
      item,
      {
        type: 'swing',
        px: item.px,
        py: item.py,
        len: item.len,
        amp: item.amp,
        period: item.period / ctx.speed,
        phase: item.phase ?? 0,
      },
      slot
    );
  } else if (s.type === 'drift') {
    const item = s.items[slot];
    target = makeTarget(
      ctx,
      state,
      item,
      {
        type: 'drift',
        x: item.x,
        y: item.y,
        ax: item.ax,
        ay: item.ay,
        period: item.period / ctx.speed,
        phase: item.phase ?? 0,
      },
      slot
    );
  } else if (s.type === 'orbit') {
    const item = s.items[slot];
    target = makeTarget(
      ctx,
      state,
      item,
      {
        type: 'orbit',
        spinner: state.mover,
        r: s.r,
        a0: (slot / s.items.length) * Math.PI * 2,
      },
      slot
    );
  } else {
    return;
  }
  hold.id = target.id;
  hold.due = Infinity;
}

function spawnRail(ctx: SpawnContext, state: StreamState, d0: number): void {
  const s = state.stream;
  if (s.type !== 'rail') return;
  const decoy = rollDecoy(ctx, state, s.decoys ?? 0);
  const kind: TargetKind = pick(s.kinds, ctx.rng);
  makeTarget(
    ctx,
    state,
    { kind, depth: s.depth, decoy, size: s.size },
    {
      type: 'rail',
      rail: state.mover,
      d0,
      y: s.y,
      x0: s.speed >= 0 ? -36 : 836,
    },
    -1
  );
}

export function startStream(
  ctx: SpawnContext,
  stream: Stream,
  index: number
): StreamState {
  const state: StreamState = {
    index,
    stream,
    next: ctx.time,
    slots: [],
    mover: -1,
    lastSlot: -1,
    decoyRun: 0,
    count: 0,
    pending: [],
  };

  if (stream.type === 'rail') {
    state.mover = ctx.movers.rails.length;
    ctx.movers.rails.push({
      y: stream.y,
      depth: stream.depth,
      speed: stream.speed * ctx.speed,
      accel: stream.accel ?? 0,
      travelled: 0,
    });
    // The belt is already loaded when the drill opens.
    for (let d = 810; d > 0; d -= stream.gap) spawnRail(ctx, state, -d);
    state.next = stream.gap * 0.5;
  } else if (stream.type === 'popup') {
    state.slots = stream.slots.map(() => ({ id: -1, due: Infinity }));
    state.next = ctx.time + 0.25;
  } else if (stream.type === 'launch') {
    state.next = ctx.time + 0.4;
  } else if (stream.type === 'stars') {
    state.next = ctx.time + stream.every * 0.6;
  } else {
    if (stream.type === 'orbit') {
      state.mover = ctx.movers.spinners.length;
      ctx.movers.spinners.push({
        cx: stream.cx,
        cy: stream.cy,
        angle: 0,
        omega: stream.omega * ctx.speed,
      });
    }
    state.slots = stream.items.map(() => ({ id: -1, due: Infinity }));
    state.slots.forEach((_, slot) => spawnSpec(ctx, state, slot));
  }
  return state;
}

function raise(ctx: SpawnContext, state: StreamState, slot: number): void {
  const s = state.stream;
  if (s.type !== 'popup') return;
  const [x, y, depth] = s.slots[slot];
  const decoy = rollDecoy(ctx, state, s.decoys ?? 0);
  const target = makeTarget(
    ctx,
    state,
    { kind: pick(s.kinds, ctx.rng), depth, decoy },
    { type: 'popup', x, y, rise: 46 * DEPTH_SIZE[depth], hold: s.hold },
    slot,
    ctx.time + s.hold / Math.sqrt(ctx.speed)
  );
  state.slots[slot].id = target.id;
  ctx.events.push({ type: 'pop', x, y });
}

function launch(ctx: SpawnContext, state: StreamState): void {
  const s = state.stream;
  if (s.type !== 'launch') return;
  const count = s.burst ?? 1;
  for (let i = 0; i < count; i++) {
    const left = s.from === 'left' || (s.from === 'both' && ctx.rng() < 0.5);
    const scale = DEPTH_SIZE[s.depth] * ctx.speed;
    const vx = (175 + ctx.rng() * 75) * scale * (left ? 1 : -1);
    const vy = -(345 + ctx.rng() * 70) * ctx.speed;
    const g = 300 * ctx.speed * ctx.speed;
    const x0 = left ? -16 : 816;
    const y0 = 440 - (s.depth - 1) * 60 + i * 14;
    const decoy = rollDecoy(ctx, state, s.decoys ?? 0);
    makeTarget(
      ctx,
      state,
      { kind: pick(s.kinds, ctx.rng), depth: s.depth, decoy },
      { type: 'arc', x0, y0, vx, vy, g },
      -1,
      ctx.time + 4
    );
    ctx.events.push({ type: 'launch', x: x0, y: y0 });
  }
}

export function updateStream(
  ctx: SpawnContext,
  state: StreamState,
  dt: number
): void {
  const s = state.stream;
  switch (s.type) {
    case 'rail': {
      const rail = ctx.movers.rails[state.mover];
      while (rail.travelled >= state.next) {
        spawnRail(ctx, state, state.next);
        state.next += s.gap;
      }
      break;
    }
    case 'popup': {
      let up = 0;
      for (const slot of state.slots) {
        if (slot.id === -1) continue;
        const live = ctx.targets.some(t => t.id === slot.id && !t.gone);
        if (live) up += 1;
        else slot.id = -1;
      }
      for (let i = state.pending.length - 1; i >= 0; i--) {
        if (state.pending[i].at > ctx.time) continue;
        const { slot } = state.pending[i];
        state.pending.splice(i, 1);
        raise(ctx, state, slot);
      }
      if (ctx.time < state.next) break;
      state.next = ctx.time + s.every / ctx.speed;
      const wanted = s.pairs ? 2 : 1;
      for (let n = 0; n < wanted; n++) {
        if (up + state.pending.length >= s.max) break;
        const free: number[] = [];
        state.slots.forEach((slot, i) => {
          if (
            slot.id === -1 &&
            i !== state.lastSlot &&
            !state.pending.some(p => p.slot === i)
          ) {
            free.push(i);
          }
        });
        if (!free.length) break;
        const slot = pick(free, ctx.rng);
        state.lastSlot = slot;
        if (s.tell) {
          state.pending.push({ at: ctx.time + s.tell, slot });
          const [x, y] = s.slots[slot];
          ctx.events.push({ type: 'tell', x, y });
        } else {
          raise(ctx, state, slot);
          up += 1;
        }
      }
      break;
    }
    case 'launch':
      if (ctx.time >= state.next) {
        state.next = ctx.time + s.every / ctx.speed;
        launch(ctx, state);
      }
      break;
    case 'stars':
      if (ctx.time >= state.next) {
        state.next = ctx.time + s.every;
        const x = 140 + ctx.rng() * 520;
        const y = 130 + ctx.rng() * 180;
        const depth: Depth = 2;
        makeTarget(
          ctx,
          state,
          { kind: 'star', depth },
          {
            type: 'drift',
            x,
            y,
            ax: 26,
            ay: 9,
            period: 2.4,
            phase: ctx.rng() * 6,
          },
          -1,
          ctx.time + s.hold
        );
        ctx.events.push({ type: 'star', x, y });
      }
      break;
    default: {
      // Restocking: hooks, shelves and wheels.
      const gone = (id: number): boolean => {
        const t = ctx.targets.find(target => target.id === id);
        return !t || t.gone;
      };
      if (s.type === 'fixed' && s.set) {
        const spent = state.slots.every(
          (slot, i) => s.items[i].kind === 'deflector' || gone(slot.id)
        );
        if (spent && state.next <= ctx.time && s.respawn > 0) {
          if (state.pending.length === 0) {
            state.pending.push({ at: ctx.time + s.respawn, slot: 0 });
          } else if (ctx.time >= state.pending[0].at) {
            state.pending.length = 0;
            state.slots.forEach((slot, i) => {
              if (gone(slot.id)) spawnSpec(ctx, state, i);
            });
          }
        }
        break;
      }
      if (s.respawn <= 0) break;
      state.slots.forEach((slot, i) => {
        if (slot.due === Infinity) {
          if (gone(slot.id)) slot.due = ctx.time + s.respawn;
        } else if (ctx.time >= slot.due) {
          spawnSpec(ctx, state, i);
        }
      });
    }
  }
  // Belts and wheels keep turning.
  if (s.type === 'rail') {
    const rail = ctx.movers.rails[state.mover];
    rail.speed *= 1 + rail.accel * dt;
    rail.travelled += Math.abs(rail.speed) * dt;
  } else if (s.type === 'orbit') {
    const spinner = ctx.movers.spinners[state.mover];
    spinner.angle += spinner.omega * dt;
  }
}

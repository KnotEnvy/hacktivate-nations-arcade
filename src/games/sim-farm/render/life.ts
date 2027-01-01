// Everything in the yard that moves: stock, helpers, the dog, smoke and sails.

import { getPlayerSettings } from '@/lib/playerSettings';
import { GOALS, type GoalId } from '../content/town';
import { seasonOf } from '../sim/rules';
import { openGoals, progressOf } from '../sim/town';
import type { Farm } from '../sim/types';
import {
  brushLine,
  dab,
  makeLayer,
  paintBlob,
  stampBlob,
  blit,
  place,
  type Ctx,
  type Layer,
} from './brush';
import { cow, dog, hen, hive, sheep, walker } from './creatures';
import { breezeAt } from './field';
import { SAILS, SMOKE } from './scenery';
import { stageFor, type Offset, type Stage } from './stage';

const stamp = (
  ctx: Ctx,
  layer: Layer,
  x: number,
  y: number,
  flip = false
): void => {
  if (!flip) {
    blit(ctx, layer, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x + layer.w, y);
  ctx.scale(-1, 1);
  ctx.drawImage(layer.canvas, 0, 0, layer.w, layer.h);
  ctx.restore();
};

const wave = (t: number, i: number, speed: number): number =>
  Math.sin(t * speed + i * 2.17);

/** Nine places to scratch about; a bigger flock is counted on the Farm page. */
const HEN_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [670, 284],
  [716, 294],
  [760, 282],
  [692, 308],
  [740, 310],
  [778, 302],
  [664, 312],
  [734, 270],
  [776, 260],
];

function hens(ctx: Ctx, farm: Farm, time: number): void {
  const count = Math.min(farm.animals.chicken, HEN_SPOTS.length);
  for (let i = 0; i < count; i++) {
    const [x, y] = HEN_SPOTS[i];
    const peck = wave(time, i * 3, 2.1) > 0.55;
    stamp(
      ctx,
      hen(i, peck),
      x + wave(time, i, 0.45) * 5 - 8,
      y,
      Math.cos(time * 0.45 + i * 2.17) > 0
    );
  }
}

function herd(ctx: Ctx, farm: Farm, time: number, stage: Stage): void {
  const spots: Array<[number, number]> = [
    [678, 332],
    [732, 362],
    [676, 392],
    [734, 420],
    [682, 444],
    [740, 332],
    [722, 448],
    [690, 364],
  ];
  if (stage.tall) {
    // A long low paddock: two loose lines, the back one first.
    const { x, y, w, h } = stage.paddock;
    const step = (w - 66) / 3;
    spots.forEach((spot, i) => {
      spot[0] = x + 8 + (i % 4) * step + (i > 3 ? 22 : 0);
      spot[1] = y + (i > 3 ? h - 52 : Math.max(2, h - 92));
    });
  }
  let n = 0;
  const shorn = farm.woolDays < 1;
  for (let i = 0; i < farm.animals.cow && n < spots.length; i++, n++) {
    const [x, y] = spots[n];
    stamp(ctx, cow(i, wave(time, i, 0.7) > 0.2), x + wave(time, i, 0.18) * 6, y, wave(time, i + 4, 0.11) > 0);
  }
  for (let i = 0; i < farm.animals.sheep && n < spots.length; i++, n++) {
    const [x, y] = spots[n];
    stamp(ctx, sheep(shorn, wave(time, i, 0.9) > 0.3), x + wave(time, i + 2, 0.2) * 7, y + 6, wave(time, i + 1, 0.13) > 0);
  }
}

function hives(ctx: Ctx, farm: Farm, time: number, season: number): void {
  for (let i = 0; i < farm.animals.hive; i++) {
    const x = 12 + i * 28;
    place(ctx, hive().canvas, x, 305, 28, 40);
    if (season === 3) continue;
    for (let b = 0; b < 3; b++) {
      const a = time * (2.2 + b * 0.4) + i + b * 2.1;
      const bx = x + 14 + Math.cos(a) * (13 + b * 3);
      const by = 314 + Math.sin(a * 1.6) * 8;
      dab(ctx, bx, by, 5, 3.6, 0, '#f2b51c');
      dab(ctx, bx + 0.6, by, 1.4, 3.4, 0, '#2c1c14');
      dab(ctx, bx - 1, by - 2.4, 3.4, 2.4, 0, 'rgba(255,255,255,0.85)');
    }
  }
}

function helpers(
  ctx: Ctx,
  farm: Farm,
  time: number,
  still: boolean,
  stage: Stage
): void {
  const { field } = stage;
  const right = field.x + field.w;
  const reach = field.h - 52;
  const step = !still && Math.floor(time * 5) % 2 === 0;
  farm.helpers.forEach((id, i) => {
    // Each keeps to their own stretch of the field's edge.
    const t = still ? 0.5 : (Math.sin(time * 0.23 + i * 1.9) + 1) / 2;
    if (stage.tall) {
      // The beds reach both edges: everyone keeps to the path along the top.
      const x = 40 + i * 190 + t * 130;
      stamp(ctx, walker(id, step), x, field.y - 46, Math.cos(time * 0.23 + i * 1.9) < 0);
      return;
    }
    if (id === 'pip') {
      stamp(ctx, walker(id, step), field.x - 34, field.y + t * reach, false);
    } else if (id === 'bram') {
      stamp(ctx, walker(id, step), right + 1, field.y + t * reach, true);
    } else if (id === 'nell') {
      stamp(ctx, walker(id, step), 670 + t * 40, 188, Math.cos(time * 0.23 + i * 1.9) < 0);
    } else {
      stamp(ctx, walker(id, false), 122, 150 + t * 6);
    }
  });
}

function scarecrow(ctx: Ctx, time: number): void {
  const x = 652;
  const y = 196;
  const sway = Math.sin(time * 1.3) * 1.5;
  dab(ctx, x + 3, y + 2, 30, 8, 0, 'rgba(50,30,20,0.25)');
  brushLine(ctx, x, y, x + sway, y - 40, 4, '#7a5432');
  brushLine(ctx, x - 17 + sway, y - 33, x + 17 + sway, y - 36, 3.6, '#7a5432');
  stampBlob(ctx, x + sway, y - 25, 9, 12, '#b4503c', 61);
  stampBlob(ctx, x + sway, y - 43, 7.5, 7, '#e9cf8a', 62);
  brushLine(ctx, x - 12 + sway, y - 48, x + 12 + sway, y - 49, 4, '#8a6a32');
  stampBlob(ctx, x + sway, y - 52, 6.5, 5, '#a8823c', 63);
  dab(ctx, x - 2.5 + sway, y - 43, 2.4, 2.4, 0, '#3a2418');
  dab(ctx, x + 2.5 + sway, y - 43, 2.4, 2.4, 0, '#3a2418');
  for (const dx of [-17, 17]) dab(ctx, x + dx + sway, y - 34, 8, 5, 0.4, '#e3b64c');
}

/** Brass heads in the path below the beds, one for each level bought. */
function sprinklers(
  ctx: Ctx,
  farm: Farm,
  time: number,
  still: boolean,
  stage: Stage
): void {
  const { field } = stage;
  const y = field.y + field.h - 1;
  const count = farm.upgrades.sprinkler;
  for (let i = 0; i < count; i++) {
    const x = field.x + (field.w * (i + 1)) / (count + 1);
    brushLine(ctx, x, y + 5, x, y - 5, 3.4, '#b9842c');
    dab(ctx, x, y - 6, 10, 5, 0, '#e0b04a');
    if (still) continue;
    for (let k = 0; k < 5; k++) {
      const p = (time * 0.9 + k / 5 + i * 0.3) % 1;
      const side = k % 2 ? 1 : -1;
      dab(
        ctx,
        x + side * p * 24,
        y - 6 - Math.sin(p * Math.PI) * 12,
        3,
        4,
        0,
        '#cdeaff',
        1 - p
      );
    }
  }
}

let puff: Layer | null = null;

/** One soft puff, painted once and stamped at whatever size it has drifted to. */
function smokePuff(): Layer {
  if (puff) return puff;
  puff = makeLayer(28, 24, 2);
  paintBlob(puff.ctx, 14, 12, 12, 10, '#f4efe4', 70, { rim: null, dabs: 14 });
  return puff;
}

function smoke(ctx: Ctx, x: number, y: number, time: number, seed: number): void {
  const { canvas } = smokePuff();
  for (let i = 0; i < 4; i++) {
    const k = (time * 0.28 + i / 4 + seed * 0.13) % 1;
    const w = 9 + k * 19;
    const h = 8 + k * 14;
    ctx.globalAlpha = (1 - k) * 0.55;
    ctx.drawImage(
      canvas,
      x + k * 14 + Math.sin(k * 6 + i) * 3 - w / 2,
      y - k * 34 - h / 2,
      w,
      h
    );
  }
  ctx.globalAlpha = 1;
}

let paddler: Layer | null = null;

/** A white duck facing right, painted once. */
function duck(): Layer {
  if (paddler) return paddler;
  paddler = makeLayer(26, 20, 2);
  const { ctx } = paddler;
  dab(ctx, 11, 13, 18, 11, 0, '#fffaf0');
  dab(ctx, 3, 10, 9, 5, 0.6, '#fffaf0');
  dab(ctx, 10, 13, 10, 6, -0.2, '#e4dccb');
  dab(ctx, 18, 7, 9, 9, 0, '#fffaf0');
  dab(ctx, 23, 8, 7, 3.4, 0.1, '#f2901c');
  dab(ctx, 19.5, 5.6, 2.2, 2.2, 0, '#2c1c14');
  return paddler;
}

/** Two ducks going round the pond, until it freezes. */
function ducks(ctx: Ctx, time: number): void {
  for (let i = 0; i < 2; i++) {
    const a = time * 0.34 + i * 2.5;
    const x = 66 + Math.cos(a) * 30;
    const y = 452 + Math.sin(a) * 11 + wave(time, i, 2.4);
    ctx.strokeStyle = 'rgba(240,250,255,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 15 + wave(time, i, 3) * 2, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    // It looks where it is going.
    stamp(ctx, duck(), x - 13, y - 13, Math.sin(a) > 0);
  }
}

/** Petals, pollen, leaves or snow: what each season's breeze carries. */
const ON_THE_AIR = ['#ffd6e0', '#ffe67a', '#e09030', '#ffffff'] as const;

/** Bits lifted by the breeze travel across the field with it. */
function gust(
  ctx: Ctx,
  season: number,
  time: number,
  field: Stage['field'],
  size: number
): void {
  const at = breezeAt(time);
  if (at > 14) return;
  for (let k = 0; k < 9; k++) {
    const x = field.x + ((at - k * 0.55) / 8) * field.w;
    if (x < field.x - 30 || x > field.x + field.w + 30) continue;
    const y =
      field.y + ((k * 0.37 + 0.08) % 1) * field.h + Math.sin(time * 5 + k) * 9;
    dab(ctx, x, y, 9 * size, 4.5 * size, time * 6 + k, ON_THE_AIR[season], 0.9);
  }
}

/** Butterflies wandering the beds in the warm half of the year. */
function flutter(
  ctx: Ctx,
  time: number,
  field: Stage['field'],
  size: number
): void {
  for (let i = 0; i < 2; i++) {
    const x = field.x + field.w * (0.5 + 0.42 * Math.sin(time * 0.21 + i * 2.4));
    const y =
      field.y +
      field.h * (0.5 + 0.34 * Math.sin(time * 0.33 + i * 1.7)) +
      Math.sin(time * 3 + i) * 6;
    const open = (2 + Math.abs(Math.sin(time * 11 + i)) * 5) * size;
    const colour = i ? '#ffb347' : '#fffdf0';
    dab(ctx, x - open / 2, y, open, 7 * size, -0.4, colour);
    dab(ctx, x + open / 2, y, open, 7 * size, 0.4, colour);
  }
}

export interface LifeState {
  time: number;
  /** Seconds left of the dog's happy wag. */
  wag: number;
}

/** Where each project's landmark will stand. */
const SITES: Record<GoalId, readonly [number, number]> = {
  bridge: [424, 156],
  bakery: [352, 140],
  school: [392, 140],
  fair: [452, 141],
  windmill: [560, 146],
  clinic: [503, 141],
  banquet: [219, 141],
  lanterns: [300, 142],
  granary: [610, 142],
};

/** Stakes, a pennant and a filling board wherever the town has made a start. */
function buildingSites(ctx: Ctx, farm: Farm, time: number): void {
  for (const id of openGoals(farm)) {
    const progress = progressOf(farm, id);
    if (progress.done) continue;
    const goal = GOALS[id];
    const parts = goal.asks.map(
      ([good, need]) => Math.min(1, (progress.given[good] ?? 0) / need)
    );
    if (goal.money) parts.push(Math.min(1, progress.paid / goal.money));
    const share = parts.reduce((sum, v) => sum + v, 0) / parts.length;
    if (share <= 0) continue;
    const [x, y] = SITES[id];
    brushLine(ctx, x - 17, y + 12, x - 17, y - 16, 3, '#7a5432');
    brushLine(ctx, x + 17, y + 12, x + 17, y - 8, 3, '#7a5432');
    brushLine(ctx, x - 17, y - 6, x + 17, y - 6, 1.6, '#b08a5c');
    const flutter = Math.sin(time * 3 + x) * 2;
    ctx.fillStyle = '#e0563f';
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 17);
    ctx.lineTo(x - 2, y - 13 + flutter);
    ctx.lineTo(x - 16, y - 9);
    ctx.fill();
    ctx.fillStyle = '#4a3426';
    ctx.fillRect(x - 16, y + 3, 32, 9);
    ctx.fillStyle = '#fff1cc';
    ctx.fillRect(x - 14, y + 5, 28, 5);
    ctx.fillStyle = '#4f8a3a';
    ctx.fillRect(x - 14, y + 5, 28 * share, 5);
  }
}

/** Draw something where its part of the valley has moved to. */
function moved(ctx: Ctx, by: Offset, draw: () => void): void {
  ctx.save();
  ctx.translate(by.x, by.y);
  draw();
  ctx.restore();
}

export function drawLife(
  ctx: Ctx,
  farm: Farm,
  state: LifeState,
  built: { house: number; bakery: boolean; kitchen: boolean; windmill: boolean },
  stage: Stage = stageFor(600, farm.land)
): void {
  const { shift } = stage;
  const { time } = state;
  const still = getPlayerSettings().reducedMotion;
  const t = still ? 0 : time;
  const season = seasonOf(farm.day);
  const [sx, sy] = SMOKE.house[Math.min(2, built.house)];
  if (!still) {
    moved(ctx, shift.house, () => smoke(ctx, sx, sy, time, 1));
    moved(ctx, shift.far, () => {
      if (built.bakery) smoke(ctx, SMOKE.bakery[0], SMOKE.bakery[1], time, 2);
      if (built.kitchen) {
        smoke(ctx, SMOKE.kitchen[0], SMOKE.kitchen[1], time, 3);
      }
    });
  }
  ctx.save();
  ctx.translate(shift.far.x, shift.far.y);
  if (built.windmill) {
    const spin = t * 0.7;
    for (let i = 0; i < 4; i++) {
      const a = spin + (i * Math.PI) / 2;
      const ex = SAILS.x + Math.cos(a) * 30;
      const ey = SAILS.y + Math.sin(a) * 30;
      brushLine(ctx, SAILS.x, SAILS.y, ex, ey, 2, '#6d5040');
      brushLine(
        ctx,
        SAILS.x + Math.cos(a + 0.2) * 9,
        SAILS.y + Math.sin(a + 0.2) * 9,
        ex + Math.cos(a + 1.57) * 6,
        ey + Math.sin(a + 1.57) * 6,
        6,
        '#f4ead2'
      );
    }
    dab(ctx, SAILS.x, SAILS.y, 7, 7, 0, '#4a3426');
  }
  buildingSites(ctx, farm, t);
  ctx.restore();
  if (farm.upgrades.scarecrow) {
    moved(ctx, shift.barn, () => scarecrow(ctx, t));
  }
  if (farm.upgrades.sprinkler) sprinklers(ctx, farm, time, still, stage);
  moved(ctx, shift.hives, () => hives(ctx, farm, t, season));
  moved(ctx, shift.coop, () => hens(ctx, farm, t));
  herd(ctx, farm, t, stage);
  const awake = state.wag > 0;
  const wag = awake && !still && Math.floor(time * 8) % 2 === 0;
  moved(ctx, shift.house, () => stamp(ctx, dog(!awake, wag), 84, 196));
  helpers(ctx, farm, time, still, stage);
  if (season !== 3) moved(ctx, shift.pond, () => ducks(ctx, t));
  if (!still) {
    const size = stage.tall ? 1.6 : 1;
    const weather = farm.sky[0].w;
    // The breeze is a fair-weather one: rain and storms blow in their own way.
    if (weather !== 'rain' && weather !== 'storm') {
      gust(ctx, season, time, stage.field, size);
    }
    if (season < 2 && weather === 'sun') flutter(ctx, time, stage.field, size);
  }
  if (!still && season !== 3) {
    // A couple of swallows, or butterflies in the warm months.
    for (let i = 0; i < 2; i++) {
      const x = ((time * (26 + i * 9) + i * 380) % 900) - 50;
      const y = shift.far.y + 84 + i * 16 + Math.sin(time * 1.3 + i) * 8;
      const flap = Math.sin(time * 9 + i) * 4;
      brushLine(ctx, x - 7, y - flap, x, y, 1.8, '#4a3a3a', -2);
      brushLine(ctx, x, y, x + 7, y - flap, 1.8, '#4a3a3a', 2);
    }
    if (season < 2) {
      for (let i = 0; i < 3; i++) {
        const x = 150 + i * 190 + Math.sin(time * 0.6 + i * 3) * 60;
        const y = shift.far.y + 188 + Math.sin(time * 1.4 + i) * 14;
        const open = 2 + Math.abs(Math.sin(time * 11 + i)) * 4;
        const c = ['#fff4c0', '#f7b0c8', '#b8d8ff'][i];
        dab(ctx, x - open / 2, y, open, 6, -0.4, c);
        dab(ctx, x + open / 2, y, open, 6, 0.4, c);
      }
    }
  }
}

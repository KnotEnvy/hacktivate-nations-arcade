// Aunt Hazel's first season: one small job at a time, shown on the thing to
// touch. Nothing is locked; doing the job any way moves on.

import { portrait } from '../render/creatures';
import { brushLine, place, type Ctx } from '../render/brush';
import { card, text, wrap } from '../render/kit';
import type { Rect } from '../render/layout';
import type { Stage } from '../render/stage';
import { isRipe, ownedTiles } from '../sim/rules';
import type { App } from './app';

export interface Lesson {
  id: 'dig' | 'seed' | 'sow' | 'water' | 'sleep' | 'wait' | 'pick' | 'sell' | 'town';
  text: string;
  target: Rect;
}



export function lessonFor(app: App, townSeen: boolean): Lesson | null {
  const farm = app.farm;
  const tiles = ownedTiles(farm).map(i => farm.tiles[i]);
  const { field, shelf } = app.stage;
  const { sleep: SLEEP, seed: SEEDS, water: WATER } = shelf;
  const { market: MARKET, town: TOWN } = shelf;
  const step = (id: Lesson['id'], value: string, target: Rect): Lesson => ({
    id,
    text: value,
    target,
  });
  if (farm.totals.harvests === 0) {
    const dug = tiles.filter(t => t.tilled).length;
    const sown = tiles.filter(t => t.crop && !t.dead);
    if (farm.energy < 1 && !tiles.some(isRipe)) {
      return step('sleep', 'That is a full day. Tap Sleep and carry on tomorrow.', SLEEP);
    }
    if (sown.length < 4) {
      if (dug < 4 && !sown.length) {
        return step('dig', 'Welcome, love! Drag across the grass to dig beds.', field);
      }
      if (!app.seed) {
        return step('seed', 'Now tap Seeds and pick radish. They are quick.', SEEDS);
      }
      return step('sow', 'Drag over the dug beds to sow them.', field);
    }
    if (sown.some(t => t.water === 0 && !isRipe(t))) {
      return step('water', 'Dry beds do not grow. Tap the Water button.', WATER);
    }
    if (!tiles.some(isRipe)) {
      return farm.day === 0
        ? step('sleep', 'All watered. Tap Sleep and see the morning.', SLEEP)
        : step('wait', 'Keep them wet and Sleep. Weather shows up top.', SLEEP);
    }
    return step('pick', 'Ripe! Drag across them to pick.', field);
  }
  if (farm.totals.sales === 0) {
    return step('sell', 'Now sell at Market. Next, sow a different family.', MARKET);
  }
  if (!townSeen) {
    return step('town', 'Last thing: look in on Town. Neighbours ask.', TOWN);
  }
  return null;
}

export function drawLesson(
  ctx: Ctx,
  lesson: Lesson,
  time: number,
  stage: Stage
): void {
  const { target } = lesson;
  // A bobbing marker over the thing to touch.
  const bob = Math.sin(time * 5) * 5;
  // The tall tray's keys are stacked, so there the marker must not reach up
  // over the name of the key above.
  const tray = stage.tall && target.y > stage.barY;
  ctx.save();
  ctx.strokeStyle = '#fff3a8';
  ctx.lineWidth = tray ? 6 : 3.5;
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = -time * 24;
  ctx.strokeRect(target.x - 3, target.y - 3, target.w + 6, target.h + 6);
  ctx.restore();
  const bubble = stage.lesson;
  card(ctx, bubble.x, bubble.y, bubble.w, bubble.h, 'paper');
  const face = stage.tall ? 92 : 66;
  const size = stage.tall ? 32 : 23;
  const left = bubble.x + face + 18;
  const middle = bubble.y + bubble.h / 2;
  place(ctx, portrait('hazel').canvas, bubble.x + 8, middle - face / 2, face, face);
  const room = stage.skip.x - left - 10;
  const lines = wrap(ctx, lesson.text, room, size, 700).slice(0, 3);
  lines.forEach((line, i) =>
    text(ctx, line, left, middle + (i - (lines.length - 1) / 2) * (size + 5), {
      size,
      weight: 700,
    })
  );
  // Last, so the bubble never covers it.
  const ax = target.x + target.w / 2;
  const ay = tray ? target.y + 14 + bob * 0.4 : target.y - 14 + bob;
  const deep = tray ? 11 : 18;
  brushLine(ctx, ax - 15, ay - deep, ax, ay, 11, '#4a2c18');
  brushLine(ctx, ax + 15, ay - deep, ax, ay, 11, '#4a2c18');
  brushLine(ctx, ax - 15, ay - deep, ax, ay, 5.5, '#ffd23a');
  brushLine(ctx, ax + 15, ay - deep, ax, ay, 5.5, '#ffd23a');
}

// Aunt Hazel's first season: one small job at a time, shown on the thing to
// touch. Nothing is locked; doing the job any way moves on.

import { portrait } from '../render/creatures';
import { brushLine, type Ctx } from '../render/brush';
import { card, text, wrap } from '../render/kit';
import { FIELD_X, FIELD_Y, TILE_H, TILE_W, type Rect } from '../render/layout';
import { isRipe, ownedRect, ownedTiles } from '../sim/rules';
import type { App } from './app';

export interface Lesson {
  id: 'dig' | 'seed' | 'sow' | 'water' | 'sleep' | 'wait' | 'pick' | 'sell' | 'town';
  text: string;
  target: Rect;
}

const SLEEP: Rect = { x: 584, y: 508, w: 132, h: 88 };
const SEEDS: Rect = { x: 88, y: 508, w: 80, h: 88 };
const WATER: Rect = { x: 170, y: 508, w: 80, h: 88 };
const MARKET: Rect = { x: 340, y: 508, w: 78, h: 88 };
const TOWN: Rect = { x: 420, y: 508, w: 78, h: 88 };

export function lessonFor(app: App, townSeen: boolean): Lesson | null {
  const farm = app.farm;
  const tiles = ownedTiles(farm).map(i => farm.tiles[i]);
  const rect = ownedRect(farm.land);
  const field: Rect = {
    x: FIELD_X + rect.col * TILE_W,
    y: FIELD_Y,
    w: rect.cols * TILE_W,
    h: rect.rows * TILE_H,
  };
  const step = (id: Lesson['id'], value: string, target: Rect): Lesson => ({
    id,
    text: value,
    target,
  });
  if (farm.totals.harvests === 0) {
    const dug = tiles.filter(t => t.tilled).length;
    const sown = tiles.filter(t => t.crop && !t.dead);
    if (farm.energy < 1 && !tiles.some(isRipe)) {
      return step('sleep', 'That is a full day. Tap Sleep, and carry on tomorrow.', SLEEP);
    }
    if (sown.length < 4) {
      if (dug < 4 && !sown.length) {
        return step('dig', 'Welcome, love! Drag across the grass to dig a few beds.', field);
      }
      if (!app.seed) {
        return step('seed', 'Good digging. Now tap Seeds and pick radish: they are quick.', SEEDS);
      }
      return step('sow', 'Drag over the dug beds to sow them.', field);
    }
    if (sown.some(t => t.water === 0 && !isRipe(t))) {
      return step('water', 'Dry beds do not grow. Drag with Water, or tap the Water button.', WATER);
    }
    if (!tiles.some(isRipe)) {
      return farm.day === 0
        ? step('sleep', 'All watered. Tap Sleep, and see what morning brings.', SLEEP)
        : step('wait', 'Keep them wet and Sleep until ripe. The top strip is the weather ahead.', SLEEP);
    }
    return step('pick', 'Ripe! Drag across them to pick.', field);
  }
  if (farm.totals.sales === 0) {
    return step('sell', 'Now to Market and sell. Next time, sow a different family.', MARKET);
  }
  if (!townSeen) {
    return step('town', 'Last thing: neighbours post orders in Town. Do look in.', TOWN);
  }
  return null;
}

export const SKIP_RECT: Rect = { x: 586, y: 78, w: 72, h: 46 };

export function drawLesson(ctx: Ctx, lesson: Lesson, time: number): void {
  const { target } = lesson;
  // A bobbing marker over the thing to touch.
  const bob = Math.sin(time * 5) * 5;
  ctx.save();
  ctx.strokeStyle = '#fff3a8';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = -time * 24;
  ctx.strokeRect(target.x - 3, target.y - 3, target.w + 6, target.h + 6);
  ctx.restore();
  const ax = target.x + target.w / 2;
  const ay = target.y - 14 + bob;
  brushLine(ctx, ax - 15, ay - 18, ax, ay, 11, '#4a2c18');
  brushLine(ctx, ax + 15, ay - 18, ax, ay, 11, '#4a2c18');
  brushLine(ctx, ax - 15, ay - 18, ax, ay, 5.5, '#ffd23a');
  brushLine(ctx, ax + 15, ay - 18, ax, ay, 5.5, '#ffd23a');

  card(ctx, 140, 68, 524, 74, 'paper');
  ctx.drawImage(portrait('hazel').canvas, 148, 74, 62, 62);
  const lines = wrap(ctx, lesson.text, 360, 19, 700).slice(0, 2);
  lines.forEach((line, i) =>
    text(ctx, line, 218, 105 + (i - (lines.length - 1) / 2) * 25, {
      size: 19,
      weight: 700,
    })
  );
}

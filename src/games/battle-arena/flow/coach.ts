// First-bout teaching by doing: a checklist that ticks itself off.

import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { CREAM, INK, upright, view } from '../render/view';
import type { Intent, SimEvent } from '../sim/types';

type Lesson = 'move' | 'strike' | 'heavy' | 'dodge' | 'parry';

const LESSONS: Array<{
  id: Lesson;
  keys: string;
  touch: string;
  need: number;
}> = [
  { id: 'move', keys: 'WASD', touch: 'Stick', need: 24 },
  { id: 'strike', keys: 'J x3', touch: 'Hit x3', need: 3 },
  { id: 'heavy', keys: 'K heavy', touch: 'Heavy', need: 1 },
  { id: 'dodge', keys: 'Space', touch: 'Dodge', need: 1 },
  { id: 'parry', keys: 'L parry', touch: 'Parry', need: 1 },
];

export class Coach {
  private done: Record<Lesson, number> = {
    move: 0,
    strike: 0,
    heavy: 0,
    dodge: 0,
    parry: 0,
  };

  watch(intent: Intent): void {
    if (intent.mx || intent.my) this.done.move += 1;
    if (intent.heavy) this.done.heavy += 1;
    if (intent.parry) this.done.parry += 1;
  }

  see(e: SimEvent): void {
    if (e.t === 'swing' && e.player && !e.heavy) this.done.strike += 1;
    if (e.t === 'dodge' && e.player) this.done.dodge += 1;
  }

  get complete(): boolean {
    return LESSONS.every(l => this.done[l.id] >= l.need);
  }

  draw(ctx: CanvasRenderingContext2D, touch: boolean): void {
    if (this.complete) return;
    if (upright()) return this.drawTall(ctx);
    const wide = 146;
    const left = 400 - (LESSONS.length * (wide + 8) - 8) / 2;
    LESSONS.forEach((l, i) => {
      const x = left + i * (wide + 8);
      const ok = this.done[l.id] >= l.need;
      roundRectPath(ctx, x, 548, wide, 44, 10);
      ctx.fillStyle = ok ? '#1f6f67' : INK;
      ctx.fill();
      ctx.strokeStyle = ok ? '#8fe3d8' : CREAM;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      if (ok) {
        ctx.moveTo(x + 10, 570);
        ctx.lineTo(x + 16, 578);
        ctx.lineTo(x + 26, 562);
        ctx.lineWidth = 4;
        ctx.stroke();
      } else {
        ctx.arc(x + 18, 570, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = sansFont(22, 800);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = CREAM;
      ctx.fillText(touch ? l.touch : l.keys, x + 36, 578);
    });
  }

  /** Three chips over two, under the fight, named for the buttons below. */
  private drawTall(ctx: CanvasRenderingContext2D): void {
    const foot = view.height - view.bottom;
    const high = Math.min(60, Math.floor((foot - 18) / 2));
    LESSONS.forEach((l, i) => {
      const row = i < 3 ? 0 : 1;
      const wide = 236;
      const x = 400 - (row ? 2 : 3) * (wide + 12) * 0.5 + 6;
      const left = x + (i - row * 3) * (wide + 12);
      const y = view.bottom + 4 + row * (high + 8);
      const ok = this.done[l.id] >= l.need;
      roundRectPath(ctx, left, y, wide, high, 10);
      ctx.fillStyle = ok ? '#1f6f67' : INK;
      ctx.fill();
      ctx.strokeStyle = ok ? '#8fe3d8' : CREAM;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      const mid = y + high / 2;
      if (ok) {
        ctx.moveTo(left + 14, mid);
        ctx.lineTo(left + 22, mid + 9);
        ctx.lineTo(left + 36, mid - 11);
        ctx.lineWidth = 5;
        ctx.stroke();
      } else {
        ctx.arc(left + 24, mid, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = sansFont(30, 800);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = CREAM;
      ctx.fillText(l.touch, left + 48, mid + 11);
    });
  }
}

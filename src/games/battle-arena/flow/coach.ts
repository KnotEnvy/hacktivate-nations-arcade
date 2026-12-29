// First-bout teaching by doing: a checklist that ticks itself off.

import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { CREAM, INK } from '../render/view';
import type { Intent, SimEvent } from '../sim/types';

type Lesson = 'move' | 'strike' | 'heavy' | 'dodge' | 'parry';

const LESSONS: Array<{ id: Lesson; keys: string; touch: string; need: number }> =
  [
    { id: 'move', keys: 'Move: WASD', touch: 'Move: stick', need: 40 },
    { id: 'strike', keys: 'Strike x3: J', touch: 'Hit x3', need: 3 },
    { id: 'heavy', keys: 'Heavy: K', touch: 'Heavy', need: 1 },
    { id: 'dodge', keys: 'Dodge: Space', touch: 'Dodge', need: 1 },
    { id: 'parry', keys: 'Parry: L', touch: 'Parry', need: 1 },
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
    const wide = 128;
    const left = 400 - (LESSONS.length * (wide + 6) - 6) / 2;
    LESSONS.forEach((l, i) => {
      const x = left + i * (wide + 6);
      const ok = this.done[l.id] >= l.need;
      roundRectPath(ctx, x, 564, wide, 28, 8);
      ctx.fillStyle = ok ? '#1f6f67' : INK;
      ctx.fill();
      ctx.strokeStyle = ok ? '#8fe3d8' : CREAM;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      if (ok) {
        ctx.moveTo(x + 9, 578);
        ctx.lineTo(x + 13, 583);
        ctx.lineTo(x + 20, 573);
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.arc(x + 14, 578, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = sansFont(13, 800);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = CREAM;
      ctx.fillText(touch ? l.touch : l.keys, x + 26, 583);
    });
  }
}

// First-bout teaching by doing: a checklist that ticks itself off.

import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CREAM, INK, upright, view } from '../render/view';
import type { Intent, SimEvent } from '../sim/types';

type Lesson = 'move' | 'strike' | 'heavy' | 'dodge' | 'parry' | 'signature';

/** Sim steps a ticked move stays up, then takes to fold away. */
const HELD = 40;
const FOLD = 14;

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
  { id: 'signature', keys: 'E sig', touch: 'Sig', need: 1 },
];

type Chip = [(typeof LESSONS)[number], number];

export class Coach {
  private done: Record<Lesson, number> = {
    move: 0,
    strike: 0,
    heavy: 0,
    dodge: 0,
    parry: 0,
    signature: 0,
  };
  /** The step each move was finished on. */
  private ticked: Partial<Record<Lesson, number>> = {};
  private now = 0;

  watch(intent: Intent): void {
    this.now += 1;
    if (intent.mx || intent.my) this.count('move');
    if (intent.heavy) this.count('heavy');
    if (intent.parry) this.count('parry');
  }

  see(e: SimEvent): void {
    if (e.t === 'swing' && e.player && !e.heavy) this.count('strike');
    if (e.t === 'dodge' && e.player) this.count('dodge');
    // Counted when the move itself starts, not on a press with no meter.
    if (e.t === 'script' && e.player) this.count('signature');
  }

  private count(id: Lesson): void {
    this.done[id] += 1;
    const { need } = LESSONS.find(l => l.id === id)!;
    if (this.done[id] >= need) this.ticked[id] ??= this.now;
  }

  get complete(): boolean {
    return LESSONS.every(l => this.done[l.id] >= l.need);
  }

  /** The moves still on screen, each with how much of its chip is left. */
  private chips(): Chip[] {
    const still = getPlayerSettings().reducedMotion;
    const chips: Chip[] = [];
    for (const l of LESSONS) {
      const at = this.ticked[l.id];
      const over = at === undefined ? 0 : this.now - at - HELD;
      const left = over <= 0 ? 1 : still ? 0 : 1 - over / FOLD;
      if (left > 0) chips.push([l, left]);
    }
    return chips;
  }

  /** Whether any of the list is still up. */
  get visible(): boolean {
    return this.chips().length > 0;
  }

  draw(ctx: CanvasRenderingContext2D, touch: boolean): void {
    const chips = this.chips();
    if (!chips.length) return;
    if (upright()) return this.drawTall(ctx, chips);
    const gap = 8;
    const wide = Math.min(
      146,
      Math.floor((784 - (chips.length - 1) * gap) / chips.length)
    );
    const left = 400 - (chips.length * (wide + gap) - gap) / 2;
    chips.forEach(([l, share], i) => {
      const x = left + i * (wide + gap);
      const ok = this.done[l.id] >= l.need;
      ctx.save();
      fold(ctx, 592, share);
      roundRectPath(ctx, x, 548, wide, 44, 10);
      ctx.fillStyle = ok ? '#1f6f67' : INK;
      ctx.fill();
      ctx.strokeStyle = ok ? '#8fe3d8' : CREAM;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      if (ok) {
        ctx.moveTo(x + 8, 570);
        ctx.lineTo(x + 14, 578);
        ctx.lineTo(x + 24, 562);
        ctx.lineWidth = 4;
        ctx.stroke();
      } else {
        ctx.arc(x + 16, 570, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = sansFont(22, 800);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = CREAM;
      ctx.fillText(touch ? l.touch : l.keys, x + 31, 578, wide - 36);
      ctx.restore();
    });
  }

  /** Up to two rows of three under the fight, named for the buttons below. */
  private drawTall(ctx: CanvasRenderingContext2D, chips: Chip[]): void {
    const foot = view.height - view.bottom;
    const high = Math.min(60, Math.floor((foot - 18) / 2));
    chips.forEach(([l, share], i) => {
      const row = i < 3 ? 0 : 1;
      const inRow = row ? chips.length - 3 : Math.min(3, chips.length);
      const wide = 236;
      const left =
        400 - (inRow * (wide + 12) - 12) / 2 + (i - row * 3) * (wide + 12);
      const y = view.bottom + 4 + row * (high + 8);
      const ok = this.done[l.id] >= l.need;
      ctx.save();
      fold(ctx, y + high, share);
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
      ctx.restore();
    });
  }
}

/** Squashes what follows down onto the line `foot`, to `share` of its height. */
function fold(
  ctx: CanvasRenderingContext2D,
  foot: number,
  share: number
): void {
  if (share >= 1) return;
  ctx.translate(0, foot * (1 - share));
  ctx.scale(1, share);
}

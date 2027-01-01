// The weight behind the big moments: a burst where a heavy blow lands, the ring
// of blades on a parry, a signature's name across the readouts and the stamp
// that ends a bout. Drawing only, and no dice: every shape is the same each
// time, so a seeded run plays the same whatever is on screen.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BOSSES } from '../content/bosses';
import { portrait } from '../screens/portrait';
import type { Crest, KindId } from '../sim/types';
import { HUD } from './hudMetrics';
import type { Palette } from './palettes';
import { headline, slab } from './ui';
import { CREAM, INK, SQUASH, upright, view } from './view';

type BurstKind = 'blow' | 'clash' | 'fall';

interface Burst {
  kind: BurstKind;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
}

const LIFE: Record<BurstKind, number> = { blow: 0.3, clash: 0.45, fall: 0.6 };
const REACH: Record<BurstKind, number> = { blow: 66, clash: 66, fall: 104 };
const RIBBON = 1.2;
const STAMP = 1.1;

/** How far a burst has spread; Reduce motion shows it grown from the start. */
const grown = (kind: BurstKind, k: number): number => {
  const out = getPlayerSettings().reducedMotion ? 0.8 : 1 - (1 - k) * (1 - k);
  return REACH[kind] * (0.4 + 0.6 * out);
};

interface Ribbon {
  name: string;
  kind: KindId;
  palette: Palette;
  crest: Crest | null;
  t: number;
}

export class Moments {
  private bursts: Burst[] = [];
  private ribbon: Ribbon | null = null;
  private word = '';
  private stamped = 0;

  clear(): void {
    this.bursts.length = 0;
    this.ribbon = null;
    this.word = '';
  }

  burst(kind: BurstKind, x: number, y: number, color: string = CREAM): void {
    if (this.bursts.length > 5) this.bursts.shift();
    this.bursts.push({ kind, x, y, t: 0, life: LIFE[kind], color });
  }

  /** A signature move, named large with the fighter who threw it. */
  name(
    name: string,
    kind: KindId,
    palette: Palette,
    boss: keyof typeof BOSSES | null
  ): void {
    const crest = boss ? BOSSES[boss].crest : null;
    this.ribbon = { name: name.toUpperCase(), kind, palette, crest, t: 0 };
  }

  stamp(word: string): void {
    this.word = word;
    this.stamped = 0;
  }

  update(dt: number): void {
    for (const b of this.bursts) b.t += dt;
    this.bursts = this.bursts.filter(b => b.t < b.life);
    if (this.ribbon && (this.ribbon.t += dt) >= RIBBON) this.ribbon = null;
    if (this.word && (this.stamped += dt) >= STAMP) this.word = '';
  }

  /** Under the fighters: the sand itself cracks open where one falls. */
  drawGround(ctx: CanvasRenderingContext2D): void {
    const { flashes } = getPlayerSettings();
    for (const b of this.bursts) {
      if (b.kind !== 'fall') continue;
      const k = b.t / b.life;
      const r = grown(b.kind, k);
      ctx.globalAlpha = 0.85 * (1 - k * k);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, SQUASH);
      ctx.beginPath();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      if (flashes) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + 0.2;
          const far = r * (i % 2 ? 1.15 : 1.6);
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a - 0.14) * far, Math.sin(a - 0.14) * far);
          ctx.lineTo(Math.cos(a + 0.14) * far, Math.sin(a + 0.14) * far);
          ctx.closePath();
        }
        ctx.stroke();
        ctx.fillStyle = b.color;
        ctx.fill();
      } else {
        // Flashes off: one quiet ring where they fell, nothing bright.
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Where the blow met, over the fighters. */
  drawBursts(ctx: CanvasRenderingContext2D): void {
    const { flashes } = getPlayerSettings();
    for (const b of this.bursts) {
      if (b.kind === 'fall') continue;
      const k = b.t / b.life;
      const r = grown(b.kind, k);
      ctx.globalAlpha = 1 - k * k;
      if (b.kind === 'clash') {
        // Two blades' worth of arc, thrown back from where they met.
        for (const turn of [0, Math.PI]) {
          for (const [width, color] of [
            [11, INK],
            [6, '#cfe0ff'],
          ] as const) {
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, r, r * 0.8, 0, turn - 0.9, turn + 0.9);
            ctx.strokeStyle = color;
            ctx.lineWidth = width * (1 - k * 0.6);
            ctx.stroke();
          }
        }
      }
      const spikes = b.kind === 'clash' ? 6 : 9;
      const inner = r * 0.46;
      ctx.beginPath();
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + 0.35;
        const far = r * (i % 2 ? 0.9 : 1.2);
        ctx.moveTo(
          b.x + Math.cos(a - 0.11) * inner,
          b.y + Math.sin(a - 0.11) * inner * 0.8
        );
        ctx.lineTo(b.x + Math.cos(a) * far, b.y + Math.sin(a) * far * 0.8);
        ctx.lineTo(
          b.x + Math.cos(a + 0.11) * inner,
          b.y + Math.sin(a + 0.11) * inner * 0.8
        );
        ctx.closePath();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      if (flashes) {
        ctx.fillStyle = b.color;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Over the picture: the move's name, and the word that ends it. */
  drawOver(ctx: CanvasRenderingContext2D, time: number): void {
    const still = getPlayerSettings().reducedMotion;
    const tall = upright();
    const r = this.ribbon;
    if (r) {
      // It takes the crowd readout's place, so it never lies over the fight.
      const box = tall ? HUD().ribbon : { x: 286, y: 8, w: 228, h: 82 };
      const inn = still ? 1 : Math.min(1, r.t / 0.12);
      const x = box.x - (1 - inn) * (1 - inn) * 60;
      ctx.globalAlpha = r.t > RIBBON - 0.15 ? (RIBBON - r.t) / 0.15 : 1;
      slab(ctx, x, box.y, box.w, box.h, r.palette.cloth);
      const face = tall ? box.h * 2 : 62;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, box.y + 2, face, box.h - 4);
      ctx.clip();
      ctx.fillStyle = INK;
      ctx.fillRect(x + 2, box.y + 2, face, box.h - 4);
      portrait(
        ctx,
        r.kind,
        r.palette,
        x + face / 2,
        box.y + (tall ? box.h * 1.46 : 118),
        tall ? box.h / 56 : 1.35,
        Math.PI * 0.35,
        time,
        false,
        r.crest
      );
      ctx.restore();
      const room = box.w - face - 20;
      const size = Math.min(
        tall ? Math.round(box.h * 0.6) : 30,
        Math.floor(room / (r.name.length * 0.66))
      );
      const mid = x + face + 10 + room / 2;
      headline(ctx, r.name, mid, box.y + box.h / 2 + size * 0.36, size);
      ctx.globalAlpha = 1;
    }
    if (this.word) {
      const t = this.stamped;
      const pop = still ? 1 : 1 + Math.max(0, 0.12 - t) * 5;
      const y = view.top + (view.bottom - view.top) * (tall ? 0.2 : 0.24);
      ctx.save();
      ctx.translate(400, y);
      ctx.scale(pop, pop);
      ctx.rotate(-0.06);
      ctx.globalAlpha = t > STAMP - 0.2 ? (STAMP - t) / 0.2 : 1;
      headline(ctx, this.word, 0, 0, tall ? 150 : 92, CREAM, '#f4535f');
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

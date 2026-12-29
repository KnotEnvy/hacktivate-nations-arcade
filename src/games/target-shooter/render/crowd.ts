// The people watching from behind the range. They follow your shots, throw up
// their arms for a fine one and clutch their faces at a bad one.

import { createRng } from '@/games/shared/fx/juice';
import { board, INK, text, type Ctx } from './kit';
import type { CrowdLook } from './places';

export type Reaction = 'cheer' | 'clap' | 'gasp' | 'sigh';

const LASTS: Record<Reaction, number> = {
  cheer: 1.7,
  clap: 0.9,
  gasp: 1.2,
  sigh: 1.4,
};

interface Person {
  x: number;
  y: number;
  r: number;
  hat: number;
  /** A scarf or ribbon, so the row is not all one shade. */
  accent: string | null;
  /** Seconds this one is slow to catch on. */
  lag: number;
  /** How readily they join in, 0..1. */
  keen: number;
}

const ACCENTS = ['#a63c4c', '#c99a3a', '#3f8a86', '#7b5ca8', '#c9b494'];

function row(seed: number, baseY: number, from: number, gap: number): Person[] {
  const rng = createRng(seed);
  const people: Person[] = [];
  for (let x = from; x < 790; x += gap * (0.82 + rng() * 0.4)) {
    const child = rng() < 0.1;
    people.push({
      x,
      y: baseY + rng() * 12 + (child ? 14 : 0),
      r: (child ? 7 : 9.5) + rng() * 2,
      hat: Math.floor(rng() * 7),
      accent: rng() < 0.34 ? ACCENTS[Math.floor(rng() * ACCENTS.length)] : null,
      lag: rng() * 0.22,
      keen: rng(),
    });
  }
  return people;
}

const BACK = row(41, 408, 62, 40);
const FRONT = row(97, 428, 50, 52);

export class Crowd {
  private mood: Reaction | null = null;
  private age = 0;
  private strength = 0;
  private lookX = 400;
  private shout: { text: string; x: number; left: number } | null = null;

  /** Heads turn to where the last shot went. */
  watch(x: number): void {
    this.lookX = x;
  }

  react(mood: Reaction, strength: number, word?: string): void {
    // A small reaction never cuts a big one short.
    if (this.mood && this.age < 0.5 && strength < this.strength) return;
    this.mood = mood;
    this.strength = Math.min(1, strength);
    this.age = 0;
    if (word) {
      const side = this.lookX < 400 ? 1 : 0;
      this.shout = { text: word, x: side ? 668 : 132, left: 1.3 };
    }
  }

  get reaction(): Reaction | null {
    return this.mood;
  }

  update(dt: number): void {
    if (this.shout && (this.shout.left -= dt) <= 0) this.shout = null;
    if (!this.mood) return;
    this.age += dt;
    if (this.age >= LASTS[this.mood] + 0.25) this.mood = null;
  }

  /** How far into the reaction one person is, 0..1 and back to 0. */
  private swell(p: Person): number {
    if (!this.mood || p.keen > 0.15 + this.strength * 0.65) return 0;
    const t = (this.age - p.lag) / LASTS[this.mood];
    if (t <= 0 || t >= 1) return 0;
    return Math.min(1, t * 6, (1 - t) * 3);
  }

  draw(ctx: Ctx, look: CrowdLook, time: number, still: boolean): void {
    const t = still ? 0 : time;
    for (const [people, coat, rim, back] of [
      [BACK, look.back, look.rim, true],
      [FRONT, look.front, look.rim, false],
    ] as const) {
      ctx.globalAlpha = back ? 0.94 : 1;
      for (const p of people) this.person(ctx, p, coat, rim, t, still);
      ctx.globalAlpha = 1;
    }
  }

  private person(
    ctx: Ctx,
    p: Person,
    coat: string,
    rim: string,
    t: number,
    still: boolean
  ): void {
    const k = this.swell(p);
    const mood = this.mood;
    const hop =
      mood === 'cheer' && !still
        ? Math.abs(Math.sin((this.age - p.lag) * 11)) * 9 * k * this.strength
        : 0;
    const droop = mood === 'sigh' ? 5 * k : 0;
    const flinch = mood === 'gasp' ? 4 * k : 0;
    const x = p.x + Math.sin(t * 0.9 + p.x) * 1.2;
    const y = p.y - hop + droop - flinch + Math.sin(t * 1.6 + p.x * 0.3) * 1.1;
    const turn = Math.max(-1, Math.min(1, (this.lookX - p.x) / 220));
    const hx = x + turn * 2.6;
    const r = p.r;

    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.9, y + 90);
    ctx.lineTo(x - r * 1.75, y + r * 2.2);
    ctx.quadraticCurveTo(x - r * 1.5, y + r * 0.9, x, y + r * 0.8);
    ctx.quadraticCurveTo(x + r * 1.5, y + r * 0.9, x + r * 1.75, y + r * 2.2);
    ctx.lineTo(x + r * 1.9, y + 90);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, y, r, 0, Math.PI * 2);
    ctx.fill();
    hat(ctx, p.hat, hx, y, r);

    // Lamplight catching the top of the head and one shoulder.
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(hx, y, r, Math.PI * 1.05, Math.PI * 1.65);
    ctx.moveTo(x - r * 1.72, y + r * 2.2);
    ctx.quadraticCurveTo(x - r * 1.5, y + r, x - r * 0.4, y + r * 0.86);
    ctx.stroke();

    if (p.accent) {
      ctx.fillStyle = p.accent;
      ctx.fillRect(x - r * 0.8, y + r * 0.86, r * 1.6, 3.5);
      ctx.fillRect(x + r * 0.2, y + r * 0.86, 3.5, 10);
    }

    if (k > 0.05) this.arms(ctx, mood!, x, y, r, k, coat, p);
  }

  private arms(
    ctx: Ctx,
    mood: Reaction,
    x: number,
    y: number,
    r: number,
    k: number,
    coat: string,
    p: Person
  ): void {
    if (mood === 'sigh') return;
    ctx.strokeStyle = coat;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const hands: Array<[number, number]> = [];
    ctx.beginPath();
    for (const side of [-1, 1]) {
      const sx = x + side * r * 1.35;
      const sy = y + r * 1.9;
      let hx: number;
      let hy: number;
      if (mood === 'cheer') {
        const wave = Math.sin(this.age * 13 + p.x + side) * 4;
        hx = x + side * r * 2.1 + wave;
        hy = sy - r * 3.6 * k;
      } else if (mood === 'clap') {
        const apart = 2 + Math.abs(Math.sin(this.age * 22 + p.lag * 30)) * 7;
        hx = x + side * apart;
        hy = sy - r * 0.9 * k;
      } else {
        hx = x + side * r * 0.95;
        hy = sy - r * 1.8 * k;
      }
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + side * r * 0.9, (sy + hy) / 2 + 4, hx, hy);
      hands.push([hx, hy]);
    }
    ctx.stroke();
    ctx.fillStyle = '#c9906c';
    for (const [hx, hy] of hands) {
      ctx.beginPath();
      ctx.arc(hx, hy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineCap = 'butt';
  }

  /** A word called out from one side of the crowd. */
  drawShout(ctx: Ctx): void {
    const s = this.shout;
    if (!s) return;
    ctx.globalAlpha = Math.min(1, s.left * 4);
    const w = 96;
    board(ctx, s.x - w / 2, 370, w, 34, {
      fill: '#f6e7c8',
      rim: INK,
      radius: 16,
    });
    text(ctx, s.text, s.x, 388, { size: 21, color: INK, display: true });
    ctx.globalAlpha = 1;
  }
}

function hat(ctx: Ctx, kind: number, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (kind === 1) {
    ctx.rect(x - r * 1.35, y - r * 0.8, r * 2.7, 3);
    ctx.rect(x - r * 0.8, y - r * 1.9, r * 1.6, r * 1.2);
  } else if (kind === 2) {
    ctx.arc(x, y - r * 0.55, r * 1.06, Math.PI, 0);
    ctx.rect(x - r * 1.3, y - r * 0.62, r * 2.6, 2.5);
  } else if (kind === 3) {
    ctx.arc(x, y - r * 0.2, r * 1.28, Math.PI * 0.92, Math.PI * 2.08);
  } else if (kind === 4) {
    ctx.ellipse(x + 2, y - r * 0.85, r * 1.2, r * 0.45, -0.15, 0, Math.PI * 2);
  } else if (kind === 5) {
    ctx.arc(x, y - r * 1.15, r * 0.55, 0, Math.PI * 2);
  }
  ctx.fill();
}

// The wall behind the cabinet: one painted scene per mood, cached, with a few
// drifting motes, bubbles or drops on top.

import { withAlpha } from '@/games/shared/hud/canvasUi';
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { layer } from './cache';
import { MOODS, type Mood } from './theme';

type Ctx = CanvasRenderingContext2D;

function glowDisc(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  a: number
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, a));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Faint wood panelling shared by every mood. */
function panelling(ctx: Ctx): void {
  for (let x = 0; x < 800; x += 50) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x, 0, 2, 600);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.fillRect(x + 2, 0, 1, 600);
  }
}

function lanterns(ctx: Ctx, mood: Mood): void {
  // Kept to the edges, clear of the menu title.
  const bulbs: [number, number][] = [
    [30, 62],
    [70, 28],
    [112, 46],
    [690, 44],
    [734, 24],
    [774, 68],
  ];
  for (const [x, y] of bulbs) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, y);
    ctx.stroke();
    glowDisc(ctx, x, y + 6, 70, mood.lamp, 0.2);
    ctx.fillStyle = '#1a1014';
    ctx.fillRect(x - 4, y - 4, 8, 6);
    ctx.fillStyle = withAlpha(mood.lamp, 0.85);
    ctx.beginPath();
    ctx.arc(x, y + 8, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function moonwater(ctx: Ctx, mood: Mood): void {
  // A moon too large to be mistaken for anything on the panels.
  glowDisc(ctx, 690, 250, 300, mood.lamp, 0.24);
  ctx.fillStyle = 'rgba(217, 236, 255, 0.16)';
  ctx.beginPath();
  ctx.arc(690, 250, 170, 0, Math.PI * 2);
  ctx.fill();
  const rng = createRng(12);
  ctx.strokeStyle = withAlpha(mood.lamp, 0.22);
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const y = 420 + rng() * 180;
    const x = rng() * 800;
    const w = 10 + rng() * 50 * ((y - 380) / 220);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  }
}

function leaf(
  ctx: Ctx,
  x: number,
  y: number,
  angle: number,
  len: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.3, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.3, 0, 0);
  ctx.fill();
  ctx.restore();
}

function glasshouse(ctx: Ctx, mood: Mood): void {
  ctx.strokeStyle = withAlpha(mood.lamp, 0.16);
  ctx.lineWidth = 4;
  for (const cx of [126, 674]) {
    ctx.beginPath();
    ctx.moveTo(cx - 100, 600);
    ctx.lineTo(cx - 100, 160);
    ctx.arc(cx, 160, 100, Math.PI, 0);
    ctx.lineTo(cx + 100, 600);
    ctx.moveTo(cx, 60);
    ctx.lineTo(cx, 600);
    ctx.moveTo(cx - 100, 260);
    ctx.lineTo(cx + 100, 260);
    ctx.stroke();
  }
  const rng = createRng(31);
  for (let i = 0; i < 70; i++) {
    const left = i % 2 === 0;
    const x = left ? rng() * 90 - 20 : 730 + rng() * 90;
    const y = 380 + rng() * 240;
    const tone = rng() < 0.5 ? '#0f3f27' : '#09301d';
    leaf(ctx, x, y, (left ? -1 : 4.2) + rng() * 1.4, 40 + rng() * 60, tone);
  }
}

function neonRain(ctx: Ctx, mood: Mood): void {
  const rng = createRng(77);
  for (let x = -10; x < 800; x += 58) {
    const h = 110 + rng() * 190;
    ctx.fillStyle = '#0c0614';
    ctx.fillRect(x, 600 - h, 52, h);
    for (let wy = 600 - h + 12; wy < 590; wy += 18) {
      for (let wx = x + 8; wx < x + 46; wx += 14) {
        if (rng() < 0.28) {
          ctx.fillStyle = withAlpha(rng() < 0.5 ? mood.lamp : '#5be6ff', 0.4);
          ctx.fillRect(wx, wy, 6, 8);
        }
      }
    }
  }
  glowDisc(ctx, 60, 250, 240, mood.lamp, 0.16);
  glowDisc(ctx, 740, 180, 240, '#5be6ff', 0.12);
}

function northlight(ctx: Ctx, mood: Mood): void {
  const rng = createRng(5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = 0; i < 110; i++) {
    const r = rng() < 0.9 ? 0.8 : 1.6;
    ctx.fillRect(rng() * 800, rng() * 380, r, r);
  }
  const bands: [string, number][] = [
    ['#3fe0b8', 120],
    [mood.lamp, 180],
    ['#b36bff', 250],
  ];
  for (const [color, base] of bands) {
    for (let x = 0; x <= 800; x += 8) {
      const y = base + Math.sin(x / 90 + base) * 34 + Math.sin(x / 37) * 12;
      const g = ctx.createLinearGradient(0, y - 90, 0, y + 14);
      g.addColorStop(0, withAlpha(color, 0));
      g.addColorStop(0.85, withAlpha(color, 0.14));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, y - 90, 8, 104);
    }
  }
  ctx.fillStyle = '#05060f';
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.lineTo(0, 520);
  ctx.lineTo(110, 452);
  ctx.lineTo(230, 540);
  ctx.lineTo(400, 500);
  ctx.lineTo(600, 548);
  ctx.lineTo(712, 462);
  ctx.lineTo(800, 516);
  ctx.lineTo(800, 600);
  ctx.closePath();
  ctx.fill();
}

const SCENES = [lanterns, moonwater, glasshouse, neonRain, northlight];

function paint(ctx: Ctx, index: number): void {
  const mood = MOODS[index];
  const sky = ctx.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, mood.top);
  sky.addColorStop(1, mood.bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 600);
  panelling(ctx);
  // The light box spilling out around the well.
  glowDisc(ctx, 400, 360, 380, mood.lamp, 0.2);
  SCENES[index](ctx, mood);
  const floor = ctx.createLinearGradient(0, 470, 0, 600);
  floor.addColorStop(0, 'rgba(0, 0, 0, 0)');
  floor.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 470, 800, 130);
}

interface Speck {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}

export class Backdrop {
  private readonly scenes: (HTMLCanvasElement | null)[] = MOODS.map(() => null);
  private readonly specks: Speck[];
  private time = 0;
  private current = 0;
  private previous = 0;
  private fade = 1;

  constructor() {
    const rng = createRng(2024);
    this.specks = Array.from({ length: 46 }, () => ({
      x: rng() * 800,
      y: rng() * 600,
      speed: 0.4 + rng(),
      size: 0.8 + rng() * 2,
      phase: rng() * Math.PI * 2,
    }));
  }

  set(index: number, instant = false): void {
    if (index === this.current) return;
    this.previous = this.current;
    this.current = index;
    this.fade = instant ? 1 : 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.fade = Math.min(1, this.fade + dt / 1.1);
  }

  private scene(index: number): HTMLCanvasElement {
    return (this.scenes[index] ??= layer(800, 600, ctx => paint(ctx, index)));
  }

  draw(ctx: Ctx): void {
    if (this.fade < 1) ctx.drawImage(this.scene(this.previous), 0, 0, 800, 600);
    ctx.globalAlpha = this.fade;
    ctx.drawImage(this.scene(this.current), 0, 0, 800, 600);
    ctx.globalAlpha = 1;
    this.air(ctx);
  }

  private air(ctx: Ctx): void {
    const mood = MOODS[this.current];
    const t = getPlayerSettings().reducedMotion ? 0 : this.time;
    ctx.save();
    ctx.globalAlpha = 0.5 * this.fade;
    ctx.fillStyle = mood.lamp;
    ctx.strokeStyle = mood.lamp;
    ctx.lineWidth = 1;
    for (const s of this.specks) {
      const sway = Math.sin(t * 0.7 + s.phase) * 12;
      if (mood.air === 'rain') {
        const y = (s.y + t * 340 * s.speed) % 640;
        ctx.beginPath();
        ctx.moveTo(s.x, y);
        ctx.lineTo(s.x - 4, y - 16 * s.speed);
        ctx.stroke();
      } else if (mood.air === 'bubbles') {
        const y = 640 - ((600 - s.y + t * 26 * s.speed) % 660);
        ctx.beginPath();
        ctx.arc(s.x + sway, y, s.size * 1.6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (mood.air === 'fireflies') {
        ctx.globalAlpha =
          (0.25 + 0.6 * Math.abs(Math.sin(t * s.speed + s.phase))) * this.fade;
        ctx.fillRect(
          s.x + sway * 2,
          s.y + Math.cos(t * 0.5 + s.phase) * 18,
          s.size,
          s.size
        );
      } else if (mood.air === 'stars') {
        ctx.globalAlpha =
          (0.2 + 0.5 * Math.abs(Math.sin(t * s.speed + s.phase))) * this.fade;
        ctx.fillRect(s.x, s.y * 0.6, s.size, s.size);
      } else {
        const y = 620 - ((600 - s.y + t * 12 * s.speed) % 640);
        ctx.fillRect(s.x + sway, y, s.size, s.size);
      }
    }
    ctx.restore();
  }
}

// ===== src/games/dungeon-crawl/systems/FloatingText.ts =====
// Wave L — floating combat numbers: damage taken (blood), heals (green),
// damage dealt (pale). The dice roll internally; only RESULTS reach the
// screen. World-space (camera translate already applied), capped, ticked on
// REAL dt beside the particles so hit-stop never freezes the readout.

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_TEXTS = 40;
const LIFE = 0.7;

export class FloatingTextSystem {
  private texts: FloatingText[] = [];

  push(x: number, y: number, text: string, color: string, scale = 1): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({
      x: x + (Math.random() - 0.5) * 10,
      y,
      vy: -34,
      text,
      color,
      life: LIFE,
      maxLife: LIFE,
      scale,
    });
  }

  /** A find named where it was taken: it rises straight, and rolls no dice. */
  say(x: number, y: number, text: string, color: string): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({ x, y, vy: -30, text, color, life: LIFE * 1.5, maxLife: LIFE * 1.5, scale: 0.9 });
  }

  count(): number {
    return this.texts.length;
  }

  update(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 2.2 * dt); // the rise eases off
    }
  }

  render(ctx: CanvasRenderingContext2D, minType = 0): void {
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (t.life / t.maxLife) * 1.6));
      const size = Math.max(minType, Math.round(18 * t.scale));
      ctx.font = `bold ${size}px monospace`;
      // A soot edge round the figure, so it reads on lit stone and in the dark.
      if (typeof ctx.strokeText === 'function') {
        ctx.strokeStyle = '#0c0610';
        ctx.lineWidth = Math.max(2, size / 6);
        ctx.lineJoin = 'round';
        ctx.strokeText(t.text, Math.round(t.x), Math.round(t.y));
        ctx.lineWidth = 1;
      }
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.texts = [];
  }
}

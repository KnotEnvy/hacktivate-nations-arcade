// What a landing and a clear look like. All of it is drawn over a board that
// has already moved on, so nothing here ever makes the player wait.

import {
  displayFont,
  roundRectPath,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { ParticlePool, Shake, flashAlpha } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { HIDDEN_ROWS, ROWS } from '../logic/board';
import type { Kind, Cell } from '../logic/pieces';
import { CELL, GLASS, INK, WELL } from './theme';
import { cellX, cellY } from './well';

type Ctx = CanvasRenderingContext2D;

const SHARD = 0;
const DUST = 1;
const SPARK = 2;
const SLIDE_TIME = 0.17;
const SWEEP_TIME = 0.3;

interface Popup {
  title: string;
  detail: string;
  color: string;
  age: number;
  big: boolean;
}

interface Timed {
  age: number;
  life: number;
}

export class Fx {
  readonly shake = new Shake(9, 0.012);
  private readonly pool = new ParticlePool(520);
  private popup: Popup | null = null;
  private sweeps: (Timed & { row: number })[] = [];
  private trails: (Timed & {
    col: number;
    top: number;
    bottom: number;
    color: string;
  })[] = [];
  private flashes: (Timed & { cells: Cell[] })[] = [];
  private white = 0;
  flare = 0;
  slide: number[] | null = null;
  slideT = 1;

  reset(): void {
    this.pool.clear();
    this.shake.reset();
    this.popup = null;
    this.sweeps = [];
    this.trails = [];
    this.flashes = [];
    this.white = this.flare = 0;
    this.slide = null;
    this.slideT = 1;
  }

  update(dt: number): void {
    this.pool.update(dt);
    this.shake.update(dt);
    const age = <T extends Timed>(list: T[]): T[] =>
      list.filter(item => (item.age += dt) < item.life);
    this.sweeps = age(this.sweeps);
    this.trails = age(this.trails);
    this.flashes = age(this.flashes);
    this.white = Math.max(0, this.white - dt * 3);
    this.flare = Math.max(0, this.flare - dt * 1.4);
    if (this.popup && (this.popup.age += dt) > 1.25) this.popup = null;
    this.slideT = Math.min(1, this.slideT + dt / SLIDE_TIME);
    if (this.slideT >= 1) this.slide = null;
  }

  lock(cells: Cell[]): void {
    this.flashes.push({ cells, age: 0, life: 0.14 });
  }

  hardDrop(cells: Cell[], distance: number, kind: Kind): void {
    const color = GLASS[kind].mid;
    const tops = new Map<number, number>();
    const floors = new Map<number, number>();
    for (const [col, row] of cells) {
      tops.set(col, Math.min(tops.get(col) ?? ROWS, row));
      floors.set(col, Math.max(floors.get(col) ?? 0, row));
    }
    if (distance > 1) {
      for (const [col, top] of tops) {
        this.trails.push({
          col,
          color,
          top: Math.max(HIDDEN_ROWS, top - distance),
          bottom: top,
          age: 0,
          life: 0.2,
        });
      }
    }
    for (const [col, row] of floors) {
      for (let i = 0; i < 3; i++) {
        this.pool.spawn({
          kind: DUST,
          x: cellX(col) + Math.random() * CELL,
          y: cellY(row) + CELL,
          vx: (Math.random() - 0.5) * 120,
          vy: -20 - Math.random() * 50,
          gravity: 180,
          drag: 3,
          size: 1.5 + Math.random() * 2,
          color: '#e9e2ff',
          life: 0.3 + Math.random() * 0.2,
        });
      }
    }
    this.shake.add(Math.min(0.32, 0.12 + distance * 0.012));
  }

  clear(rows: number[], contents: (Kind | null)[][]): void {
    rows.forEach((row, i) => {
      this.sweeps.push({ row, age: 0, life: SWEEP_TIME });
      contents[i].forEach((kind, col) => {
        if (!kind) return;
        for (let n = 0; n < 4; n++) {
          this.pool.spawn({
            kind: SHARD,
            x: cellX(col) + CELL * Math.random(),
            y: cellY(row) + CELL * Math.random(),
            vx: (col - 4.5) * 26 + (Math.random() - 0.5) * 150,
            vy: -60 - Math.random() * 170,
            gravity: 620,
            spin: (Math.random() - 0.5) * 16,
            size: 3 + Math.random() * 5,
            color: Math.random() < 0.3 ? GLASS[kind].core : GLASS[kind].mid,
            life: 0.45 + Math.random() * 0.4,
          });
        }
      });
    });
    // Everything above the gap starts where it was and settles.
    const slide = new Array<number>(ROWS).fill(0);
    let origin = ROWS - 1;
    for (let row = ROWS - 1; row >= 0; row--) {
      while (rows.includes(origin)) origin--;
      slide[row] = origin >= 0 ? row - origin : rows.length;
      origin--;
    }
    this.slide = slide;
    this.slideT = 0;
    this.shake.add(0.14 + rows.length * 0.08);
  }

  /** The loud one: four rows, a twist or a clean board. */
  blaze(): void {
    this.white = flashAlpha(0.3);
    this.flare = 1;
    this.shake.add(0.35);
  }

  say(title: string, detail: string, color: string, big = false): void {
    this.popup = { title, detail, color, age: 0, big };
  }

  sparkle(
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 220
  ): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.pool.spawn({
        kind: SPARK,
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 3,
        size: 1.6 + Math.random() * 1.6,
        color,
        life: 0.35 + Math.random() * 0.4,
      });
    }
  }

  drawUnder(ctx: Ctx): void {
    if (getPlayerSettings().reducedMotion) return;
    for (const t of this.trails) {
      const fade = 1 - t.age / t.life;
      const y0 = cellY(t.top);
      const y1 = cellY(t.bottom);
      if (y1 <= y0) continue;
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, withAlpha(t.color, 0));
      g.addColorStop(1, withAlpha(t.color, 0.55 * fade));
      ctx.fillStyle = g;
      ctx.fillRect(cellX(t.col) + 4, y0, CELL - 8, y1 - y0);
    }
  }

  drawOver(ctx: Ctx): void {
    // Read as it draws, so the pause card's frame changes at once.
    const { flashes, reducedMotion } = getPlayerSettings();
    for (const f of flashes ? this.flashes : []) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * (1 - f.age / f.life)})`;
      for (const [col, row] of f.cells) {
        if (row >= HIDDEN_ROWS)
          ctx.fillRect(cellX(col) + 1, cellY(row) + 1, CELL - 2, CELL - 2);
      }
    }
    for (const s of flashes ? this.sweeps : []) {
      const t = s.age / s.life;
      const grow = Math.min(1, t * 2.4);
      const h = CELL * (1 - t * t);
      ctx.fillStyle = `rgba(255, 250, 240, ${flashAlpha(0.85 * (1 - t)) + 0.08})`;
      roundRectPath(
        ctx,
        WELL.x + (WELL.w / 2) * (1 - grow) - 6 * grow,
        cellY(s.row) + (CELL - h) / 2,
        WELL.w * grow + 12 * grow,
        h,
        h / 2
      );
      ctx.fill();
    }
    if (flashes && this.white > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.white})`;
      ctx.fillRect(WELL.x, WELL.y, WELL.w, WELL.h);
    }
    // Shards, dust and sparks only drift, so Reduce motion leaves them out.
    this.pool.forEach((p, t) => {
      if (reducedMotion) return;
      ctx.globalAlpha = Math.min(1, t * 1.8);
      ctx.fillStyle = p.color;
      if (p.kind === SHARD) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.8, p.size * 0.5);
        ctx.lineTo(-p.size * 0.6, p.size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const s = p.size * (p.kind === SPARK ? 0.6 + t : 1);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    });
    ctx.globalAlpha = 1;
  }

  drawPopup(ctx: Ctx): void {
    const p = this.popup;
    if (!p) return;
    const rise = Math.min(1, p.age / 0.14);
    const fade = p.age < 0.95 ? 1 : 1 - (p.age - 0.95) / 0.3;
    const still = getPlayerSettings().reducedMotion;
    const y = WELL.y + 190 - (still ? 0 : p.age * 18);
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.translate(WELL.x + WELL.w / 2, y);
    const scale = still ? 1 : 0.7 + 0.3 * rise;
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(8, 5, 14, 0.85)';
    ctx.font = displayFont(p.big ? 40 : 28, 800);
    ctx.strokeText(p.title, 0, 0, WELL.w - 12);
    ctx.fillStyle = p.color;
    ctx.fillText(p.title, 0, 0, WELL.w - 12);
    if (p.detail) {
      ctx.font = displayFont(22, 700);
      ctx.strokeText(p.detail, 0, 30, WELL.w - 12);
      ctx.fillStyle = INK;
      ctx.fillText(p.detail, 0, 30, WELL.w - 12);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }
}

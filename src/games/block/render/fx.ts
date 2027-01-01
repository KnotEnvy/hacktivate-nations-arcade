// What a landing, a clear and a new level look like. All of it is drawn over
// a board that has already moved on, so nothing here ever makes the player
// wait.
//
// A landing has weight: the glass dips under it and springs back, dust kicks
// out and a bar of light spreads under the piece. Clears build: one row is a
// sweep and a scatter of shards; two add a warm uplight; three light the
// glass in the room's own colour; four split it into a spectrum that runs to
// the top. A new level sends the next room's light up the glass.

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
import type { Glass } from './theme';
import { cellX, cellY } from './well';

type Ctx = CanvasRenderingContext2D;

const SHARD = 0;
const DUST = 1;
const SPARK = 2;
const SLIDE_TIME = 0.17;
const SWEEP_TIME = 0.3;
const WIPE_TIME = 0.7;
/** Shards thrown per cell, and how hard, for one to four rows. */
const SHARDS = [3, 3, 4, 5];
const THROW = [0.85, 1, 1.12, 1.3];
/** The spectrum four rows split into: every pane's own colour. */
const SPECTRUM = (Object.values(GLASS) as Glass[]).map(g => g.mid);

interface Popup {
  title: string;
  detail: string;
  color: string;
  age: number;
  /** Type size of the title. */
  size: number;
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
  /** The bar of light that spreads under a piece as it lands. */
  private impacts: (Timed & { col: number; row: number; hard: number })[] = [];
  /** Light standing up from a cleared band. */
  private rises: (Timed & { top: number; rows: number; color: string })[] = [];
  private prism: (Timed & { from: number }) | null = null;
  private wipe: (Timed & { color: string }) | null = null;
  /** The glass dips under a landing: how far, and how long ago. */
  private dipSize = 0;
  private dipAge = 1;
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
    this.impacts = [];
    this.rises = [];
    this.prism = this.wipe = null;
    this.dipSize = 0;
    this.dipAge = 1;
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
    this.impacts = age(this.impacts);
    this.rises = age(this.rises);
    if (this.prism && (this.prism.age += dt) >= this.prism.life) {
      this.prism = null;
    }
    if (this.wipe && (this.wipe.age += dt) >= this.wipe.life) this.wipe = null;
    this.dipAge += dt;
    this.white = Math.max(0, this.white - dt * 3);
    this.flare = Math.max(0, this.flare - dt * 1.4);
    if (this.popup && (this.popup.age += dt) > 1.25) this.popup = null;
    this.slideT = Math.min(1, this.slideT + dt / SLIDE_TIME);
    if (this.slideT >= 1) this.slide = null;
  }

  /** The lowest cell of a piece in each of its columns. */
  private floors(cells: Cell[]): Map<number, number> {
    const floors = new Map<number, number>();
    for (const [col, row] of cells) {
      floors.set(col, Math.max(floors.get(col) ?? 0, row));
    }
    return floors;
  }

  private thud(size: number): void {
    this.dipSize = size;
    this.dipAge = 0;
  }

  /**
   * How far down the glass's contents sit this frame, in well units: a dip
   * and one small spring back. Nothing with Reduce motion on.
   */
  get dip(): number {
    if (this.dipAge > 0.3 || getPlayerSettings().reducedMotion) return 0;
    return (
      this.dipSize * Math.exp(-this.dipAge * 15) * Math.cos(this.dipAge * 30)
    );
  }

  /** Where the new level's light stands on the glass, or -1. */
  get wipeY(): number {
    if (!this.wipe || getPlayerSettings().reducedMotion) return -1;
    const t = this.wipe.age / this.wipe.life;
    return WELL.y + WELL.h - t * (WELL.h + 5 * CELL);
  }

  lock(cells: Cell[]): void {
    this.flashes.push({ cells, age: 0, life: 0.14 });
    // A piece that was dropped has already landed, and harder than this.
    if (this.dipAge < 0.02) return;
    for (const [col, row] of this.floors(cells)) {
      this.impacts.push({ col, row, hard: 0.5, age: 0, life: 0.16 });
    }
    this.thud(1.6);
  }

  levelUp(color: string): void {
    this.wipe = { color, age: 0, life: WIPE_TIME };
  }

  hardDrop(cells: Cell[], distance: number, kind: Kind): void {
    const color = GLASS[kind].mid;
    const tops = new Map<number, number>();
    const floors = this.floors(cells);
    for (const [col, row] of cells) {
      tops.set(col, Math.min(tops.get(col) ?? ROWS, row));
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
    // The further it fell, the more it kicks up and the deeper the dip.
    const force = Math.min(1, distance / 14);
    const puffs = 3 + Math.round(force * 3);
    for (const [col, row] of floors) {
      this.impacts.push({ col, row, hard: 1 + force, age: 0, life: 0.2 });
      for (let i = 0; i < puffs; i++) {
        this.pool.spawn({
          kind: DUST,
          x: cellX(col) + Math.random() * CELL,
          y: cellY(row) + CELL,
          vx: (Math.random() - 0.5) * (120 + force * 160),
          vy: -20 - Math.random() * (50 + force * 70),
          gravity: 180,
          drag: 3,
          size: 1.5 + Math.random() * 2,
          color: '#e9e2ff',
          life: 0.3 + Math.random() * 0.2,
        });
      }
    }
    this.thud(2.5 + force * 4);
    this.shake.add(Math.min(0.32, 0.12 + distance * 0.012));
  }

  /** `light` is the room's lamp colour: three rows stand up in it. */
  clear(rows: number[], contents: (Kind | null)[][], light = '#fff4e0'): void {
    const tier = Math.max(1, Math.min(4, rows.length));
    const power = THROW[tier - 1];
    const top = Math.min(...rows);
    if (tier === 2 || tier === 3) {
      this.rises.push({
        top,
        rows: tier === 2 ? 4 : 8,
        color: tier === 2 ? '#fff4e0' : light,
        age: 0,
        life: tier === 2 ? 0.34 : 0.46,
      });
    } else if (tier === 4) {
      this.prism = { from: top, age: 0, life: 0.62 };
    }
    rows.forEach((row, i) => {
      this.sweeps.push({ row, age: 0, life: SWEEP_TIME });
      contents[i].forEach((kind, col) => {
        if (!kind) return;
        for (let n = 0; n < SHARDS[tier - 1]; n++) {
          this.pool.spawn({
            kind: SHARD,
            x: cellX(col) + CELL * Math.random(),
            y: cellY(row) + CELL * Math.random(),
            vx: ((col - 4.5) * 26 + (Math.random() - 0.5) * 150) * power,
            vy: (-60 - Math.random() * 170) * power,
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

  /** `size` is the title's type size, or true for the loudest. */
  say(
    title: string,
    detail: string,
    color: string,
    size: number | boolean = false
  ): void {
    this.popup = {
      title,
      detail,
      color,
      age: 0,
      size: typeof size === 'number' ? size : size ? 40 : 28,
    };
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
    const { reducedMotion, flashes } = getPlayerSettings();
    if (reducedMotion) return;
    // Light standing up from the cleared band, behind the panes.
    for (const r of this.rises) {
      const fade = 1 - r.age / r.life;
      const y1 = cellY(r.top + 1);
      const y0 = Math.max(WELL.y, y1 - r.rows * CELL);
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, withAlpha(r.color, 0));
      g.addColorStop(1, withAlpha(r.color, flashAlpha(0.42 * fade)));
      ctx.fillStyle = g;
      ctx.fillRect(WELL.x, y0, WELL.w, y1 - y0);
    }
    if (this.prism) {
      // Four rows: the band splits into every pane's colour and runs up.
      const t = this.prism.age / this.prism.life;
      const fade = flashAlpha(0.6 * (1 - t) * (1 - t)) + 0.05 * (1 - t);
      const base = cellY(this.prism.from + 2);
      const reach = (base - WELL.y) * Math.min(1, t * 1.7);
      const band = Math.max(3, CELL * 0.8 * (1 - t));
      SPECTRUM.forEach((color, i) => {
        const y = base - reach * ((i + 1) / SPECTRUM.length);
        ctx.fillStyle = withAlpha(color, fade);
        ctx.fillRect(WELL.x, Math.max(WELL.y, y), WELL.w, band);
      });
    }
    if (this.wipe) {
      // The next room's light climbs the glass.
      const t = this.wipe.age / this.wipe.life;
      const y = this.wipeY;
      const y1 = Math.min(WELL.y + WELL.h, y + 5 * CELL);
      const y0 = Math.max(WELL.y, y);
      if (y1 > y0) {
        if (flashes) {
          const g = ctx.createLinearGradient(0, y, 0, y + 5 * CELL);
          g.addColorStop(0, withAlpha(this.wipe.color, 0.5 * (1 - t * 0.5)));
          g.addColorStop(1, withAlpha(this.wipe.color, 0));
          ctx.fillStyle = g;
          ctx.fillRect(WELL.x, y0, WELL.w, y1 - y0);
        }
        if (y > WELL.y) {
          ctx.fillStyle = withAlpha(this.wipe.color, 0.9);
          ctx.fillRect(WELL.x, y, WELL.w, 2);
        }
      }
    }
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
    // A bar of light spreads from under each column of a landed piece.
    for (const m of reducedMotion ? [] : this.impacts) {
      const t = m.age / m.life;
      const w = CELL * (1 + 0.55 * m.hard * t);
      const h = 2 + m.hard * 1.5 * (1 - t);
      ctx.fillStyle = `rgba(255, 246, 232, ${(0.75 * (1 - t)).toFixed(3)})`;
      ctx.fillRect(
        cellX(m.col) + (CELL - w) / 2,
        cellY(m.row) + CELL - h,
        w,
        h
      );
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
        // A turned triangle, worked out here: no save, turn and restore.
        const c = Math.cos(p.rotation) * p.size;
        const s = Math.sin(p.rotation) * p.size;
        ctx.beginPath();
        ctx.moveTo(p.x + s, p.y - c);
        ctx.lineTo(p.x + 0.8 * c - 0.5 * s, p.y + 0.8 * s + 0.5 * c);
        ctx.lineTo(p.x - 0.6 * c - 0.7 * s, p.y - 0.6 * s + 0.7 * c);
        ctx.fill();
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
    ctx.font = displayFont(p.size, 800);
    ctx.strokeText(p.title, 0, 0, WELL.w - 12);
    ctx.fillStyle = p.color;
    ctx.fillText(p.title, 0, 0, WELL.w - 12);
    if (p.detail) {
      const drop = Math.round(p.size * 0.5) + 14;
      ctx.font = displayFont(22, 700);
      ctx.strokeText(p.detail, 0, drop, WELL.w - 12);
      ctx.fillStyle = INK;
      ctx.fillText(p.detail, 0, drop, WELL.w - 12);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }
}

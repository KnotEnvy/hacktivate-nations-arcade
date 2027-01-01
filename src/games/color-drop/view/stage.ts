// The drops on screen. The rules settle a whole turn at once; this replays it
// wave by wave: melt, blast, fall, squash.

import { HitStop } from '@/games/shared/fx/juice';
import { mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Grid, Pos, Special } from '../logic/board';
import type { Effect, Wave } from '../logic/turn';
import { drawDrop } from '../render/art';
import { CELL, TRAY, centre } from '../render/layout';
import type { Fx } from './fx';

type Ctx = CanvasRenderingContext2D;

interface Sprite {
  id: number;
  color: number;
  special: Special;
  x: number;
  y: number;
  /** Resting place. */
  tx: number;
  ty: number;
  vy: number;
  falling: boolean;
  /** Time left squashed after landing. */
  squash: number;
  /** Seconds until it melts; negative when it is not going. */
  fuse: number;
  melt: number;
  /** Seconds since it appeared, for the pop of a new special. */
  age: number;
}

export type Cue =
  | { type: 'wave'; wave: Wave }
  | { type: 'effect'; effect: Effect }
  | { type: 'born' }
  | { type: 'crust'; pos: Pos; left: number }
  | { type: 'land' }
  | { type: 'primed' };

interface Beat {
  /** Returns true when finished. */
  step(dt: number): boolean;
}

const SWAP_TIME = 0.13;
const MELT_TIME = 0.17;
const PRIME_TIME = 0.34;
const GRAVITY = 3800;
const SQUASH = 0.18;

export class Stage {
  private readonly sprites = new Map<number, Sprite>();
  private readonly beats: Beat[] = [];
  private readonly stop = new HitStop();
  private cues: Cue[] = [];
  private landed = false;

  constructor(private readonly fx: Fx) {}

  get busy(): boolean {
    return this.beats.length > 0;
  }

  /** Put every sprite where the tray says it is. */
  load(grid: Grid, glide = false): void {
    const old = new Map(this.sprites);
    this.sprites.clear();
    this.beats.length = 0;
    grid.forEach((row, r) =>
      row.forEach((drop, c) => {
        if (!drop) return;
        const at = centre({ r, c });
        const sprite = this.make(drop.id, drop.color, drop.special, at.x, at.y);
        const before = old.get(drop.id);
        if (glide && before) {
          sprite.x = before.x;
          sprite.y = before.y;
        }
      })
    );
    if (glide) this.beats.push({ step: dt => this.glide(dt) });
  }

  /** Pour a tray in from above, column by column. */
  pour(grid: Grid): void {
    this.load(grid);
    for (const s of this.sprites.values()) {
      const column = Math.round((s.tx - TRAY.x) / CELL - 0.5);
      s.y = s.ty - TRAY.size - column * 26 - (TRAY.y + TRAY.size - s.ty) * 0.25;
      s.falling = true;
    }
    this.beats.push({
      step: () => ![...this.sprites.values()].some(s => s.falling),
    });
  }

  private glide(dt: number): boolean {
    let moving = false;
    const k = 1 - Math.exp(-14 * dt);
    for (const s of this.sprites.values()) {
      s.x += (s.tx - s.x) * k;
      s.y += (s.ty - s.y) * k;
      if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 1) moving = true;
      else {
        s.x = s.tx;
        s.y = s.ty;
      }
    }
    return !moving;
  }

  private make(
    id: number,
    color: number,
    special: Special,
    x: number,
    y: number
  ): Sprite {
    const sprite: Sprite = {
      id,
      color,
      special,
      x,
      y,
      tx: x,
      ty: y,
      vy: 0,
      falling: false,
      squash: 0,
      fuse: -1,
      melt: 0,
      age: 1,
    };
    this.sprites.set(id, sprite);
    return sprite;
  }

  private at(p: Pos): Sprite | undefined {
    const { x, y } = centre(p);
    for (const s of this.sprites.values()) {
      if (
        Math.abs(s.tx - x) < 1 &&
        Math.abs(s.ty - y) < 1 &&
        s.fuse < 0 &&
        s.melt === 0
      )
        return s;
    }
    return undefined;
  }

  /** The id of the drop resting in a cell, if one is. */
  idAt(p: Pos): number | null {
    const s = this.at(p);
    return s && !s.falling ? s.id : null;
  }

  /** Trade two drops' places; `back` sends them home again. */
  swap(a: Pos, b: Pos, back: boolean): void {
    const one = this.at(a);
    const two = this.at(b);
    if (!one || !two) return;
    const pa = centre(a);
    const pb = centre(b);
    const leg = (
      from: { x: number; y: number },
      to: { x: number; y: number }
    ) => {
      let t = 0;
      return {
        step: (dt: number) => {
          t = Math.min(1, t + dt / SWAP_TIME);
          const e = 1 - (1 - t) * (1 - t);
          one.x = one.tx = from.x + (to.x - from.x) * e;
          one.y = one.ty = from.y + (to.y - from.y) * e;
          two.x = two.tx = to.x + (from.x - to.x) * e;
          two.y = two.ty = to.y + (from.y - to.y) * e;
          return t >= 1;
        },
      };
    };
    this.beats.push(leg(pa, pb));
    if (back) this.beats.push(leg(pb, pa));
  }

  play(waves: Wave[]): void {
    for (const wave of waves) this.beats.push(this.waveBeat(wave));
  }

  private waveBeat(wave: Wave): Beat {
    const start = wave.primed.length ? PRIME_TIME : 0;
    let t = 0;
    let began = false;
    let lit = false;
    let born = false;
    let fell = false;
    const effects = [...wave.effects];
    const crust = [...wave.crust];
    const last = Math.max(0, ...wave.cleared.map(c => c.delay));
    const clearEnd = start + last + MELT_TIME * 0.75;

    return {
      step: dt => {
        t += dt;
        if (!began) {
          began = true;
          this.cues.push({ type: 'wave', wave });
          if (wave.primed.length) {
            this.cues.push({ type: 'primed' });
            for (const p of wave.primed) {
              const s = this.sprites.get(p.id);
              if (s) {
                s.special = p.special;
                s.age = 0;
              }
            }
          }
        }
        if (t < start) return false;
        if (!lit) {
          lit = true;
          for (const c of wave.cleared) {
            const s = this.sprites.get(c.drop.id);
            if (s) s.fuse = c.delay;
          }
        }
        for (let i = effects.length - 1; i >= 0; i--) {
          const effect = effects[i];
          if (t < start + effect.delay) continue;
          effects.splice(i, 1);
          this.fire(effect);
        }
        for (let i = crust.length - 1; i >= 0; i--) {
          const hit = crust[i];
          const cell = wave.cleared.find(
            c => c.pos.r === hit.pos.r && c.pos.c === hit.pos.c
          );
          if (t < start + (cell?.delay ?? 0) + 0.06) continue;
          crust.splice(i, 1);
          this.fx.crumbs(hit.pos);
          this.cues.push({ type: 'crust', pos: hit.pos, left: hit.left });
        }
        if (!born && t >= start + 0.11) {
          born = true;
          for (const b of wave.born) {
            const at = centre(b.pos);
            const s = this.make(
              b.drop.id,
              b.drop.color,
              b.drop.special,
              at.x,
              at.y
            );
            s.age = 0;
          }
          if (wave.born.length) this.cues.push({ type: 'born' });
        }
        if (t < clearEnd) return false;
        if (!fell) {
          fell = true;
          this.fall(wave);
        }
        return ![...this.sprites.values()].some(s => s.falling);
      },
    };
  }

  private fire(effect: Effect): void {
    if (effect.kind === 'row') this.fx.beam(effect.at, false, effect.color);
    else if (effect.kind === 'col') this.fx.beam(effect.at, true, effect.color);
    else if (effect.kind === 'prism')
      this.fx.prism(effect.at, effect.targets ?? [], effect.color);
    else this.fx.blast(effect.at, effect.color, effect.kind === 'big');
    if (effect.kind !== 'row' && effect.kind !== 'col') this.stop.trigger(0.07);
    this.cues.push({ type: 'effect', effect });
  }

  private fall(wave: Wave): void {
    for (const f of wave.falls) {
      const to = centre(f.to);
      let s = this.sprites.get(f.drop.id);
      if (!s) {
        const from = centre(f.from);
        s = this.make(f.drop.id, f.drop.color, f.drop.special, from.x, from.y);
      }
      s.tx = to.x;
      s.ty = to.y;
      s.vy = 60;
      s.falling = true;
    }
  }

  /** Advance the replay; returns what happened, for sound and score. */
  update(dt: number): Cue[] {
    const frozen = getPlayerSettings().reducedMotion
      ? dt
      : this.stop.filter(dt);
    for (const s of this.sprites.values()) {
      s.age += frozen;
      s.squash = Math.max(0, s.squash - frozen);
      if (s.fuse >= 0) {
        s.fuse -= frozen;
        if (s.fuse < 0) s.melt = 0.001;
      } else if (s.melt > 0) {
        const before = s.melt;
        s.melt += frozen;
        if (before < MELT_TIME * 0.3 && s.melt >= MELT_TIME * 0.3)
          this.fx.splat(s.x, s.y, s.color);
        if (s.melt >= MELT_TIME) this.sprites.delete(s.id);
      }
      if (s.falling) {
        s.vy += GRAVITY * frozen;
        s.y += s.vy * frozen;
        if (s.y >= s.ty) {
          s.y = s.ty;
          s.falling = false;
          s.squash = SQUASH;
          this.landed = true;
        }
      }
    }
    const beat = this.beats[0];
    if (beat && beat.step(frozen)) this.beats.shift();
    if (this.landed) {
      this.landed = false;
      this.cues.push({ type: 'land' });
    }
    const out = this.cues;
    this.cues = [];
    return out;
  }

  draw(
    ctx: Ctx,
    time: number,
    selected: Pos | null,
    hint: [Pos, Pos] | null
  ): void {
    const calm = getPlayerSettings().reducedMotion;
    const chosen = selected ? this.at(selected) : undefined;
    const nudge = new Map<number, { x: number; y: number }>();
    if (hint) {
      const one = this.at(hint[0]);
      const two = this.at(hint[1]);
      if (one && two) {
        const k = calm ? 0.1 : Math.max(0, Math.sin(time * 5)) * 0.2;
        nudge.set(one.id, { x: (two.x - one.x) * k, y: (two.y - one.y) * k });
        nudge.set(two.id, { x: (one.x - two.x) * k, y: (one.y - two.y) * k });
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(TRAY.x - 8, TRAY.y - 4, TRAY.size + 16, TRAY.size + 12);
    ctx.clip();
    for (const s of this.sprites.values()) {
      let sx = 1;
      let sy = 1;
      let { x, y } = s;
      if (s.falling && !calm) {
        const stretch = Math.min(0.16, s.vy / 6000);
        sx = 1 - stretch * 0.6;
        sy = 1 + stretch;
      } else if (s.squash > 0 && !calm) {
        const k = Math.sin((s.squash / SQUASH) * Math.PI) * 0.17;
        sx = 1 + k;
        sy = 1 - k;
        y += k * CELL * 0.3;
      }
      if (s.melt > 0) {
        const k = s.melt / MELT_TIME;
        // Reduce motion: the drop only shrinks away.
        const swell = k < 0.3 ? 1 + k * 0.9 : 1.27 * (1 - (k - 0.3) / 0.7);
        const size = calm ? 1 - k : swell;
        sx = size * (calm ? 1 : 1 + k * 0.25);
        sy = size * (calm ? 1 : 1 - k * 0.2);
      } else if (s.age < 0.3 && !calm) {
        const k = 1 + Math.sin((s.age / 0.3) * Math.PI) * 0.34;
        sx *= k;
        sy *= k;
      }
      if (s === chosen) {
        const w = calm ? 0 : Math.sin(time * 11) * 0.06;
        sx *= 1.12 + w;
        sy *= 1.12 - w;
      }
      const lean = nudge.get(s.id);
      if (lean) {
        x += lean.x;
        y += lean.y;
      }
      const spin = s.special === 'prism' && !calm ? time * 0.9 : 0;
      drawDrop(ctx, s.color, s.special, x, y, sx, sy, spin);
      if (s.special !== 'none') mark(ctx, 'pickup', x, y, CELL * 0.46);
    }
    // A glint wanders over the tray.
    if (!calm && getPlayerSettings().flashes) {
      const step = Math.floor(time / 0.7);
      const phase = (time % 0.7) / 0.7;
      const cell = {
        r: (step * 5) % 8,
        c: (step * 3 + Math.floor(step / 8)) % 8,
      };
      const s = this.at(cell);
      if (s && !s.falling) {
        const size = Math.sin(phase * Math.PI) * 9;
        const gx = s.x - CELL * 0.14;
        const gy = s.y - CELL * 0.16;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.moveTo(gx, gy - size);
        ctx.quadraticCurveTo(gx, gy, gx + size, gy);
        ctx.quadraticCurveTo(gx, gy, gx, gy + size);
        ctx.quadraticCurveTo(gx, gy, gx - size, gy);
        ctx.quadraticCurveTo(gx, gy, gx, gy - size);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

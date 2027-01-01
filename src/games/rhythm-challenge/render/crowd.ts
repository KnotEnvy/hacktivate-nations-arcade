/** The room: printed heads that fill in as the crowd warms up. */
import { createRng } from '@/games/shared/fx/juice';
import type { Palette } from '../content/types';
import { LayerCache } from './print';

const HEAD_W = 54;
const HEAD_H = 76;
const VARIANTS = 5;

interface Seat {
  x: number;
  y: number;
  variant: number;
  back: boolean;
  phase: number;
  /** Lower ranks arrive first. */
  rank: number;
}

export interface CrowdMood {
  /** 0..1: arms up after a run of hits or as a chorus comes in. */
  cheer: number;
  /** 0..1: how high the heads at `x` are jumping at a hit just made. */
  hop(x: number): number;
}

/** The upright page's room stands along its foot, drawn larger. */
export interface CrowdStage {
  floor: number;
  scale: number;
}

/** Which figure each one becomes with its arms up. */
const ARMS_UP = [1, 1, 3, 3, 1];

export class Crowd {
  private readonly cache = new LayerCache(64);
  private readonly seats = new Map<string, Seat[]>();

  private person(color: string, variant: number) {
    return this.cache.get(`p:${color}:${variant}`, HEAD_W, HEAD_H, ctx => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(27, 30, 12 + (variant % 2) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, 76);
      ctx.quadraticCurveTo(6, 44, 27, 44);
      ctx.quadraticCurveTo(48, 44, 50, 76);
      ctx.closePath();
      ctx.fill();
      if (variant === 1 || variant === 3) {
        const side = variant === 1 ? 1 : -1;
        ctx.strokeStyle = color;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(27 + side * 16, 56);
        ctx.lineTo(27 + side * 22, 16);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(27 + side * 22, 14, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (variant === 2) ctx.fillRect(15, 17, 24, 8);
      if (variant === 4) {
        ctx.beginPath();
        ctx.arc(27, 17, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  private layout(x: number, width: number, scale: number): Seat[] {
    const key = `${x}:${width}:${scale}`;
    let seats = this.seats.get(key);
    if (!seats) {
      const rng = createRng(x * 31 + width);
      seats = [];
      for (const back of [true, false]) {
        const step = 34 * scale;
        for (let at = -14; at < width - 20; at += step) {
          seats.push({
            x: x + at + (back ? 16 * scale : 0) + (rng() - 0.5) * 8,
            y: (back ? 516 : 548) + rng() * 10,
            variant: Math.floor(rng() * VARIANTS),
            back,
            phase: rng() * 0.25,
            rank: rng(),
          });
        }
      }
      this.seats.set(key, seats);
    }
    return seats;
  }

  /** `beat` is the position in beats; `level` the crowd meter, 0..100. */
  render(
    ctx: CanvasRenderingContext2D,
    x: number,
    width: number,
    palette: Palette,
    level: number,
    beat: number,
    still: boolean,
    mood: CrowdMood,
    stage?: CrowdStage
  ): void {
    const fill = 0.12 + (level / 100) * 0.88;
    const energy = still ? 0 : 2 + (level / 100) * 9;
    ctx.save();
    ctx.beginPath();
    if (stage) ctx.rect(x, stage.floor - 130, width, 130);
    else ctx.rect(x, 440, width, 160);
    ctx.clip();
    const scale = stage?.scale ?? 1;
    const w = HEAD_W * scale;
    const h = HEAD_H * scale;
    for (const seat of this.layout(x, width, scale)) {
      if (seat.rank > fill) continue;
      const bob = still
        ? 0
        : Math.abs(Math.sin((beat + seat.phase) * Math.PI)) *
            energy *
            (1 + mood.cheer) +
          mood.hop(seat.x + w / 2) * 13;
      const color = seat.back ? palette.inkB : palette.over;
      ctx.globalAlpha = seat.back ? 0.55 : 0.92;
      const person = this.person(
        color,
        mood.cheer > 0 ? ARMS_UP[seat.variant] : seat.variant
      );
      // On a stage the rows are measured up from its floor.
      const y = stage
        ? stage.floor -
          (seat.back ? 90 : 72) +
          (seat.y - (seat.back ? 516 : 548))
        : seat.y;
      if (person) ctx.drawImage(person.canvas, seat.x, y - bob, w, h);
    }
    ctx.restore();
  }
}

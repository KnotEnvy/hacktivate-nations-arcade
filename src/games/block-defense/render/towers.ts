// Six standing toys, each with its own outline against the sheet: a peg cannon
// on wheels, a mallet in a frame, a fat glue pot, a tall stick of chalk, a
// crossbow on three legs and a coil with a brass ball. Still parts are painted
// once; aiming heads and moving parts are drawn over them.

import type { Branch, Tower, TowerKind } from '../sim/types';
import { C, SpriteCache, box, disc, ring, stamp } from './kit';

type Ctx = CanvasRenderingContext2D;

/** Sprite side, and how far its centre sits above a tower's feet. */
const SIZE = 80;
const RISE = 18;

export const TOWER_COLOR: Record<TowerKind, string> = {
  pegger: '#e8d9b4',
  mallet: '#c2563f',
  glue: '#e6c14e',
  chalk: '#f3f1e6',
  longbow: '#8a5a34',
  dynamo: '#6fd0e0',
};

const INK = '#2a1b10';
/** Height of each head's pivot above the feet. */
const PIVOT: Record<TowerKind, number> = {
  pegger: 17,
  mallet: 29,
  glue: 14,
  chalk: 30,
  longbow: 19,
  dynamo: 30,
};

function ellipse(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  outline = false
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function plank(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 2
): void {
  box(ctx, x, y, w, h, r, fill);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,240,210,0.3)';
  ctx.fillRect(x + 1.5, y + 1.5, Math.max(1, w * 0.28), h - 3);
}

/** A turned wooden coin the toy stands on; its band tells the level. */
function plinth(ctx: Ctx, level: number, branch: Branch | null): void {
  ellipse(ctx, 3, 8, 17, 8, 'rgba(20,6,0,0.4)');
  ellipse(ctx, 0, 5, 16, 8, INK);
  ellipse(ctx, 0, 4, 15, 7, '#8a5a30');
  ellipse(ctx, 0, 1, 15, 7, '#e4bf88', true);
  if (level >= 2) {
    ctx.strokeStyle =
      level === 2 ? C.brass : branch === 'b' ? '#4db8ef' : C.bad;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 1, 12, 5.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (level === 3) {
    for (const x of [-9, 0, 9]) disc(ctx, x, x ? 5.2 : 7, 1.8, C.brass);
  }
}

/** The part of each toy that never moves. */
function body(
  ctx: Ctx,
  kind: TowerKind,
  level: number,
  branch: Branch | null
): void {
  const a = level === 3 && branch !== 'b';
  const b = level === 3 && branch === 'b';
  switch (kind) {
    case 'pegger': {
      for (const s of [-1, 1]) {
        disc(ctx, s * 12, -3, 7.5, INK);
        disc(ctx, s * 12, -3, 6, '#c99a62');
        ctx.strokeStyle = '#6b4320';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const an = (i * Math.PI) / 3 + 0.4;
          ctx.moveTo(s * 12 - Math.cos(an) * 6, -3 - Math.sin(an) * 6);
          ctx.lineTo(s * 12 + Math.cos(an) * 6, -3 + Math.sin(an) * 6);
        }
        ctx.stroke();
        disc(ctx, s * 12, -3, 2, C.brass);
      }
      plank(ctx, -9, -11, 18, 11, '#3f6fb0', 3);
      ellipse(ctx, 0, -12, 10, 8, '#4d80c4', true);
      ellipse(ctx, -3, -15, 3.5, 2.4, 'rgba(255,255,255,0.45)');
      break;
    }
    case 'mallet': {
      if (b) {
        // Marble Drop: a chute and funnel full of marbles.
        plank(ctx, -4, -26, 8, 26, '#a9743f');
        ctx.fillStyle = '#3f7f6d';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, -37);
        ctx.lineTo(14, -37);
        ctx.lineTo(5, -23);
        ctx.lineTo(-5, -23);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        for (const [x, y, col] of [
          [-8, -39, '#e5625a'],
          [0, -41, '#f0b429'],
          [8, -39, '#4d8fe0'],
          [-3, -37, '#e8e8e8'],
          [5, -36, '#8fd46a'],
        ] as const) {
          disc(ctx, x, y, 4, col);
          disc(ctx, x - 1.2, y - 1.4, 1.2, '#fff');
        }
        break;
      }
      for (const s of [-1, 1]) {
        plank(ctx, s * 11 - 3, -30, 6, 31, '#b07a44');
      }
      plank(ctx, -14, -5, 28, 7, '#8a5a30');
      plank(ctx, -13, -33, 26, 6, a ? '#5d6671' : '#c2563f');
      break;
    }
    case 'glue': {
      const goo = a ? '#2b2420' : b ? '#cfeefa' : '#f2d160';
      const pot = a ? '#6a5f55' : b ? '#5e93a8' : '#c08a28';
      ellipse(ctx, 0, -11, 15, 13, pot, true);
      ellipse(ctx, -7, -13, 3, 6, 'rgba(255,255,255,0.28)');
      ellipse(ctx, 0, -22, 11.5, 5, pot, true);
      ellipse(ctx, 0, -22, 8.5, 3.4, goo);
      // Drips over the lip.
      for (const [x, len] of [
        [-8, 8],
        [-2, 5],
        [7, 10],
      ]) {
        box(ctx, x - 2, -22, 4, len, 2, goo);
      }
      plank(ctx, -12, -9, 24, 6, '#e9dcc0', 1);
      ellipse(ctx, 0, -6, 2.6, 2.6, goo);
      break;
    }
    case 'chalk': {
      // The brass holder.
      plank(ctx, -10, -11, 20, 12, '#d29a30', 3);
      ctx.fillStyle = INK;
      for (const x of [-6, -1, 4]) ctx.fillRect(x, -9, 1.5, 8);
      plank(ctx, -7, -34, 14, 25, '#f7f5ec', 4);
      ctx.fillStyle = 'rgba(150,140,120,0.4)';
      ctx.fillRect(2, -32, 4, 22);
      box(ctx, -7.5, -22, 15, 8, 1, b ? '#e5625a' : a ? '#8fd46a' : '#6c86c4');
      // A worn, slanted tip.
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -33);
      ctx.lineTo(3, -41);
      ctx.lineTo(6, -33);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (a) {
        for (const x of [-13, 13]) plank(ctx, x - 3, -26, 6, 25, '#f7f5ec', 3);
      }
      if (b) {
        for (const r of [8, 5, 2]) {
          disc(ctx, 11, -28, r, r === 5 ? '#fff' : '#e5443a');
        }
        ring(ctx, 11, -28, 8, INK, 1.2);
      }
      break;
    }
    case 'longbow': {
      ctx.lineCap = 'round';
      for (const [x, y] of [
        [-14, 2],
        [14, 2],
        [3, 6],
      ]) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.strokeStyle = a ? '#7a4a26' : '#b07a44';
        ctx.lineWidth = 3.4;
        ctx.stroke();
      }
      disc(ctx, 0, -17, 5.5, INK);
      disc(ctx, 0, -17, 4, C.brass);
      break;
    }
    case 'dynamo': {
      plank(ctx, -11, -8, 22, 9, '#4a525c', 3);
      plank(ctx, -3, -27, 6, 20, '#9aa4ae', 1);
      for (let i = 0; i < 4; i++) {
        const y = -10 - i * 4.6;
        const rx = 11 - i * 1.4;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.ellipse(0, y, rx, 3.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = i % 2 ? '#e8944a' : '#c9743a';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      break;
    }
  }
}

/** The part that turns to the target, drawn facing right about its pivot. */
function head(
  ctx: Ctx,
  kind: TowerKind,
  level: number,
  branch: Branch | null
): void {
  const a = level === 3 && branch !== 'b';
  const b = level === 3 && branch === 'b';
  switch (kind) {
    case 'pegger': {
      const barrel = (y: number, len: number, w: number, fill: string) => {
        plank(ctx, 0, y - w / 2, len, w, fill, w / 3);
        plank(ctx, len - 4, y - w / 2 - 1, 5, w + 2, C.brass, 1.5);
      };
      if (a) {
        for (const y of [-7.5, -2.5, 2.5, 7.5]) barrel(y, 20, 4.6, '#d7a968');
      } else if (b) {
        barrel(0, 24, 9, '#8f9aa6');
        plank(ctx, 4, -10, 9, 5, C.iron);
      } else {
        barrel(-4.5, 20, 6, '#d7a968');
        barrel(4.5, 20, 6, '#d7a968');
      }
      disc(ctx, 0, 0, 7, INK);
      disc(ctx, 0, 0, 5.5, C.brass);
      disc(ctx, -1.5, -1.5, 2, '#fff1c4');
      break;
    }
    case 'glue': {
      plank(ctx, 10, -4, 12, 8, '#9aa4ae', 2);
      plank(ctx, 20, -5.5, 4, 11, '#c9d1d8', 1.5);
      disc(ctx, 26, 0, 3.2, a ? '#2b2420' : b ? '#cfeefa' : '#f2d160');
      break;
    }
    case 'longbow': {
      const span = a ? 22 : 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -span);
      ctx.quadraticCurveTo(20, 0, 4, span);
      ctx.strokeStyle = INK;
      ctx.lineWidth = a ? 8 : 7;
      ctx.stroke();
      ctx.strokeStyle = a ? '#c2563f' : '#b07a44';
      ctx.lineWidth = a ? 5 : 4;
      ctx.stroke();
      for (const s of [-1, 1]) disc(ctx, 4, s * span, 2.6, C.brass);
      plank(ctx, -13, -4, 30, 8, '#8a5a30', 2.5);
      if (b) {
        plank(ctx, -6, -10, 15, 6, '#2f3742', 3);
        disc(ctx, 9, -7, 2.6, '#8fd4ff');
      }
      break;
    }
    case 'mallet':
    case 'chalk':
    case 'dynamo':
      break;
  }
}

export class TowerArt {
  private readonly cache = new SpriteCache();

  reset(): void {
    this.cache.clear();
  }

  private sprite(
    key: string,
    paint: (ctx: Ctx) => void,
    rise = 0
  ): ReturnType<SpriteCache['get']> {
    return this.cache.get(key, SIZE, ctx => {
      ctx.translate(0, rise);
      paint(ctx);
    });
  }

  /** A tower at rest, for menus; (x, y) is the middle of the toy. */
  portrait(
    ctx: Ctx,
    kind: TowerKind,
    level: number,
    branch: Branch | null,
    x: number,
    y: number,
    scale = 1
  ): void {
    ctx.save();
    ctx.translate(x, y + 14 * scale);
    ctx.scale(scale, scale);
    this.figure(ctx, kind, level, branch, 0, 0, -0.35, 0, 0);
    ctx.restore();
  }

  /** (x, y) is the centre of the block face the tower stands on. */
  draw(
    ctx: Ctx,
    tower: Tower,
    x: number,
    y: number,
    time: number,
    /** A turned sheet turns every aim with it. */
    turn = 0
  ): void {
    this.figure(
      ctx,
      tower.kind,
      tower.level,
      tower.branch,
      x,
      y + 3,
      tower.angle + turn,
      tower.recoil,
      // Each toy idles out of step with its neighbours.
      time + tower.cell * 0.37
    );
    if (tower.stun > 0) {
      // Hushed: a grey veil and a turning ring, not colour alone.
      ellipse(ctx, x, y - 13, 17, 22, 'rgba(60,66,90,0.55)');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y - 30, 8, time * 6, time * 6 + 4.2);
      ctx.stroke();
    }
  }

  private figure(
    ctx: Ctx,
    kind: TowerKind,
    level: number,
    branch: Branch | null,
    x: number,
    y: number,
    angle: number,
    recoil: number,
    time: number
  ): void {
    const tag = `${kind}:${level}${branch ?? ''}`;
    const kick = recoil * recoil;
    const left = Math.cos(angle) < 0;
    stamp(
      ctx,
      this.sprite(`plinth:${level}${branch ?? ''}`, c =>
        plinth(c, level, branch)
      ),
      x,
      y
    );

    ctx.save();
    ctx.translate(x, y);
    if (kind === 'glue') ctx.scale(1 + kick * 0.12, 1 - kick * 0.14);
    if (kind === 'chalk') ctx.rotate((left ? -1 : 1) * (0.05 + kick * 0.2));
    stamp(
      ctx,
      this.sprite(`body:${tag}`, c => body(c, kind, level, branch), RISE),
      0,
      -RISE
    );
    this.moving(ctx, kind, level, branch, angle, kick, time);

    const pivot = PIVOT[kind];
    if (kind === 'pegger' || kind === 'glue' || kind === 'longbow') {
      ctx.translate(0, -pivot);
      // Squashed after turning, so it swings round like something solid.
      ctx.scale(1, 0.74);
      ctx.rotate(angle);
      ctx.translate(-kick * 6, 0);
      stamp(
        ctx,
        this.sprite(`head:${tag}`, c => head(c, kind, level, branch)),
        0,
        0
      );
      if (kind === 'longbow') this.string(ctx, level, branch, recoil);
    }
    ctx.restore();
  }

  /** The bowstring is loosed by a shot and drawn back again. */
  private string(
    ctx: Ctx,
    level: number,
    branch: Branch | null,
    recoil: number
  ): void {
    const span = level === 3 && branch !== 'b' ? 22 : 18;
    const pull = 4 - (1 - recoil) * 16;
    ctx.strokeStyle = '#f8f1dd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, -span);
    ctx.lineTo(pull, 0);
    ctx.lineTo(4, span);
    ctx.stroke();
    if (recoil < 0.5) {
      ctx.fillStyle = '#d9dee3';
      ctx.fillRect(pull, -1.6, 24, 3.2);
      ctx.beginPath();
      ctx.moveTo(pull + 24, -4);
      ctx.lineTo(pull + 31, 0);
      ctx.lineTo(pull + 24, 4);
      ctx.fill();
    }
  }

  private moving(
    ctx: Ctx,
    kind: TowerKind,
    level: number,
    branch: Branch | null,
    angle: number,
    kick: number,
    time: number
  ): void {
    const a = level === 3 && branch !== 'b';
    const b = level === 3 && branch === 'b';
    if (kind === 'mallet') {
      if (b) {
        // One marble rolls down the chute, faster as it drops.
        const k = (time * 0.9) % 1;
        disc(ctx, Math.sin(k * 14) * 5, -26 + k * k * 24, 3.4, '#f0b429');
        return;
      }
      // Cocked back and waiting; a shot swings it down toward the target.
      const side = Math.cos(angle) < 0 ? -1 : 1;
      const swing = -0.8 + kick * 2.6 + Math.sin(time * 2) * 0.05;
      ctx.save();
      ctx.translate(0, -29);
      ctx.scale(side, 1);
      ctx.rotate(swing);
      plank(ctx, -2.5, -17, 5, 19, '#e0b274');
      const w = a ? 24 : 19;
      plank(ctx, -w / 2, -27, w, a ? 14 : 12, a ? '#6b7480' : '#d8604a', 3);
      plank(ctx, w / 2 - 4, -28, 5, a ? 16 : 14, C.brass, 1.5);
      ctx.restore();
      disc(ctx, 0, -29, 3.4, INK);
      disc(ctx, 0, -29, 2, C.brass);
    } else if (kind === 'glue') {
      // The brush stirs, and a bubble swells and pops.
      ctx.save();
      ctx.translate(-2, -22);
      ctx.rotate(-0.5 + Math.sin(time * 2.4) * 0.3);
      plank(ctx, -2, -17, 4, 18, '#c99a62', 1.5);
      plank(ctx, -3, -20, 6, 5, '#5a3b20', 1.5);
      ctx.restore();
      const k = (time * 0.8) % 1;
      ring(ctx, 4, -23 - k * 7, 1 + k * 3, a ? '#8a7d70' : '#fff3b0', 1.4);
    } else if (kind === 'chalk') {
      // Dust falls from the tip, and bursts when it throws.
      const k = (time * 0.7) % 1;
      disc(ctx, -4 + k * 3, -30 + k * 24, 1.6, `rgba(255,255,255,${1 - k})`);
      if (kick > 0.05) {
        const spread = (1 - kick) * 16;
        const side = Math.cos(angle) < 0 ? -1 : 1;
        for (let i = 0; i < 4; i++) {
          disc(
            ctx,
            side * (6 + spread * (0.6 + i * 0.25)),
            -38 + (i - 1.5) * spread * 0.45,
            2.6 * kick + 0.8,
            '#ffffff'
          );
        }
      }
    } else if (kind === 'dynamo') {
      // The crank turns and the ball hums.
      ctx.save();
      ctx.translate(13, -5);
      ring(ctx, 0, 0, 5.5, INK, 3.4);
      ring(ctx, 0, 0, 5.5, C.brass, 1.8);
      const t = time * 5;
      ctx.strokeStyle = C.brass;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(t) * 5, -Math.sin(t) * 5);
      ctx.lineTo(Math.cos(t) * 5, Math.sin(t) * 5);
      ctx.stroke();
      ctx.restore();
      const balls = a
        ? [
            [-10, -29, 5],
            [10, -29, 5],
            [0, -36, 6],
          ]
        : [[0, -33, b ? 10 : 7.5]];
      for (const [bx, by, r] of balls) {
        disc(ctx, bx, by, r + 1.4, INK);
        disc(ctx, bx, by, r, kick > 0.3 ? '#e8fdff' : '#e8b23c');
        disc(ctx, bx - r * 0.3, by - r * 0.35, r * 0.3, '#fff8de');
      }
      if (b) {
        ctx.fillStyle = '#c99a2e';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 9, -33);
          ctx.lineTo(s * 18, -42);
          ctx.lineTo(s * 15, -30);
          ctx.fill();
        }
      }
      if (kick > 0.1 || Math.sin(time * 7) > 0.94) {
        ctx.strokeStyle = '#d8faff';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const an = time * 31 + i * 2.1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(an) * 8, -33 + Math.sin(an) * 8);
          ctx.lineTo(Math.cos(an + 0.5) * 13, -33 + Math.sin(an + 0.5) * 13);
          ctx.lineTo(Math.cos(an + 0.1) * 18, -33 + Math.sin(an + 0.1) * 18);
          ctx.stroke();
        }
      }
    }
  }
}

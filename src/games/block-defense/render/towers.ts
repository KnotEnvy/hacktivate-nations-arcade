// Six toy turrets, each a different silhouette: twin pegs, a swinging mallet,
// a glue pot, a chalk stick, a bow and a spring coil. Heads are painted once
// facing right and turned to aim.

import type { Branch, Tower, TowerKind } from '../sim/types';
import { C, SpriteCache, box, disc, ring, round, stamp } from './kit';

type Ctx = CanvasRenderingContext2D;

const SIZE = 56;

export const TOWER_COLOR: Record<TowerKind, string> = {
  pegger: '#e8d9b4',
  mallet: '#c2563f',
  glue: '#e6c14e',
  chalk: '#f3f1e6',
  longbow: '#8a5a34',
  dynamo: '#6fd0e0',
};

function base(ctx: Ctx, level: number, branch: Branch | null): void {
  disc(ctx, 2, 4, 18, 'rgba(30,12,2,0.45)');
  disc(ctx, 0, -1, 17.5, '#2a1b10');
  disc(ctx, 0, 0, 15.5, '#8a5a30');
  disc(ctx, 0, -1.5, 15, '#e4bf88');
  ring(ctx, 0, -1.5, 11.5, 'rgba(120,70,30,0.45)', 1.2);
  if (level >= 2) ring(ctx, 0, -1.5, 14, C.brass, 2.6);
  if (level === 3) {
    ring(ctx, 0, -1.5, 14, branch === 'b' ? '#8fd4ff' : '#ff8a70', 2.6);
    ring(ctx, 0, -1.5, 16, C.brass, 1.4);
  }
}

function barrel(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  w: number,
  fill: string,
  cap: string
): void {
  box(ctx, x, y - w / 2, len, w, w / 3, fill);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x + 1, y - w / 2 + 1, len - 2, w * 0.22);
  box(ctx, x + len - 3, y - w / 2 - 1, 4, w + 2, 2, cap);
}

function head(
  ctx: Ctx,
  kind: TowerKind,
  level: number,
  branch: Branch | null
): void {
  const third = level === 3;
  const b = third && branch === 'b';
  const a = third && !b;
  switch (kind) {
    case 'pegger': {
      if (a) {
        for (const y of [-7.5, -2.5, 2.5, 7.5]) {
          barrel(ctx, 0, y, 19, 4.4, '#d7a968', '#5a3b20');
        }
      } else if (b) {
        barrel(ctx, 0, 0, 22, 9, C.brass, '#6a4a10');
        box(ctx, 3, -9, 8, 4, 1, C.iron);
      } else {
        barrel(ctx, 0, -4.5, 19, 6, '#d7a968', '#5a3b20');
        barrel(ctx, 0, 4.5, 19, 6, '#d7a968', '#5a3b20');
      }
      disc(ctx, 0, 0, 9.5, '#3f6fb0');
      disc(ctx, -1, -1, 6.5, '#5b8fd2');
      disc(ctx, -2, -2, 2.4, '#d7e8ff');
      break;
    }
    case 'mallet': {
      const big = a ? 1.3 : 1;
      box(ctx, -4, -2.6, 21, 5.2, 2.5, '#a9743f');
      if (b) {
        disc(ctx, 3, 0, 11, '#3f7f6d');
        for (const [x, y, col] of [
          [0, -4, '#e5625a'],
          [6, -1, '#4d8fe0'],
          [1, 4, '#f0b429'],
          [-4, 0, '#e8e8e8'],
        ] as const) {
          disc(ctx, x + 2, y, 3.6, col);
          disc(ctx, x + 1, y - 1, 1.1, 'rgba(255,255,255,0.8)');
        }
        break;
      }
      box(
        ctx,
        11,
        -10 * big,
        11 * big,
        20 * big,
        3,
        a ? '#5d6671' : '#c2563f'
      );
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(12, -10 * big + 1.5, 11 * big - 3, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(11 + 4 * big, -10 * big, 2, 20 * big);
      disc(ctx, -2, 0, 6.5, '#d8b17a');
      ring(ctx, -2, 0, 6.5, '#6b4320', 1.5);
      break;
    }
    case 'glue': {
      const goo = a ? '#2b2420' : b ? '#cfeefa' : '#f2d160';
      box(ctx, 7, -3.5, 13, 7, 3, '#8a949c');
      disc(ctx, 19, 0, 3.6, goo);
      disc(ctx, 0, 0, 12, a ? '#5a5048' : b ? '#5e93a8' : '#b98422');
      disc(ctx, 0, 0, 9, goo);
      disc(ctx, -3, -3, 2.6, 'rgba(255,255,255,0.55)');
      disc(ctx, 3, 3, 1.6, 'rgba(255,255,255,0.35)');
      // Brush resting across the rim.
      ctx.save();
      ctx.rotate(2.3);
      box(ctx, -2, -2, 17, 3.6, 1.6, '#c99a62');
      box(ctx, 13, -3, 5, 5.6, 1, '#5a3b20');
      ctx.restore();
      break;
    }
    case 'chalk': {
      if (b) {
        ring(ctx, 13, 0, 8, '#e5625a', 2.5);
        disc(ctx, 13, 0, 2.5, '#e5625a');
      }
      box(ctx, -5, -4.5, a ? 22 : 24, 9, 4, '#f6f4ea');
      ctx.fillStyle = 'rgba(160,150,130,0.45)';
      ctx.fillRect(-4, 1.5, a ? 20 : 22, 2.5);
      if (a) {
        ring(ctx, 17, 0, 6, '#f6f4ea', 2);
        for (const y of [-9, 9]) disc(ctx, 14, y, 2, '#f6f4ea');
      }
      disc(ctx, -2, 0, 9, '#b9862a');
      disc(ctx, -2.5, -0.5, 6, '#e0ac42');
      box(ctx, -5, -2, 6, 4, 1, '#6c4a10');
      break;
    }
    case 'longbow': {
      const span = a ? 17 : 14;
      const reach = b ? 25 : 19;
      ctx.lineCap = 'round';
      ctx.strokeStyle = a ? '#5a3418' : '#7a4a26';
      ctx.lineWidth = a ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(1, -span);
      ctx.quadraticCurveTo(16, 0, 1, span);
      ctx.stroke();
      ctx.strokeStyle = '#f2ead8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1, -span);
      ctx.lineTo(-7, 0);
      ctx.lineTo(1, span);
      ctx.stroke();
      box(ctx, -10, -3.4, 24, 6.8, 2, '#a9743f');
      barrel(ctx, -4, 0, reach, 3, '#d9dee3', '#57606a');
      if (b) {
        box(ctx, -3, -8, 13, 5, 2.4, '#2f3742');
        disc(ctx, 9, -5.5, 2.2, '#8fd4ff');
      }
      disc(ctx, -5, 0, 4.5, '#4a2f1a');
      break;
    }
    case 'dynamo': {
      const tip = b ? 8.5 : 6.5;
      disc(ctx, 0, 0, 11.5, '#8a949e');
      for (let r = 10; r > 3; r -= 2.6) ring(ctx, 0, 0, r, '#c9743a', 1.7);
      box(ctx, 0, -2.5, 15, 5, 2, '#9aa4ae');
      if (a) {
        for (const y of [-7, 7]) {
          box(ctx, 2, y - 1.5, 12, 3, 1.5, '#9aa4ae');
          disc(ctx, 15, y, 4.4, C.brass);
          disc(ctx, 14, y - 1, 1.3, '#fff5d0');
        }
      }
      disc(ctx, 16, 0, tip, C.brass);
      disc(ctx, 14, -2, tip * 0.35, '#fff5d0');
      if (b) {
        ctx.fillStyle = '#c99a2e';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(9, s * 4);
          ctx.lineTo(18, s * 13);
          ctx.lineTo(19, s * 6);
          ctx.fill();
        }
      }
      disc(ctx, 0, 0, 4, '#4a525c');
      break;
    }
  }
}

export class TowerArt {
  private readonly cache = new SpriteCache();

  reset(): void {
    this.cache.clear();
  }

  private parts(kind: TowerKind, level: number, branch: Branch | null) {
    const tag = `${level}${branch ?? ''}`;
    return {
      base: this.cache.get(`base:${tag}`, SIZE, ctx =>
        base(ctx, level, branch)
      ),
      head: this.cache.get(`head:${kind}:${tag}`, SIZE, ctx =>
        head(ctx, kind, level, branch)
      ),
    };
  }

  /** A tower at rest, for menus. */
  portrait(
    ctx: Ctx,
    kind: TowerKind,
    level: number,
    branch: Branch | null,
    x: number,
    y: number,
    scale = 1
  ): void {
    const parts = this.parts(kind, level, branch);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    stamp(ctx, parts.base, 0, 0);
    ctx.translate(-2, -2);
    ctx.rotate(-Math.PI / 5);
    stamp(ctx, parts.head, 0, 0);
    ctx.restore();
  }

  /** (x, y) is the centre of the block face the tower stands on. */
  draw(ctx: Ctx, tower: Tower, x: number, y: number, time: number): void {
    const parts = this.parts(tower.kind, tower.level, tower.branch);
    stamp(ctx, parts.base, x, y);
    ctx.save();
    ctx.translate(x, y - 3);
    ctx.rotate(tower.angle);
    const kick = tower.recoil * tower.recoil;
    if (tower.kind === 'mallet') {
      // The hammer lifts, then drops.
      ctx.scale(1 + kick * 0.28, 1 + kick * 0.28);
    } else if (tower.kind === 'glue') {
      ctx.scale(1 + kick * 0.18, 1 - kick * 0.12);
    } else {
      ctx.translate(-kick * 5, 0);
    }
    stamp(ctx, parts.head, 0, 0);
    ctx.restore();
    if (tower.kind === 'dynamo' && tower.recoil > 0.3) {
      ctx.strokeStyle = '#d8faff';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = time * 40 + i * 1.7;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 8, y - 3 + Math.sin(a) * 8);
        ctx.lineTo(x + Math.cos(a + 0.4) * 17, y - 3 + Math.sin(a + 0.4) * 17);
        ctx.stroke();
      }
    }
    if (tower.stun > 0) {
      // Hushed: a grey veil and a turning ring, not colour alone.
      disc(ctx, x, y - 2, 16, 'rgba(60,66,90,0.55)');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 2, 13, time * 6, time * 6 + 4.2);
      ctx.stroke();
      round(ctx, x - 6, y - 6, 12, 8, 2);
      ctx.strokeStyle = '#ffd27a';
      ctx.stroke();
    }
  }
}

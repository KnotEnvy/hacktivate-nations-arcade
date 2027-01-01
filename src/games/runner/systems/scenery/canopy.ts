// Stage 5, Deep Canopy: under trees too big to see the top of. Trunks run
// up out of the picture, a rope bridge and lanterns hang between them, and
// the only light low down comes from the fungus.

import {
  alpha,
  Ctx,
  disc,
  fillRidge,
  glow,
  Harmonics,
  hash,
  mist,
  oval,
  placed,
  ridge,
  Scenery,
} from './kit';
import { canopyAir } from './air';
import { soil, turf } from './ground';

const WALL_FAR: Harmonics = [[2, 26, 0.3], [5, 12, 1.4]];
const WALL_NEAR: Harmonics = [[3, 22, 2.2], [7, 9, 0.6]];
const FLOOR: Harmonics = [[2, 12, 1.3], [5, 6, 3.8]];
const SPORE = '#7CFFD0';

/** A wall of treetops: a soft line with crowns riding it. */
function treeline(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  color: string,
  lump: number,
  seed: number
): void {
  fillRidge(ctx, w, h, base, harmonics, color, 6);
  ctx.fillStyle = color;
  const count = Math.round(w / lump);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const r = lump * (0.55 + hash(i + seed) * 0.5);
    placed(ctx, w, t * w, r, x => disc(ctx, x, h - base - ridge(t, harmonics) + r * 0.2, r));
  }
}

/** A trunk from the floor to the top of the strip, flared at the root. */
function trunk(
  ctx: Ctx,
  x: number,
  h: number,
  wide: number,
  body: string,
  lit: string,
  dark: string,
  seed: number
): void {
  const lean = (hash(seed) - 0.5) * wide * 0.5;
  const flare = wide * 0.75;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - wide / 2 - flare, h);
  ctx.quadraticCurveTo(x - wide / 2, h - 12, x - wide / 2, h - 70);
  ctx.lineTo(x - wide * 0.42 + lean, 0);
  ctx.lineTo(x + wide * 0.42 + lean, 0);
  ctx.lineTo(x + wide / 2, h - 70);
  ctx.quadraticCurveTo(x + wide / 2, h - 12, x + wide / 2 + flare, h);
  ctx.closePath();
  ctx.fill();

  // The side away from the light, and the side toward it.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(x + wide * 0.12, h);
  ctx.lineTo(x + wide * 0.16 + lean, 0);
  ctx.lineTo(x + wide * 0.42 + lean, 0);
  ctx.lineTo(x + wide / 2, h - 70);
  ctx.quadraticCurveTo(x + wide / 2, h - 12, x + wide / 2 + flare, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.moveTo(x - wide / 2 + 1, h - 70);
  ctx.lineTo(x - wide * 0.42 + lean + 1, 0);
  ctx.lineTo(x - wide * 0.3 + lean, 0);
  ctx.lineTo(x - wide * 0.36, h - 70);
  ctx.closePath();
  ctx.fill();

  // Bark: long broken furrows.
  ctx.strokeStyle = alpha(dark, 0.8);
  ctx.lineWidth = Math.max(1, wide * 0.035);
  ctx.lineCap = 'round';
  const furrows = Math.max(2, Math.round(wide / 12));
  for (let i = 0; i < furrows; i++) {
    const fx = x - wide * 0.32 + (i / furrows) * wide * 0.5;
    for (let y = 20 + hash(seed + i) * 60; y < h - 40; y += 90 + hash(seed + i * 3) * 50) {
      ctx.beginPath();
      ctx.moveTo(fx + lean * (1 - y / h), y);
      ctx.lineTo(fx + lean * (1 - (y + 50) / h) + 2, y + 50);
      ctx.stroke();
    }
  }
}

/** A liana hung between two points. */
function vine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, sag: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
  ctx.stroke();
  ctx.fillStyle = color;
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + sag) + t * t * y2;
    oval(ctx, x, y + 6, 3, 6.5, (i % 2) - 0.5);
  }
}

function lantern(ctx: Ctx, x: number, y: number, s: number): void {
  glow(ctx, x, y + 6 * s, 40 * s, '#FFD27A', 0.55);
  ctx.strokeStyle = '#1A120B';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - 8 * s);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = '#1A120B';
  ctx.fillRect(x - 4 * s, y, 8 * s, 2 * s);
  ctx.fillRect(x - 4 * s, y + 11 * s, 8 * s, 2 * s);
  ctx.fillStyle = '#FFE9A8';
  ctx.fillRect(x - 3 * s, y + 2 * s, 6 * s, 9 * s);
}

/** A bridge of rope and slats, slung low between two trunks. */
function bridge(ctx: Ctx, x1: number, x2: number, y: number): void {
  const sag = 34;
  const at = (t: number, lift: number): [number, number] => [
    x1 + (x2 - x1) * t,
    y + Math.sin(t * Math.PI) * sag - lift,
  ];
  ctx.strokeStyle = '#2A1C10';
  ctx.lineCap = 'round';
  for (const lift of [0, 22]) {
    ctx.lineWidth = lift ? 2 : 4;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const [px, py] = at(i / 20, lift);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 20; i++) {
    const [px, py] = at(i / 20, 0);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - 22);
    ctx.stroke();
  }
  for (const t of [0.25, 0.5, 0.75]) {
    const [px, py] = at(t, 0);
    lantern(ctx, px, py + 8, 1);
  }
}

/** A fern: fronds arching out of one root. */
function fern(ctx: Ctx, x: number, foot: number, size: number, color: string, seed: number): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  const fronds = 6;
  for (let i = 0; i < fronds; i++) {
    const spread = -1 + (i / (fronds - 1)) * 2;
    const tipX = x + spread * size * (0.9 + hash(seed + i) * 0.3);
    const tipY = foot - size * (0.95 - Math.abs(spread) * 0.55);
    const bendX = x + spread * size * 0.35;
    const bendY = foot - size * 1.05;
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, foot);
    ctx.quadraticCurveTo(bendX, bendY, tipX, tipY);
    ctx.stroke();
    for (let leaf = 1; leaf < 7; leaf++) {
      const t = leaf / 7;
      const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * bendX + t * t * tipX;
      const py = (1 - t) * (1 - t) * foot + 2 * (1 - t) * t * bendY + t * t * tipY;
      const r = size * 0.16 * (1 - t * 0.6);
      oval(ctx, px, py + r * 0.6, r * 0.5, r, spread * 0.6);
    }
  }
}

function mushroom(ctx: Ctx, x: number, foot: number, s: number, color: string): void {
  glow(ctx, x, foot - 12 * s, 30 * s, color, 0.5);
  ctx.fillStyle = '#D9F7E8';
  ctx.fillRect(x - 2 * s, foot - 12 * s, 4 * s, 12 * s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, foot - 11 * s, 10 * s, 8 * s, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = alpha('#FFFFFF', 0.8);
  disc(ctx, x - 4 * s, foot - 15 * s, 1.5 * s);
  disc(ctx, x + 3 * s, foot - 14 * s, 1.1 * s);
}

/** Leaves massed across the top of a strip, so no trunk is seen to end. */
function ceiling(ctx: Ctx, w: number, deep: number, color: string, seed: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, deep * 0.55);
  const count = Math.round(w / 46);
  for (let i = 0; i < count; i++) {
    const x = (i / count) * w;
    const r = 30 + hash(i + seed) * 34;
    placed(ctx, w, x, r, px => disc(ctx, px, deep * 0.45 + hash(i + seed + 9) * deep * 0.4, r));
  }
}

export const canopy: Scenery = {
  air: canopyAir,

  horizon(ctx, p, w, ground) {
    // Above the strips there is only the underside of the leaves: the colour
    // the strips' ceiling starts with, darker the higher it goes.
    ctx.fillStyle = '#0A1A11';
    ctx.fillRect(-140, ground - 2400, w + 280, 2400 - 410);
    const roof = ctx.createLinearGradient(0, ground - 900, 0, ground - 430);
    roof.addColorStop(0, '#06110B');
    roof.addColorStop(1, 'rgba(6, 17, 11, 0)');
    ctx.fillStyle = roof;
    ctx.fillRect(-140, ground - 2400, w + 280, 2400 - 430);
    void p;
  },

  far(ctx, p, w, h) {
    treeline(ctx, w, h, 250, WALL_FAR, p.ridgeFar, 34, 3);
    // Great trunks, pale with distance.
    const far = Math.round(w / 170);
    for (let i = 0; i < far; i++) {
      const x = ((i + 0.3 + hash(i + 11) * 0.4) / far) * w;
      const wide = 26 + hash(i + 17) * 22;
      placed(ctx, w, x, wide * 1.4, px => trunk(ctx, px, h, wide, '#5E8A58', '#7FAA6C', '#4A744A', i + 20));
    }
    treeline(ctx, w, h, 150, WALL_NEAR, p.ridgeMid, 40, 511);
    const nearer = Math.round(w / 260);
    for (let i = 0; i < nearer; i++) {
      const x = ((i + 0.6 + hash(i + 31) * 0.3) / nearer) * w;
      const wide = 44 + hash(i + 37) * 24;
      placed(ctx, w, x, wide * 1.4, px => trunk(ctx, px, h, wide, '#2F5636', '#477A47', '#22402A', i + 50));
    }
    ceiling(ctx, w, 120, '#0E2116', 70);
    mist(ctx, w, h, 200, p.haze, 0.42);
  },

  mid(ctx, p, w, h) {
    fillRidge(ctx, w, h, 34, FLOOR, '#1B3A23', 6);
    const floor = (x: number) => h - 30 - ridge(x / w, FLOOR);
    const count = Math.max(2, Math.round(w / 300));
    const posts: number[] = [];
    for (let i = 0; i < count; i++) posts.push(((i + 0.25 + hash(i + 41) * 0.35) / count) * w);

    // Lianas and the bridge hang behind the trunks they are tied to.
    posts.forEach((x, i) => {
      const next = i + 1 < posts.length ? posts[i + 1] : posts[0] + w;
      if (i === 0) {
        placed(ctx, w, x, next - x + 80, px => bridge(ctx, px, px + (next - x), h - 236));
      } else {
        placed(ctx, w, x, next - x + 80, px => {
          vine(ctx, px, 60, px + (next - x), 110, 90, '#1F4A2A');
          vine(ctx, px + 20, 150, px + (next - x) * 0.6, 40, 60, '#2F6A38');
        });
      }
    });

    posts.forEach((x, i) => {
      const wide = 70 + hash(i + 301) * 40;
      placed(ctx, w, x, wide * 1.6, px => {
        trunk(ctx, px, h, wide, '#3A2A1C', '#5A4128', '#24190F', i + 90);
        // Moss up the root, brackets up the side, a lantern on a peg.
        ctx.fillStyle = '#3E7A3F';
        oval(ctx, px - wide * 0.5, h - 18, wide * 0.5, 12);
        ctx.fillStyle = '#58A24C';
        oval(ctx, px - wide * 0.6, h - 22, wide * 0.28, 6);
        for (let step = 0; step < 3; step++) {
          ctx.fillStyle = step % 2 ? '#E0A04A' : '#C97A2E';
          ctx.beginPath();
          ctx.ellipse(px + wide * 0.47, h - 120 - step * 34, 16 - step * 2, 6, 0, Math.PI, Math.PI * 2);
          ctx.fill();
        }
        lantern(ctx, px - wide * 0.46 - 8, h - 190, 1.2);
      });
      const fx = x + 120;
      placed(ctx, w, fx, 90, px => {
        fern(ctx, px, floor(fx) + 8, 42 + hash(i + 7) * 20, '#2F6A38', i * 13);
        fern(ctx, px + 60, floor(fx) + 10, 30 + hash(i + 8) * 16, '#3E7A3F', i * 17);
        mushroom(ctx, px - 40, floor(fx) + 8, 1.5, SPORE);
      });
    });
    ceiling(ctx, w, 150, '#0A1A11', 170);
    mist(ctx, w, h, 90, '#437A48', 0.22);
    void p;
  },

  near(ctx, p, w, h) {
    const slot = 80;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 7) * 0.5) / count) * w;
      const kind = hash(i + 211);
      if (kind < 0.45) {
        placed(ctx, w, x, 70, px => fern(ctx, px, h + 4, 30 + hash(i + 331) * 24, '#14301C', i * 19));
      } else if (kind < 0.7) {
        placed(ctx, w, x, 50, px => {
          mushroom(ctx, px, h, 1.1 + hash(i + 3) * 0.7, i % 2 ? SPORE : '#C8FF7A');
          mushroom(ctx, px + 20, h, 0.8, i % 2 ? SPORE : '#C8FF7A');
        });
      } else if (kind < 0.88) {
        // A root, arching out of the ground and back.
        placed(ctx, w, x, 70, px => {
          ctx.strokeStyle = '#1A120B';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px - 10, h + 4);
          ctx.quadraticCurveTo(px + 26, h - 50, px + 62, h + 4);
          ctx.stroke();
          ctx.strokeStyle = '#3E7A3F';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px + 6, h - 20);
          ctx.quadraticCurveTo(px + 26, h - 40, px + 46, h - 20);
          ctx.stroke();
        });
      }
    }
    void p;
  },

  front(ctx, p, w, h) {
    const ink = '#07120B';
    const slot = 190;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      if (hash(i + 601) > 0.64) continue;
      const x = ((i + hash(i + 17) * 0.6) / count) * w;
      placed(ctx, w, x, 80, px => fern(ctx, px, h + 6, 32 + hash(i + 71) * 14, ink, i * 29));
    }
    void p;
  },

  bedrock: () => '#0B0805',

  earth(ctx, p, w, h) {
    soil(ctx, w, h, p.groundBody, p.groundDeep);
    // Roots through the cut, and fungus threading between them.
    const roots = Math.round(w / 120);
    ctx.lineCap = 'round';
    for (let i = 0; i < roots; i++) {
      const x = ((i + hash(i + 5) * 0.7) / roots) * w;
      ctx.strokeStyle = '#1C130B';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, 34);
      ctx.bezierCurveTo(x + 20, 80, x - 30, 120, x + 10, 200);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 6, 84);
      ctx.bezierCurveTo(x + 40, 96, x + 50, 130, x + 80, 136);
      ctx.moveTo(x - 6, 110);
      ctx.bezierCurveTo(x - 30, 124, x - 36, 150, x - 60, 160);
      ctx.stroke();
    }
    const spores = Math.round(w / 34);
    for (let i = 0; i < spores; i++) {
      const x = ((i + hash(i + 61) * 0.9) / spores) * w;
      const y = 56 + hash(i + 63) * 150;
      glow(ctx, x, y, 9, SPORE, 0.5);
      ctx.fillStyle = alpha('#E8FFF6', 0.9);
      disc(ctx, x, y, 1.3);
    }
    turf(ctx, w, p.groundTop, p.grass, p.grassDry, p.groundLine, ['#C97A2E', '#D9A441', '#8FA83C']);
    // Leaf litter on the path.
    const leaves = Math.round(w / 30);
    for (let i = 0; i < leaves; i++) {
      const x = ((i + hash(i + 71) * 0.9) / leaves) * w;
      ctx.fillStyle = ['#C97A2E', '#8A5A2B', '#D9A441'][i % 3];
      oval(ctx, x, 18 + hash(i + 73) * 16, 4, 1.8, hash(i + 75) * 3);
    }
  },
};

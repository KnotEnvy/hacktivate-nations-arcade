// Stage 2, Ember Coast: a volcanic shore at sundown. The sun sits on the sea,
// a cone smokes on the horizon, a lighthouse stands on the headland, and the
// basalt underfoot is still lit from inside.

import {
  alpha,
  Ctx,
  disc,
  fillCrags,
  glow,
  Harmonics,
  hash,
  mist,
  oval,
  placed,
  poly,
  ridge,
  Scenery,
} from './kit';
import { coastAir } from './air';
import { soil, turf } from './ground';

/** How far above the ground line the sea meets the sky. */
const SEA = 150;
const RIM = '#FF9A4D';
const SHORE: Harmonics = [[2, 14, 1.1], [5, 7, 3.3]];

/** A rock with its sunward edge lit. */
function stack(
  ctx: Ctx,
  x: number,
  y: number,
  wide: number,
  tall: number,
  color: string,
  seed: number
): void {
  const lean = (hash(seed) - 0.5) * wide * 0.5;
  const shoulder = 0.55 + hash(seed + 3) * 0.25;
  const points = [
    x - wide / 2, y,
    x - wide * 0.42, y - tall * shoulder,
    x - wide * 0.12 + lean, y - tall,
    x + wide * 0.2 + lean, y - tall * 0.93,
    x + wide * 0.4, y - tall * (shoulder - 0.12),
    x + wide / 2, y,
  ];
  ctx.fillStyle = color;
  poly(ctx, points);
  ctx.strokeStyle = alpha(RIM, 0.7);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(points[4], points[5]);
  ctx.lineTo(points[6], points[7]);
  ctx.lineTo(points[8], points[9]);
  ctx.lineTo(points[10], points[11]);
  ctx.stroke();
}

function lighthouse(ctx: Ctx, x: number, y: number, s: number): void {
  // The beam first, so the tower stands in front of it.
  for (const side of [-1, 1]) {
    const beam = ctx.createLinearGradient(x, 0, x + side * 260 * s, 0);
    beam.addColorStop(0, 'rgba(255, 236, 170, 0.42)');
    beam.addColorStop(1, 'rgba(255, 236, 170, 0)');
    ctx.fillStyle = beam;
    poly(ctx, [
      x, y - 75 * s,
      x + side * 260 * s, y - 112 * s,
      x + side * 260 * s, y - 52 * s,
    ]);
  }
  ctx.fillStyle = '#F3DFD0';
  poly(ctx, [x - 9 * s, y, x + 9 * s, y, x + 6 * s, y - 66 * s, x - 6 * s, y - 66 * s]);
  ctx.fillStyle = '#C9A6A0';
  poly(ctx, [x + 2 * s, y, x + 9 * s, y, x + 6 * s, y - 66 * s, x + 2 * s, y - 66 * s]);
  ctx.fillStyle = '#C4485C';
  ctx.fillRect(x - 8 * s, y - 24 * s, 16.5 * s, 9 * s);
  ctx.fillRect(x - 7 * s, y - 52 * s, 14 * s, 8 * s);
  ctx.fillStyle = '#2E1726';
  ctx.fillRect(x - 9 * s, y - 69 * s, 18 * s, 3 * s);
  ctx.fillStyle = '#FFE9A8';
  ctx.fillRect(x - 5 * s, y - 80 * s, 10 * s, 11 * s);
  glow(ctx, x, y - 75 * s, 34 * s, '#FFE9A8', 0.75);
  ctx.fillStyle = '#2E1726';
  poly(ctx, [x - 8 * s, y - 80 * s, x + 8 * s, y - 80 * s, x, y - 90 * s]);
}

/** A cluster of basalt columns: flat tops at different heights. */
function columns(ctx: Ctx, x: number, y: number, count: number, tall: number, seed: number): void {
  let cx = x;
  for (let i = 0; i < count; i++) {
    const wide = 12 + hash(seed + i) * 7;
    const up = tall * (0.45 + hash(seed + i * 7 + 1) * 0.55);
    ctx.fillStyle = i % 2 ? '#3A2140' : '#472B4C';
    ctx.fillRect(cx, y - up, wide + 0.5, up);
    ctx.fillStyle = '#2B1632';
    ctx.fillRect(cx, y - up, 2.5, up);
    // The cap, and the sun along its edge.
    ctx.fillStyle = '#7A4A5C';
    ctx.fillRect(cx, y - up, wide + 0.5, 4);
    ctx.fillStyle = alpha(RIM, 0.75);
    ctx.fillRect(cx, y - up, wide + 0.5, 1.6);
    cx += wide;
  }
}

function wreck(ctx: Ctx, x: number, y: number, s: number): void {
  const ink = '#22112A';
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(x - 70 * s, y - 6 * s);
  ctx.quadraticCurveTo(x, y + 8 * s, x + 78 * s, y - 34 * s);
  ctx.stroke();
  ctx.lineWidth = 3 * s;
  for (let i = 0; i < 8; i++) {
    const rx = x - 56 * s + i * 16 * s;
    const lift = 30 + i * 4;
    ctx.beginPath();
    ctx.moveTo(rx, y - 2 * s);
    ctx.quadraticCurveTo(rx - 6 * s, y - lift * 0.6 * s, rx + 6 * s, y - lift * s);
    ctx.stroke();
  }
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x + 6 * s, y);
  ctx.lineTo(x + 22 * s, y - 104 * s);
  ctx.moveTo(x + 2 * s, y - 70 * s);
  ctx.lineTo(x + 40 * s, y - 80 * s);
  ctx.stroke();
  // What is left of the sail.
  ctx.fillStyle = alpha('#8E4753', 0.8);
  poly(ctx, [
    x + 6 * s, y - 70 * s,
    x + 38 * s, y - 78 * s,
    x + 30 * s, y - 50 * s,
    x + 22 * s, y - 58 * s,
    x + 14 * s, y - 40 * s,
  ]);
}

/** A line of fire in the rock: wide and dim, then thin and bright. */
function vein(ctx: Ctx, points: readonly number[]): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, width] of [
    [alpha('#FF5A1F', 0.45), 7],
    ['#FF7A2E', 3],
    ['#FFD27A', 1.2],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
  }
}

export const coast: Scenery = {
  air: coastAir,

  horizon(ctx, p, w, ground, time) {
    const top = ground - SEA;
    const sea = ctx.createLinearGradient(0, top, 0, ground);
    sea.addColorStop(0, '#FFC078');
    sea.addColorStop(0.14, '#E8735A');
    sea.addColorStop(0.55, '#7C3563');
    sea.addColorStop(1, '#3C1E47');
    ctx.fillStyle = sea;
    ctx.fillRect(-140, top, w + 280, SEA + 14);
    ctx.fillStyle = alpha('#FFF1C0', 0.7);
    ctx.fillRect(-140, top - 1, w + 280, 2);

    // The sun's road across the water, breaking up toward the shore.
    const sx = w * 0.68;
    ctx.fillStyle = '#FFE9A8';
    for (let i = 0; i < 24; i++) {
      const t = i / 24;
      const spread = 12 + t * 110;
      const drift = Math.sin(time * 1.2 + i * 1.7) * spread * 0.3;
      const length = (16 + hash(i) * 44) * (0.5 + t);
      ctx.globalAlpha = 0.8 - t * 0.55;
      ctx.fillRect(
        sx + drift + (hash(i + 40) - 0.5) * spread - length / 2,
        top + 4 + t * t * 128 + t * 8,
        length,
        1.6 + t * 1.8
      );
    }
    // Swell, everywhere else.
    ctx.fillStyle = '#FFB27A';
    for (let i = 0; i < 40; i++) {
      const t = hash(i + 200);
      ctx.globalAlpha = 0.12 + (1 - t) * 0.16;
      ctx.fillRect(
        hash(i + 300) * (w + 80) - 40 + Math.sin(time * 0.8 + i) * 6,
        top + 6 + t * (SEA - 20),
        14 + t * 40,
        1.5
      );
    }
    ctx.globalAlpha = 1;
    void p;
  },

  far(ctx, p, w, h) {
    const horizon = h - SEA;

    // The cone on the horizon, smoking.
    const vx = w * 0.27;
    placed(ctx, w, vx, 330, x => {
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        ctx.fillStyle = alpha(i % 2 ? '#5A2A5E' : '#7A3A66', 0.5 - t * 0.3);
        disc(ctx, x + 6 - t * 170 - Math.sin(t * 5) * 18, horizon - 196 - t * 150, 18 + t * 46);
      }
      const cone = ctx.createLinearGradient(0, horizon - 200, 0, horizon);
      cone.addColorStop(0, '#8E4F72');
      cone.addColorStop(1, p.ridgeFar);
      ctx.fillStyle = cone;
      poly(ctx, [
        x - 250, horizon + 2,
        x - 150, horizon - 70,
        x - 60, horizon - 168,
        x - 26, horizon - 196,
        x + 34, horizon - 192,
        x + 70, horizon - 150,
        x + 170, horizon - 60,
        x + 290, horizon + 2,
      ]);
      ctx.fillStyle = alpha('#3E2143', 0.32);
      poly(ctx, [x - 26, horizon - 196, x + 4, horizon - 194, x - 90, horizon + 2, x - 250, horizon + 2, x - 150, horizon - 70, x - 60, horizon - 168]);
      glow(ctx, x + 4, horizon - 198, 58, '#FF8A3D', 0.8);
      vein(ctx, [x + 8, horizon - 192, x + 22, horizon - 150, x + 12, horizon - 110, x + 40, horizon - 66, x + 34, horizon - 30, x + 58, horizon]);
    });
    placed(ctx, w, w * 0.84, 170, x => {
      ctx.fillStyle = p.ridgeFar;
      poly(ctx, [x - 150, horizon + 2, x - 70, horizon - 44, x - 10, horizon - 58, x + 60, horizon - 30, x + 150, horizon + 2]);
    });

    // Sea stacks out in the water.
    const stacks = Math.round(w / 150);
    for (let i = 0; i < stacks; i++) {
      const x = ((i + 0.3 + hash(i + 21) * 0.5) / stacks) * w;
      const depth = hash(i + 33);
      const y = horizon + 34 + depth * 50;
      const tall = 50 + hash(i + 45) * 90 + depth * 30;
      placed(ctx, w, x, 50, px => {
        stack(ctx, px, y, 24 + depth * 26, tall, depth > 0.5 ? p.ridgeMid : '#8A4C6C', i + 60);
        // Foam where it meets the sea.
        ctx.fillStyle = alpha('#FFE3C2', 0.5);
        oval(ctx, px, y, 22 + depth * 20, 2.4);
      });
    }

    // The headland, and its light.
    const hx = w * 0.62;
    placed(ctx, w, hx, 290, x => {
      ctx.fillStyle = p.ridgeNear;
      poly(ctx, [
        x - 210, h,
        x - 170, h - 70,
        x - 110, h - 96,
        x - 40, h - 150,
        x + 26, h - 158,
        x + 60, h - 120,
        x + 130, h - 84,
        x + 210, h,
      ]);
      ctx.strokeStyle = alpha(RIM, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 40, h - 150);
      ctx.lineTo(x + 26, h - 158);
      ctx.lineTo(x + 60, h - 120);
      ctx.lineTo(x + 130, h - 84);
      ctx.stroke();
      lighthouse(ctx, x - 6, h - 152, 1.25);
    });
    mist(ctx, w, h, 90, '#7C3563', 0.35);
  },

  mid(ctx, p, w, h) {
    fillCrags(ctx, w, h, 44, SHORE, '#2C1733', 7, 22, 0.5);
    const crest = (x: number) => h - 40 - ridge(x / w, SHORE);
    const slot = 170;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.15 + hash(i + 41) * 0.45) / count) * w;
      const kind = hash(i + 13);
      const y = crest(x) + 10;
      if (i === 1) {
        placed(ctx, w, x, 110, px => wreck(ctx, px, y + 4, 1.25));
      } else if (kind < 0.7) {
        const n = 5 + Math.floor(hash(i + 71) * 5);
        const tall = 70 + hash(i + 91) * 110;
        placed(ctx, w, x, 140, px => {
          glow(ctx, px + n * 7, y, 90, '#FF6A2A', 0.3);
          columns(ctx, px, y + 6, n, tall, i * 31);
        });
      } else {
        // A burnt tree.
        placed(ctx, w, x, 70, px => {
          ctx.strokeStyle = '#22112A';
          ctx.lineCap = 'round';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(px, y + 4);
          ctx.quadraticCurveTo(px + 8, y - 50, px - 6, y - 96);
          ctx.stroke();
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(px + 3, y - 50);
          ctx.quadraticCurveTo(px + 30, y - 66, px + 40, y - 100);
          ctx.moveTo(px - 2, y - 70);
          ctx.quadraticCurveTo(px - 26, y - 84, px - 34, y - 112);
          ctx.moveTo(px - 6, y - 96);
          ctx.lineTo(px + 8, y - 128);
          ctx.stroke();
        });
      }
    }
    void p;
  },

  near(ctx, p, w, h) {
    const slot = 64;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 7) * 0.5) / count) * w;
      const kind = hash(i + 211);
      if (kind < 0.52) {
        const tall = 22 + hash(i + 331) * 40;
        placed(ctx, w, x, 50, px => stack(ctx, px, h, 30 + hash(i + 5) * 34, tall, '#1F1026', i + 400));
      } else if (kind < 0.7) {
        // A tide pool holding the sky.
        placed(ctx, w, x, 50, px => {
          ctx.fillStyle = '#1F1026';
          oval(ctx, px + 20, h - 5, 34, 8);
          ctx.fillStyle = '#F08A5A';
          oval(ctx, px + 20, h - 6, 27, 5);
          ctx.fillStyle = alpha('#FFE3A8', 0.8);
          oval(ctx, px + 14, h - 7, 10, 1.6);
        });
      } else if (kind < 0.86) {
        // A vent, breathing embers.
        placed(ctx, w, x, 50, px => {
          glow(ctx, px + 12, h - 6, 42, '#FF6A2A', 0.55);
          ctx.fillStyle = '#1F1026';
          poly(ctx, [px - 10, h, px + 4, h - 16, px + 10, h - 8, px + 18, h - 18, px + 34, h]);
          ctx.fillStyle = '#FFB347';
          oval(ctx, px + 12, h - 3, 8, 2.4);
          for (let e = 0; e < 5; e++) {
            ctx.fillStyle = e % 2 ? '#FFD27A' : '#FF7A3C';
            disc(ctx, px + 4 + hash(i * 9 + e) * 18, h - 18 - hash(i * 11 + e) * 44, 1.6);
          }
        });
      }
    }
    void p;
  },

  front(ctx, p, w, h) {
    const ink = '#150A1C';
    const slot = 170;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      if (hash(i + 601) > 0.66) continue;
      const x = ((i + hash(i + 17) * 0.6) / count) * w;
      placed(ctx, w, x, 70, px => {
        ctx.fillStyle = ink;
        const tall = 16 + hash(i + 71) * 18;
        poly(ctx, [px - 34, h + 2, px - 18, h - tall * 0.7, px + 2, h - tall, px + 20, h - tall * 0.5, px + 40, h + 2]);
        ctx.strokeStyle = alpha(RIM, 0.35);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 2, h - tall);
        ctx.lineTo(px + 20, h - tall * 0.5);
        ctx.lineTo(px + 40, h + 2);
        ctx.stroke();
      });
    }
    void p;
  },

  bedrock: () => '#160B14',

  earth(ctx, p, w, h) {
    soil(ctx, w, h, p.groundBody, p.groundDeep);
    // Columns of basalt in the cut.
    ctx.strokeStyle = alpha('#1C0D14', 0.6);
    ctx.lineWidth = 2;
    const joints = Math.round(w / 34);
    for (let i = 0; i < joints; i++) {
      const x = (i / joints) * w + hash(i + 5) * 12;
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x + (hash(i + 9) - 0.5) * 8, 40 + 40 + hash(i + 13) * 70);
      ctx.stroke();
    }
    // Fire in the seams. The ends meet, so the strip can repeat.
    const bed = (x: number, base: number) => base + ridge(x / w, [[2, 14, 0.7], [5, 6, 2.2]]);
    const line: number[] = [];
    for (let x = 0; x <= w; x += 30) line.push(x, bed(x, 96) + (hash(x) - 0.5) * 10);
    line[line.length - 1] = line[1];
    vein(ctx, line);
    const forks = Math.round(w / 240);
    for (let i = 0; i < forks; i++) {
      const x = ((i + 0.5) / forks) * w;
      vein(ctx, [x, bed(x, 96), x + 18, bed(x, 96) + 34, x + 6, bed(x, 96) + 70, x + 26, bed(x, 96) + 120]);
      vein(ctx, [x + 90, bed(x + 90, 96), x + 78, 66, x + 92, 46]);
      glow(ctx, x + 10, bed(x, 96) + 30, 70, '#FF5A1F', 0.22);
    }
    turf(ctx, w, p.groundTop, '#5C2E30', '#8E4B3A', '#D07A4A', null, 'chips');
    // Cinders glowing on the road.
    for (let i = 0; i < Math.round(w / 90); i++) {
      const x = ((i + hash(i + 81) * 0.7) / Math.round(w / 90)) * w;
      ctx.fillStyle = alpha('#FF8A3D', 0.8);
      oval(ctx, x, 20 + hash(i + 83) * 12, 3.5, 1.4);
    }
  },
};

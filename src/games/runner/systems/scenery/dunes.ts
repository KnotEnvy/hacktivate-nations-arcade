// Stage 4, Dune Sea: a desert with something buried in it. Buttes on the
// horizon, a broken colonnade half under the sand, a caravan on the crest,
// an oasis, and bones in the road's cut.

import {
  alpha,
  Ctx,
  disc,
  fillRidge,
  Harmonics,
  hash,
  mist,
  mix,
  oval,
  placed,
  poly,
  ridge,
  ridgePath,
  rounded,
  Scenery,
  shade,
} from './kit';
import { dunesAir } from './air';
import { turf } from './ground';

const DUNE_FAR: Harmonics = [[1, 40, 0.2], [3, 22, 2.4]];
const DUNE_MID: Harmonics = [[2, 36, 3.1], [5, 14, 0.9]];
const DUNE_NEAR: Harmonics = [[3, 24, 1.7], [4, 10, 4.2]];
const DUNE_ROAD: Harmonics = [[2, 18, 0.8], [5, 8, 2.6]];
const STONE = '#D9B98A';
const STONE_DARK = '#A8824F';

/**
 * A dune: lit on the sun's side, with the shadow of its own crest lying in
 * the lee of every rise.
 */
function dune(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  lit: string,
  dark: string
): void {
  fillRidge(ctx, w, h, base, harmonics, lit, 4);
  ctx.save();
  ridgePath(ctx, w, h, base, harmonics, 4);
  ctx.clip();
  // The same line again, slid toward the sun and dropped: what is left
  // showing of the first is the lit face.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = -4; x <= w + 8; x += 4) {
    const t = (x - 26) / w;
    ctx.lineTo(x, h - base - ridge(t, harmonics) + 12 + Math.abs(ridge(t * 2, [[3, 6, 1]])));
  }
  ctx.lineTo(w + 8, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The crest itself, sharp.
  ctx.strokeStyle = alpha('#FFF6DC', 0.55);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x <= w + 4; x += 4) {
    const y = h - base - ridge(x / w, harmonics);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function butte(ctx: Ctx, x: number, foot: number, wide: number, tall: number, color: string): void {
  ctx.fillStyle = color;
  poly(ctx, [
    x - wide * 0.62, foot,
    x - wide * 0.46, foot - tall * 0.42,
    x - wide * 0.4, foot - tall,
    x + wide * 0.38, foot - tall,
    x + wide * 0.44, foot - tall * 0.4,
    x + wide * 0.64, foot,
  ]);
  ctx.fillStyle = alpha('#FFFFFF', 0.18);
  for (let band = 1; band < 4; band++) {
    ctx.fillRect(x - wide * 0.4, foot - tall + (tall * 0.5 * band) / 4, wide * 0.78, 2);
  }
  ctx.fillStyle = alpha('#7A5232', 0.2);
  poly(ctx, [x + wide * 0.1, foot - tall, x + wide * 0.38, foot - tall, x + wide * 0.44, foot - tall * 0.4, x + wide * 0.64, foot, x + wide * 0.2, foot]);
}

function column(ctx: Ctx, x: number, foot: number, tall: number, s: number, broken: boolean): void {
  ctx.fillStyle = STONE;
  ctx.fillRect(x - 7 * s, foot - tall, 14 * s, tall);
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(x + 2 * s, foot - tall, 5 * s, tall);
  ctx.strokeStyle = alpha('#7A5A34', 0.5);
  ctx.lineWidth = 1;
  for (const flute of [-3.5, 0]) {
    ctx.beginPath();
    ctx.moveTo(x + flute * s, foot - tall + 4);
    ctx.lineTo(x + flute * s, foot);
    ctx.stroke();
  }
  if (broken) {
    ctx.fillStyle = STONE;
    poly(ctx, [x - 7 * s, foot - tall, x - 2 * s, foot - tall - 7 * s, x + 2 * s, foot - tall - 2 * s, x + 7 * s, foot - tall - 9 * s, x + 7 * s, foot - tall]);
    return;
  }
  ctx.fillStyle = STONE;
  ctx.fillRect(x - 10 * s, foot - tall - 5 * s, 20 * s, 5 * s);
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(x + 3 * s, foot - tall - 5 * s, 7 * s, 5 * s);
}

/** The colonnade: what is left of something very large. */
function ruin(ctx: Ctx, x: number, foot: number, s: number): void {
  const heights = [96, 104, 64, 104, 40, 88];
  heights.forEach((tall, i) => {
    column(ctx, x + i * 38 * s, foot + 8, tall * s, s, tall < 90);
  });
  // The lintel still standing on the first two and on the fourth.
  ctx.fillStyle = STONE;
  ctx.fillRect(x - 12 * s, foot + 8 - 118 * s, 62 * s, 12 * s);
  ctx.fillStyle = STONE_DARK;
  ctx.fillRect(x - 12 * s, foot + 8 - 109 * s, 62 * s, 3 * s);
  // A fallen drum, and the great arch behind.
  ctx.fillStyle = STONE_DARK;
  rounded(ctx, x + 236 * s, foot - 12 * s, 26 * s, 16 * s, 4 * s);
  ctx.fillStyle = mix(STONE, '#F3DDA8', 0.35);
  ctx.beginPath();
  ctx.moveTo(x + 268 * s, foot + 10);
  ctx.lineTo(x + 268 * s, foot - 70 * s);
  ctx.arc(x + 320 * s, foot - 70 * s, 52 * s, Math.PI, Math.PI * 1.72);
  ctx.lineTo(x + 352 * s, foot - 96 * s);
  ctx.arc(x + 320 * s, foot - 70 * s, 34 * s, Math.PI * 1.72, Math.PI, true);
  ctx.lineTo(x + 286 * s, foot + 10);
  ctx.closePath();
  ctx.fill();
}

function obelisk(ctx: Ctx, x: number, foot: number, tall: number): void {
  ctx.fillStyle = STONE;
  poly(ctx, [x - 9, foot, x + 9, foot, x + 5, foot - tall, x, foot - tall - 12, x - 5, foot - tall]);
  ctx.fillStyle = STONE_DARK;
  poly(ctx, [x + 1, foot, x + 9, foot, x + 5, foot - tall, x, foot - tall - 12, x + 1, foot - tall]);
  ctx.fillStyle = alpha('#7A5A34', 0.55);
  for (let mark = 0; mark < 5; mark++) ctx.fillRect(x - 4, foot - tall + 14 + mark * 14, 4, 6);
}

function palm(ctx: Ctx, x: number, foot: number, tall: number, seed: number): void {
  const lean = (hash(seed) - 0.5) * 30;
  ctx.strokeStyle = '#8A6A3E';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, foot);
  ctx.quadraticCurveTo(x + lean * 0.2, foot - tall * 0.6, x + lean, foot - tall);
  ctx.stroke();
  const cx = x + lean;
  const cy = foot - tall;
  for (let frond = 0; frond < 7; frond++) {
    const angle = -Math.PI * 0.95 + (frond / 6) * Math.PI * 0.9;
    const reach = 30 + hash(seed + frond) * 10;
    ctx.fillStyle = frond % 2 ? '#5E8A3E' : '#7FA84A';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(angle) * reach * 0.7,
      cy + Math.sin(angle) * reach * 0.9 - 8,
      cx + Math.cos(angle) * reach,
      cy + Math.sin(angle) * reach * 0.35 + 10
    );
    ctx.quadraticCurveTo(cx + Math.cos(angle) * reach * 0.5, cy + 2, cx, cy + 3);
    ctx.fill();
  }
  ctx.fillStyle = '#6E4F2A';
  disc(ctx, cx, cy + 2, 4);
}

/** A loaded camel and its driver, dark against the sand. */
function camel(ctx: Ctx, x: number, foot: number, s: number, ink: string): void {
  ctx.fillStyle = ink;
  oval(ctx, x, foot - 22 * s, 15 * s, 8 * s);
  disc(ctx, x - 3 * s, foot - 30 * s, 6.5 * s);
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  for (const leg of [-10, -5, 6, 11]) {
    ctx.moveTo(x + leg * s, foot - 18 * s);
    ctx.lineTo(x + (leg + (leg > 0 ? 1.5 : -1.5)) * s, foot);
  }
  ctx.stroke();
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x + 12 * s, foot - 25 * s);
  ctx.quadraticCurveTo(x + 18 * s, foot - 30 * s, x + 19 * s, foot - 42 * s);
  ctx.stroke();
  oval(ctx, x + 23 * s, foot - 43 * s, 5.5 * s, 3.2 * s);
  // The load.
  ctx.fillStyle = '#B5523B';
  rounded(ctx, x - 9 * s, foot - 38 * s, 13 * s, 9 * s, 2 * s);
}

export const dunes: Scenery = {
  air: dunesAir,

  far(ctx, p, w, h) {
    // Buttes, far off.
    for (const [at, wide, tall] of [
      [0.12, 150, 150],
      [0.26, 70, 190],
      [0.55, 210, 124],
      [0.8, 90, 170],
      [0.9, 56, 120],
    ] as const) {
      placed(ctx, w, w * at, wide, x => butte(ctx, x, h - 110, wide, tall, mix(p.ridgeFar, '#C9A98C', 0.5)));
    }
    dune(ctx, w, h, 150, DUNE_FAR, p.ridgeFar, mix(p.ridgeFar, '#B08A5A', 0.42));

    // The colonnade, standing in the second dune.
    const crest = (x: number, base: number, harmonics: Harmonics) =>
      h - base - ridge(x / w, harmonics);
    placed(ctx, w, w * 0.34, 420, x => ruin(ctx, x, crest(w * 0.34 + 100, 104, DUNE_MID), 1.15));
    placed(ctx, w, w * 0.86, 40, x => obelisk(ctx, x, crest(w * 0.86, 104, DUNE_MID) + 10, 120));
    dune(ctx, w, h, 104, DUNE_MID, p.ridgeMid, mix(p.ridgeMid, '#8A5E30', 0.45));

    // A caravan walking the crest.
    for (let i = 0; i < 4; i++) {
      const x = w * 0.62 + i * 46;
      placed(ctx, w, x, 40, px => camel(ctx, px, crest(x, 104, DUNE_MID) + 3, 0.72, '#6E4A2A'));
    }
    dune(ctx, w, h, 58, DUNE_NEAR, p.ridgeNear, mix(p.ridgeNear, '#7A4E24', 0.45));
    mist(ctx, w, h, 120, p.haze, 0.3);
  },

  mid(ctx, p, w, h) {
    const lit = '#DDB06A';
    dune(ctx, w, h, 46, DUNE_ROAD, lit, '#B8853F');
    const crest = (x: number) => h - 46 - ridge(x / w, DUNE_ROAD);
    const slot = 190;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.2 + hash(i + 41) * 0.45) / count) * w;
      const kind = hash(i + 13);
      const y = crest(x) + 8;
      if (i === 1) {
        // The oasis: water, and palms leaning over it.
        placed(ctx, w, x, 130, px => {
          ctx.fillStyle = '#4FA8B8';
          oval(ctx, px + 40, y + 12, 62, 9);
          ctx.fillStyle = alpha('#E8FBFF', 0.7);
          oval(ctx, px + 28, y + 10, 24, 2.2);
          ctx.fillStyle = '#7FA84A';
          for (let reed = 0; reed < 8; reed++) {
            ctx.fillRect(px - 18 + reed * 15, y + 2 - hash(reed) * 12, 2.5, 12 + hash(reed) * 12);
          }
          palm(ctx, px - 6, y + 8, 110, 3);
          palm(ctx, px + 30, y + 10, 84, 8);
          palm(ctx, px + 84, y + 8, 126, 14);
        });
      } else if (kind < 0.4) {
        // A striped tent.
        placed(ctx, w, x, 80, px => {
          ctx.fillStyle = '#F3E9D6';
          poly(ctx, [px - 44, y + 6, px, y - 52, px + 44, y + 6]);
          ctx.fillStyle = '#C4553B';
          poly(ctx, [px - 22, y + 6, px, y - 52, px - 6, y + 6]);
          poly(ctx, [px + 14, y + 6, px, y - 52, px + 30, y + 6]);
          ctx.fillStyle = '#5A3A22';
          poly(ctx, [px - 7, y + 6, px, y - 22, px + 7, y + 6]);
          ctx.fillRect(px - 1, y - 62, 2, 12);
          ctx.fillStyle = '#C4553B';
          poly(ctx, [px + 1, y - 62, px + 14, y - 58, px + 1, y - 54]);
        });
      } else if (kind < 0.75) {
        placed(ctx, w, x, 60, px => {
          column(ctx, px, y + 6, 70 + hash(i + 5) * 40, 1.3, true);
          column(ctx, px + 56, y + 8, 30 + hash(i + 6) * 30, 1.3, true);
          ctx.fillStyle = STONE_DARK;
          rounded(ctx, px + 16, y - 6, 28, 16, 4);
        });
      } else {
        // Ribs of something that died here.
        placed(ctx, w, x, 70, px => {
          ctx.strokeStyle = '#F6EBD2';
          ctx.lineCap = 'round';
          ctx.lineWidth = 3.5;
          for (let rib = 0; rib < 6; rib++) {
            ctx.beginPath();
            ctx.moveTo(px + rib * 13, y + 8);
            ctx.quadraticCurveTo(px + rib * 13 - 10, y - 26 - rib * 2, px + rib * 13 + 8, y - 40 + rib * 4);
            ctx.stroke();
          }
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(px - 8, y + 6);
          ctx.lineTo(px + 84, y + 8);
          ctx.stroke();
        });
      }
    }
    mist(ctx, w, h, 100, p.haze, 0.2);
  },

  near(ctx, p, w, h) {
    const slot = 70;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 7) * 0.5) / count) * w;
      const kind = hash(i + 211);
      if (kind < 0.36) {
        // Sandstone, in slabs.
        placed(ctx, w, x, 50, px => {
          const tall = 14 + hash(i + 331) * 22;
          ctx.fillStyle = '#9A6A3A';
          poly(ctx, [px - 6, h, px, h - tall, px + 26, h - tall - 4, px + 44, h - tall * 0.5, px + 50, h]);
          ctx.fillStyle = '#C08A4E';
          poly(ctx, [px, h - tall, px + 26, h - tall - 4, px + 22, h - tall * 0.45, px + 2, h - tall * 0.5]);
        });
      } else if (kind < 0.62) {
        // Dry scrub.
        placed(ctx, w, x, 40, px => {
          ctx.strokeStyle = '#8A7A3E';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          for (let twig = 0; twig < 9; twig++) {
            const angle = -Math.PI * 0.9 + (twig / 8) * Math.PI * 0.8;
            const reach = 14 + hash(i * 7 + twig) * 16;
            ctx.beginPath();
            ctx.moveTo(px + 12, h);
            ctx.lineTo(px + 12 + Math.cos(angle) * reach, h + Math.sin(angle) * reach);
            ctx.stroke();
          }
        });
      } else if (kind < 0.8) {
        // Jars left by the road.
        placed(ctx, w, x, 40, px => {
          for (const [dx, s] of [
            [0, 1],
            [22, 0.72],
          ] as const) {
            ctx.fillStyle = '#B5623E';
            oval(ctx, px + dx, h - 12 * s, 9 * s, 12 * s);
            ctx.fillRect(px + dx - 4 * s, h - 28 * s, 8 * s, 6 * s);
            ctx.fillStyle = '#D98A5A';
            oval(ctx, px + dx - 3 * s, h - 14 * s, 3 * s, 7 * s);
            ctx.fillStyle = '#F3E9D6';
            ctx.fillRect(px + dx - 8 * s, h - 15 * s, 16 * s, 2 * s);
          }
        });
      }
    }
    void p;
  },

  front(ctx, p, w, h) {
    const ink = '#6A4420';
    const slot = 180;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      if (hash(i + 601) > 0.62) continue;
      const x = ((i + hash(i + 17) * 0.6) / count) * w;
      placed(ctx, w, x, 70, px => {
        ctx.fillStyle = ink;
        const tall = 14 + hash(i + 71) * 14;
        poly(ctx, [px - 30, h + 2, px - 12, h - tall, px + 14, h - tall * 0.8, px + 36, h + 2]);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (let blade = 0; blade < 5; blade++) {
          ctx.beginPath();
          ctx.moveTo(px + 44 + blade * 6, h + 2);
          ctx.lineTo(px + 40 + blade * 9, h - 12 - hash(i * 5 + blade) * 20);
          ctx.stroke();
        }
      });
    }
    void p;
  },

  bedrock: p => shade(p.groundDeep, -0.3),

  earth(ctx, p, w, h) {
    // The cut: sandstone laid down in bands.
    const bands = ['#C48F4E', '#B07A3E', '#D3A25E', '#9A6A34', '#B98446', '#8A5C2C', '#7A4E26'];
    ctx.fillStyle = bands[0];
    ctx.fillRect(0, 13, w, h - 13);
    let y = 52;
    bands.slice(1).forEach((color, i) => {
      const thick = 18 + hash(i + 3) * 26;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) {
        ctx.lineTo(x, y + ridge(x / w, [[2 + (i % 3), 5, i], [7, 2, i * 2]]));
      }
      ctx.lineTo(w + 8, h);
      ctx.closePath();
      ctx.fill();
      y += thick;
    });
    const dark = ctx.createLinearGradient(0, 40, 0, h);
    dark.addColorStop(0, 'rgba(60, 30, 8, 0)');
    dark.addColorStop(1, 'rgba(60, 30, 8, 0.55)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 40, w, h - 40);

    // What the sand kept: a coiled shell, a jar, a run of bones.
    const finds = Math.round(w / 200);
    for (let i = 0; i < finds; i++) {
      const x = ((i + 0.3 + hash(i + 51) * 0.4) / finds) * w;
      const at = 80 + hash(i + 53) * 90;
      ctx.strokeStyle = alpha('#F6EBD2', 0.8);
      ctx.fillStyle = alpha('#F6EBD2', 0.8);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      if (i % 3 === 0) {
        ctx.beginPath();
        for (let turn = 0; turn < 26; turn++) {
          const angle = turn * 0.5;
          const r = 2 + turn * 0.6;
          const px = x + Math.cos(angle) * r;
          const py = at + Math.sin(angle) * r;
          if (turn === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (i % 3 === 1) {
        for (let bone = 0; bone < 5; bone++) {
          ctx.beginPath();
          ctx.moveTo(x + bone * 11, at);
          ctx.lineTo(x + bone * 11 + 4, at + 12);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(x - 6, at);
        ctx.lineTo(x + 54, at + 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = alpha('#B5623E', 0.9);
        oval(ctx, x, at, 10, 13, 0.5);
        ctx.fillRect(x + 6, at - 16, 8, 7);
      }
    }

    turf(ctx, w, p.groundTop, '#C79A54', '#E3C07A', p.groundLine, null, 'chips');
    // Wind ripples across the road.
    ctx.strokeStyle = alpha('#FFF1CF', 0.55);
    ctx.lineWidth = 1.4;
    const ripples = Math.round(w / 40);
    for (let i = 0; i < ripples; i++) {
      const x = (i / ripples) * w;
      const ry = 18 + hash(i + 7) * 14;
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.quadraticCurveTo(x + 13, ry - 3, x + 26, ry);
      ctx.stroke();
    }
  },
};

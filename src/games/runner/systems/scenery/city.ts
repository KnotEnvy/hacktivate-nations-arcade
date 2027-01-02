// Stage 3, Neon Skyline: a night city. Towers to the top of the picture, a
// needle with a ring of light, a raised line with a lit train, shop signs at
// street level and wet asphalt underfoot.

import { alpha, Ctx, disc, glow, hash, mist, placed, poly, rounded, Scenery } from './kit';
import { cityAir } from './air';

const NEON = ['#F472B6', '#22D3EE', '#A78BFA', '#FBBF24'] as const;

/** A block of flats or offices: a silhouette with its windows lit. */
function tower(
  ctx: Ctx,
  x: number,
  foot: number,
  wide: number,
  tall: number,
  body: string,
  lit: string,
  seed: number,
  share: number
): void {
  ctx.fillStyle = body;
  ctx.fillRect(x, foot - tall, wide, tall);

  // Crowns: a stepped top, a mast with a lamp, or a tank.
  const crown = hash(seed + 200);
  if (crown > 0.7) {
    ctx.fillRect(x + wide * 0.2, foot - tall - 12, wide * 0.6, 12);
    ctx.fillRect(x + wide * 0.46, foot - tall - 40, 2.5, 28);
    ctx.fillStyle = '#FF4D5E';
    disc(ctx, x + wide * 0.46 + 1.2, foot - tall - 41, 2.4);
  } else if (crown > 0.45) {
    ctx.fillRect(x + wide * 0.12, foot - tall - 8, wide * 0.34, 8);
    ctx.fillRect(x + wide * 0.6, foot - tall - 14, wide * 0.24, 14);
  } else if (crown > 0.3) {
    poly(ctx, [x, foot - tall, x + wide, foot - tall, x + wide, foot - tall - 18]);
  }

  if (share <= 0) return;
  const cool = hash(seed + 300) > 0.6;
  for (let fy = foot - tall + 8; fy < foot - 6; fy += 11) {
    // Some floors are dark from end to end.
    if (hash(seed * 3 + Math.round(fy)) < 0.22) continue;
    for (let fx = x + 4; fx < x + wide - 6; fx += 9) {
      const on = hash(Math.round(fx) * 31 + Math.round(fy) * 7 + seed);
      if (on > share) continue;
      ctx.globalAlpha = 0.45 + on * 0.55;
      ctx.fillStyle = cool || on < 0.06 ? '#8FD8FF' : lit;
      ctx.fillRect(fx, fy, 5, 6);
    }
  }
  ctx.globalAlpha = 1;
}

/** A sign: a dark box with a tube of light round it and marks inside. */
function sign(ctx: Ctx, x: number, y: number, wide: number, tall: number, color: string, seed: number): void {
  glow(ctx, x + wide / 2, y + tall / 2, Math.max(wide, tall) * 1.1, color, 0.32);
  ctx.fillStyle = '#0B1129';
  rounded(ctx, x, y, wide, tall, 3);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x + 2.5, y + 2.5, wide - 5, tall - 5);
  // Marks that read as lettering from the road, and say nothing.
  ctx.fillStyle = color;
  const upright = tall > wide;
  const n = upright ? Math.floor((tall - 12) / 11) : Math.floor((wide - 12) / 10);
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i * 5);
    if (upright) {
      ctx.fillRect(x + 7, y + 8 + i * 11, (wide - 14) * (0.5 + a * 0.5), 2.4);
      ctx.fillRect(x + 7 + (wide - 14) * a * 0.6, y + 8 + i * 11, 2.4, 7);
    } else {
      ctx.fillRect(x + 7 + i * 10, y + 7, 2.4, (tall - 14) * (0.5 + a * 0.5));
      ctx.fillRect(x + 7 + i * 10, y + 7 + (tall - 14) * a * 0.6, 6.5, 2.4);
    }
  }
}

function lamp(ctx: Ctx, x: number, foot: number, tall: number, color: string): void {
  ctx.fillStyle = '#0B1129';
  ctx.fillRect(x, foot - tall, 3.5, tall);
  ctx.fillRect(x, foot - tall, 18, 3.5);
  glow(ctx, x + 17, foot - tall + 5, 46, color, 0.6);
  ctx.fillStyle = '#FFF6DC';
  rounded(ctx, x + 11, foot - tall + 3, 10, 4, 2);
}

export const city: Scenery = {
  air: cityAir,

  far(ctx, p, w, h) {
    // The back rank: tall, bleached by the haze, barely lit.
    const back = Math.round(w / 52);
    for (let i = 0; i < back; i++) {
      const x = (i / back) * w;
      const wide = 52 * (0.66 + hash(i + 77) * 0.3);
      const tall = 150 + hash(i) * 190;
      tower(ctx, x, h, wide, tall, p.ridgeFar, '#6C86D8', i, 0.18);
    }

    // The needle, with its ring: the one shape that says where this is.
    placed(ctx, w, w * 0.46, 90, x => {
      ctx.fillStyle = '#26356A';
      poly(ctx, [x - 16, h, x + 16, h, x + 5, h - 330, x - 5, h - 330]);
      ctx.fillRect(x - 1.5, h - 400, 3, 72);
      ctx.fillStyle = '#31437F';
      rounded(ctx, x - 46, h - 306, 92, 20, 10);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(x - 40, h - 298, 80, 3);
      glow(ctx, x, h - 296, 90, '#22D3EE', 0.28);
      ctx.fillStyle = '#FF4D5E';
      disc(ctx, x, h - 402, 3);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = alpha('#8FD8FF', 0.7);
        ctx.fillRect(x - 2, h - 270 + i * 28, 4, 10);
      }
    });

    // Searchlights, sweeping nothing.
    for (const [at, lean] of [
      [0.16, -0.3],
      [0.7, 0.24],
      [0.9, -0.16],
    ] as const) {
      placed(ctx, w, w * at, 140, x => {
        const beam = ctx.createLinearGradient(0, h - 120, 0, h - 410);
        beam.addColorStop(0, 'rgba(180, 205, 255, 0.24)');
        beam.addColorStop(1, 'rgba(180, 205, 255, 0)');
        ctx.fillStyle = beam;
        poly(ctx, [x - 4, h - 120, x + 4, h - 120, x + lean * 300 + 34, h - 420, x + lean * 300 - 34, h - 420]);
      });
    }

    // The front rank: dark, and lit from inside.
    const front = Math.round(w / 64);
    for (let i = 0; i < front; i++) {
      const x = (i / front) * w + hash(i + 900) * 8;
      const wide = 64 * (0.62 + hash(i + 777) * 0.3);
      const tall = 70 + hash(i + 700) * 150;
      placed(ctx, w, x, 70, px =>
        tower(ctx, px, h, wide, tall, p.ridgeNear, '#FFD98A', i + 700, 0.5)
      );
    }
    mist(ctx, w, h, 130, '#33477E', 0.4);
  },

  mid(ctx, p, w, h) {
    // Shopfronts along the street.
    const shops = Math.round(w / 110);
    for (let i = 0; i < shops; i++) {
      const x = (i / shops) * w;
      const wide = 110 * (0.78 + hash(i + 5) * 0.2);
      const tall = 58 + hash(i + 9) * 52;
      const neon = NEON[Math.floor(hash(i + 91) * NEON.length)];
      ctx.fillStyle = '#10183A';
      ctx.fillRect(x, h - tall, wide, tall);
      ctx.fillStyle = '#18224A';
      ctx.fillRect(x, h - tall, wide, 5);
      // A lit window onto the pavement, and an awning over it.
      const pane = ctx.createLinearGradient(0, h - 40, 0, h);
      pane.addColorStop(0, alpha(neon, 0.55));
      pane.addColorStop(1, alpha(neon, 0.1));
      ctx.fillStyle = pane;
      ctx.fillRect(x + 10, h - 38, wide - 20, 30);
      ctx.fillStyle = '#0B1129';
      ctx.fillRect(x + wide * 0.45, h - 38, 3, 30);
      ctx.fillRect(x + 6, h - 44, wide - 12, 6);

      if (hash(i + 13) > 0.45) {
        sign(ctx, x + 12, h - tall - 30, wide - 34, 26, neon, i * 17);
      } else {
        const other = NEON[(Math.floor(hash(i + 91) * NEON.length) + 1) % NEON.length];
        sign(ctx, x + wide - 34, h - tall - 74, 24, 70, other, i * 23);
        ctx.fillStyle = '#0B1129';
        ctx.fillRect(x + wide - 24, h - tall - 4, 4, 4);
      }
    }

    // The raised line, over the roofs, and a train on it.
    const deck = h - 186;
    const pylons = Math.round(w / 200);
    ctx.fillStyle = '#0B1129';
    for (let i = 0; i < pylons; i++) {
      const x = ((i + 0.5) / pylons) * w;
      ctx.fillRect(x - 6, deck, 12, 186);
      poly(ctx, [x - 26, deck + 8, x + 26, deck + 8, x + 6, deck + 34, x - 6, deck + 34]);
    }
    ctx.fillRect(0, deck, w, 11);
    ctx.fillStyle = '#27386B';
    ctx.fillRect(0, deck, w, 2.5);
    placed(ctx, w, w * 0.3, 260, x => {
      for (let car = 0; car < 3; car++) {
        const cx = x + car * 84;
        ctx.fillStyle = '#C9D6F2';
        rounded(ctx, cx, deck - 28, 80, 28, 9);
        ctx.fillStyle = '#F472B6';
        ctx.fillRect(cx + 3, deck - 9, 74, 3);
        ctx.fillStyle = '#FFE9A8';
        for (let pane = 0; pane < 5; pane++) ctx.fillRect(cx + 9 + pane * 13.4, deck - 22, 9, 9);
      }
      glow(ctx, x + 250, deck - 14, 40, '#FFF6DC', 0.5);
    });

    for (let i = 0; i < Math.round(w / 260); i++) {
      const x = ((i + 0.72) / Math.round(w / 260)) * w;
      lamp(ctx, x, h, 96, '#FFD98A');
    }
    mist(ctx, w, h, 80, '#33477E', 0.22);
    void p;
  },

  near(ctx, p, w, h) {
    const ink = '#070B1C';
    // A rail along the kerb.
    ctx.fillStyle = ink;
    const posts = Math.round(w / 44);
    for (let i = 0; i < posts; i++) ctx.fillRect((i / posts) * w, h - 26, 4, 26);
    ctx.fillRect(0, h - 27, w, 3.5);
    ctx.fillRect(0, h - 14, w, 2.5);

    const slot = 120;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      const x = ((i + hash(i + 7) * 0.5) / count) * w;
      const kind = hash(i + 211);
      if (kind < 0.3) {
        placed(ctx, w, x, 50, px => lamp(ctx, px, h, 84, '#8FD8FF'));
      } else if (kind < 0.55) {
        // A vending machine, lit.
        placed(ctx, w, x, 50, px => {
          const color = NEON[i % NEON.length];
          glow(ctx, px + 14, h - 26, 52, color, 0.4);
          ctx.fillStyle = ink;
          rounded(ctx, px, h - 50, 28, 50, 3);
          ctx.fillStyle = alpha(color, 0.85);
          ctx.fillRect(px + 4, h - 45, 20, 24);
          ctx.fillStyle = '#FFF6DC';
          ctx.fillRect(px + 4, h - 17, 8, 3);
        });
      } else if (kind < 0.75) {
        // A planter with a clipped tree.
        placed(ctx, w, x, 50, px => {
          ctx.fillStyle = ink;
          ctx.fillRect(px + 10, h - 52, 4, 40);
          disc(ctx, px + 12, h - 58, 19);
          disc(ctx, px + 24, h - 50, 12);
          rounded(ctx, px, h - 14, 26, 14, 3);
          ctx.fillStyle = '#16234A';
          disc(ctx, px + 7, h - 64, 9);
        });
      }
    }
    void p;
  },

  front(ctx, p, w, h) {
    const ink = '#04060F';
    const slot = 210;
    const count = Math.round(w / slot);
    for (let i = 0; i < count; i++) {
      if (hash(i + 601) > 0.6) continue;
      const x = ((i + hash(i + 17) * 0.6) / count) * w;
      placed(ctx, w, x, 70, px => {
        // A junction box and its cables.
        ctx.fillStyle = ink;
        rounded(ctx, px, h - 26, 34, 30, 4);
        ctx.fillRect(px + 38, h - 12, 44, 14);
        ctx.fillStyle = i % 2 ? '#22D3EE' : '#F472B6';
        ctx.fillRect(px + 6, h - 20, 6, 3);
      });
    }
    void p;
  },

  bedrock: () => '#05070F',

  earth(ctx, p, w, h) {
    // The cut: a slab, then brick, then the dark.
    const body = ctx.createLinearGradient(0, 38, 0, h);
    body.addColorStop(0, '#222B52');
    body.addColorStop(0.5, '#141A36');
    body.addColorStop(1, '#070A18');
    ctx.fillStyle = body;
    ctx.fillRect(0, 13, w, h - 13);
    ctx.fillStyle = '#323D6E';
    ctx.fillRect(0, 38, w, 12);
    ctx.fillStyle = '#1B2346';
    const seams = Math.round(w / 80);
    for (let i = 0; i < seams; i++) ctx.fillRect((i / seams) * w, 38, 2, 12);

    ctx.strokeStyle = alpha('#0A0E20', 0.75);
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 5; row++) {
      const y = 58 + row * 11;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const bricks = Math.round(w / 30);
      for (let i = 0; i < bricks; i++) {
        const x = ((i + (row % 2) * 0.5) / bricks) * w;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 11);
        ctx.stroke();
      }
    }

    // What runs under a city: a main, and two lit cables.
    ctx.fillStyle = '#3B4A82';
    ctx.fillRect(0, 124, w, 16);
    ctx.fillStyle = '#5C6FB0';
    ctx.fillRect(0, 124, w, 4);
    ctx.fillStyle = '#28345E';
    const collars = Math.round(w / 150);
    for (let i = 0; i < collars; i++) ctx.fillRect(((i + 0.3) / collars) * w, 121, 12, 22);
    for (const [y, color] of [
      [158, '#22D3EE'],
      [170, '#F472B6'],
    ] as const) {
      ctx.fillStyle = alpha(color, 0.25);
      ctx.fillRect(0, y - 4, w, 10);
      ctx.fillStyle = color;
      ctx.fillRect(0, y, w, 2);
    }

    // The road: wet asphalt, a broken centre line, signs standing in it.
    const top = ctx.createLinearGradient(0, 13, 0, 38);
    top.addColorStop(0, '#39467A');
    top.addColorStop(1, '#232C54');
    ctx.fillStyle = top;
    ctx.fillRect(0, 13, w, 25);
    const puddles = Math.round(w / 150);
    for (let i = 0; i < puddles; i++) {
      const x = ((i + hash(i + 3) * 0.7) / puddles) * w;
      const color = NEON[Math.floor(hash(i + 5) * NEON.length)];
      const streak = ctx.createLinearGradient(0, 13, 0, 38);
      streak.addColorStop(0, alpha(color, 0.5));
      streak.addColorStop(1, alpha(color, 0));
      ctx.fillStyle = streak;
      ctx.fillRect(x, 13, 18 + hash(i + 7) * 26, 25);
    }
    ctx.fillStyle = '#E8EEFF';
    const dashes = Math.round(w / 60);
    for (let i = 0; i < dashes; i++) {
      const x = (i / dashes) * w;
      poly(ctx, [x, 23, x + 30, 23, x + 28, 27, x - 2, 27]);
    }
    ctx.fillStyle = p.groundLine;
    ctx.fillRect(0, 12, w, 2.5);
    ctx.fillStyle = '#141A36';
    ctx.fillRect(0, 36, w, 2.5);
  },
};

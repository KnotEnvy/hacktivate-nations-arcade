// Every craft in the war, painted once: lit from the upper left, dark edged,
// panelled. Enemies point down and wear warm paint; the player is cold ivory.
import type { BossKind, EnemyKind, FoeShot, Shot } from '../sim/types';
import {
  dab,
  disc,
  hull,
  makeLayer,
  poly,
  type Layer,
  type Point,
} from './layer';

type Ctx = CanvasRenderingContext2D;

const INK = '#120d14';

interface Paint {
  light: string;
  mid: string;
  dark: string;
}

const RUST: Paint = { light: '#e58a5c', mid: '#b4492f', dark: '#5c1f1c' };
const OLIVE: Paint = { light: '#b9bd7c', mid: '#727a42', dark: '#343a22' };
const GUN: Paint = { light: '#9aa0ae', mid: '#585e6e', dark: '#262a35' };
const BONE: Paint = { light: '#f1e6c8', mid: '#bfae88', dark: '#6b5c45' };
const PLUM: Paint = { light: '#b9789f', mid: '#76385f', dark: '#371a34' };
const IVORY: Paint = { light: '#f6f7f2', mid: '#a9bccb', dark: '#4a6076' };
const STEEL: Paint = { light: '#8fb6d6', mid: '#3f6d99', dark: '#1d3552' };

/** A painted plate: gradient body, dark rim, lit upper edge. */
function plate(ctx: Ctx, points: Point[], paint: Paint, rim = 2): void {
  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);
  const g = ctx.createLinearGradient(
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs) * 0.6,
    Math.max(...ys)
  );
  g.addColorStop(0, paint.light);
  g.addColorStop(0.42, paint.mid);
  g.addColorStop(1, paint.dark);
  ctx.lineJoin = 'round';
  poly(ctx, points);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = rim;
  ctx.stroke();
}

function seam(ctx: Ctx, points: Point[], alpha = 0.5): void {
  ctx.strokeStyle = `rgba(10, 8, 14, ${alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function rivets(ctx: Ctx, points: Point[]): void {
  for (const [x, y] of points) {
    disc(ctx, x, y, 1.1, 'rgba(12, 8, 14, 0.7)');
    disc(ctx, x - 0.4, y - 0.5, 0.6, 'rgba(255, 244, 220, 0.55)');
  }
}

function glass(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  const g = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  g.addColorStop(0, '#dffcff');
  g.addColorStop(0.4, '#4fc3d9');
  g.addColorStop(1, '#0e3550');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function lamp(ctx: Ctx, x: number, y: number, r: number, rgb: string): void {
  dab(ctx, x, y, r * 2.8, rgb, 0.75);
  disc(ctx, x, y, r, `rgb(${rgb})`);
  disc(ctx, x - r * 0.3, y - r * 0.3, r * 0.4, '#fff');
}

/** Sprite of half-extent (hw, hh), painted around the origin. */
function sprite(
  hw: number,
  hh: number,
  paint: (ctx: Ctx) => void
): Layer | null {
  return makeLayer(hw * 2, hh * 2, ctx => {
    ctx.translate(hw, hh);
    paint(ctx);
  });
}

function paintPlayer(ctx: Ctx): void {
  // wings
  for (const s of [-1, 1]) {
    plate(
      ctx,
      [
        [s * 7, -8],
        [s * 31, 12],
        [s * 30, 22],
        [s * 8, 17],
      ],
      STEEL
    );
    seam(ctx, [
      [s * 11, 1],
      [s * 25, 16],
    ]);
    plate(
      ctx,
      [
        [s * 27, 2],
        [s * 32, 4],
        [s * 32, 24],
        [s * 27, 24],
      ],
      GUN,
      1.5
    );
    // engine pod
    plate(
      ctx,
      [
        [s * 7, 4],
        [s * 15, 6],
        [s * 15, 27],
        [s * 8, 28],
      ],
      IVORY,
      1.5
    );
    disc(ctx, s * 11.3, 28, 3, '#0d1726');
    plate(
      ctx,
      [
        [s * 20, 12],
        [s * 26, 15],
        [s * 26, 19],
        [s * 20, 17],
      ],
      { light: '#5ce0ea', mid: '#1b93b8', dark: '#0d4a68' },
      0.8
    );
  }
  plate(
    ctx,
    hull([
      [0, -33],
      [5, -22],
      [9, -6],
      [9, 18],
      [5, 27],
    ]),
    IVORY
  );
  seam(ctx, [
    [0, -30],
    [0, -16],
  ]);
  seam(ctx, [
    [-8, 8],
    [8, 8],
  ]);
  glass(ctx, 0, -8, 4.6, 9);
  rivets(ctx, [
    [-6, 13],
    [6, 13],
    [-6, 21],
    [6, 21],
    [-20, 14],
    [20, 14],
  ]);
}

function paintEscort(ctx: Ctx): void {
  for (const s of [-1, 1]) {
    plate(
      ctx,
      [
        [s * 3, -3],
        [s * 13, 7],
        [s * 12, 11],
        [s * 3, 8],
      ],
      STEEL,
      1.2
    );
  }
  plate(
    ctx,
    hull([
      [0, -13],
      [4, -3],
      [4, 9],
    ]),
    IVORY,
    1.4
  );
  glass(ctx, 0, -2, 2, 3.6);
}

const ENEMY_ART: Record<
  Exclude<EnemyKind, 'turret'>,
  { hw: number; hh: number; paint: (ctx: Ctx) => void }
> = {
  basic: {
    hw: 22,
    hh: 22,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 4, -6],
            [s * 18, -15],
            [s * 16, 4],
            [s * 12, 17],
            [s * 9, 3],
            [s * 4, 5],
          ],
          RUST
        );
      }
      plate(
        ctx,
        hull([
          [0, 14],
          [7, 2],
          [5, -13],
        ]),
        RUST
      );
      seam(ctx, [
        [0, -12],
        [0, -2],
      ]);
      lamp(ctx, 0, 3, 2.6, '255, 226, 140');
    },
  },
  sine: {
    hw: 26,
    hh: 26,
    paint: ctx => {
      plate(
        ctx,
        [
          [-21, -6],
          [21, -6],
          [15, 4],
          [-15, 4],
        ],
        OLIVE
      );
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 11, -21],
            [s * 19, -15],
            [s * 17, 12],
            [s * 13, 21],
            [s * 10, 8],
          ],
          OLIVE
        );
        lamp(ctx, s * 14, 9, 1.8, '190, 255, 150');
      }
      plate(
        ctx,
        hull([
          [0, 11],
          [7, 1],
          [4, -12],
        ]),
        BONE
      );
      glass(ctx, 0, 1, 3.4, 4);
    },
  },
  shooter: {
    hw: 30,
    hh: 30,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 8, -18],
            [s * 26, -12],
            [s * 27, 6],
            [s * 17, 14],
            [s * 8, 8],
          ],
          GUN
        );
        plate(
          ctx,
          [
            [s * 19, -2],
            [s * 24, -1],
            [s * 23, 24],
            [s * 20, 24],
          ],
          GUN,
          1.5
        );
        plate(
          ctx,
          [
            [s * 12, -13],
            [s * 24, -9],
            [s * 24, -4],
            [s * 12, -7],
          ],
          RUST,
          0.8
        );
        rivets(ctx, [
          [s * 13, 2],
          [s * 22, 4],
        ]);
      }
      plate(
        ctx,
        hull([
          [0, 20],
          [10, 8],
          [11, -16],
          [6, -23],
        ]),
        GUN
      );
      disc(ctx, 0, -1, 9, '#2a2330');
      lamp(ctx, 0, -1, 4.4, '255, 96, 110');
      plate(
        ctx,
        [
          [-2, 6],
          [2, 6],
          [2, 25],
          [-2, 25],
        ],
        GUN,
        1.2
      );
    },
  },
  diver: {
    hw: 20,
    hh: 30,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 4, -18],
            [s * 16, -26],
            [s * 13, -8],
            [s * 5, -1],
          ],
          RUST
        );
      }
      plate(
        ctx,
        hull([
          [0, 28],
          [5, 8],
          [7, -12],
          [3, -24],
        ]),
        BONE
      );
      plate(
        ctx,
        hull([
          [0, 27],
          [3, 14],
        ]),
        RUST,
        1
      );
      seam(ctx, [
        [-6, -4],
        [6, -4],
      ]);
      lamp(ctx, 0, -10, 2.6, '255, 120, 90');
    },
  },
  spinner: {
    hw: 30,
    hh: 30,
    paint: ctx => {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        plate(
          ctx,
          [
            [8, -8],
            [27, -9],
            [22, 2],
            [10, 6],
          ],
          PLUM,
          1.6
        );
        ctx.restore();
      }
      disc(ctx, 0, 0, 15, INK);
      const g = ctx.createRadialGradient(-5, -5, 1, 0, 0, 14);
      g.addColorStop(0, BONE.light);
      g.addColorStop(1, PLUM.dark);
      disc(ctx, 0, 0, 13, g);
      rivets(ctx, [
        [-8, -6],
        [8, -6],
        [0, 10],
      ]);
      lamp(ctx, 0, 0, 4, '255, 130, 215');
    },
  },
  tanker: {
    hw: 42,
    hh: 38,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 18, -28],
            [s * 36, -20],
            [s * 38, 12],
            [s * 28, 22],
            [s * 18, 18],
          ],
          GUN,
          2.4
        );
        plate(
          ctx,
          [
            [s * 26, 8],
            [s * 33, 8],
            [s * 32, 34],
            [s * 27, 34],
          ],
          GUN,
          1.6
        );
        rivets(ctx, [
          [s * 24, -20],
          [s * 33, -12],
          [s * 33, 2],
          [s * 24, 12],
        ]);
      }
      plate(
        ctx,
        hull([
          [0, 30],
          [16, 24],
          [22, -14],
          [13, -32],
        ]),
        RUST,
        2.4
      );
      // bow armour with hazard bars
      plate(
        ctx,
        hull([
          [0, 30],
          [16, 23],
          [17, 13],
          [0, 18],
        ]),
        BONE,
        1.4
      );
      for (const x of [-10, 0, 10]) {
        plate(
          ctx,
          [
            [x - 2, 18],
            [x + 2, 18],
            [x - 1, 26],
            [x - 5, 25],
          ],
          GUN,
          0.6
        );
      }
      seam(ctx, [
        [-20, -6],
        [20, -6],
      ]);
      seam(ctx, [
        [0, -30],
        [0, -8],
      ]);
      lamp(ctx, 0, 3, 5, '255, 150, 90');
      lamp(ctx, -9, -20, 2, '255, 220, 130');
      lamp(ctx, 9, -20, 2, '255, 220, 130');
    },
  },
  freighter: {
    hw: 44,
    hh: 30,
    paint: ctx => {
      plate(
        ctx,
        [
          [-38, -8],
          [-28, -16],
          [30, -16],
          [40, -4],
          [40, 6],
          [28, 16],
          [-30, 16],
          [-38, 8],
        ],
        GUN
      );
      for (const x of [-22, 0, 22]) {
        plate(
          ctx,
          [
            [x - 9, -13],
            [x + 9, -13],
            [x + 9, 13],
            [x - 9, 13],
          ],
          BONE,
          1.4
        );
        lamp(ctx, x, 0, 4.6, '110, 240, 210');
        seam(ctx, [
          [x - 9, -6],
          [x + 9, -6],
        ]);
      }
    },
  },
  mine: {
    hw: 22,
    hh: 22,
    paint: ctx => {
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        plate(
          ctx,
          [
            [7, -3],
            [19, 0],
            [7, 3],
          ],
          GUN,
          1.2
        );
        ctx.restore();
      }
      const g = ctx.createRadialGradient(-4, -4, 1, 0, 0, 12);
      g.addColorStop(0, GUN.light);
      g.addColorStop(1, GUN.dark);
      disc(ctx, 0, 0, 11, INK);
      disc(ctx, 0, 0, 10, g);
      lamp(ctx, 0, 0, 3, '255, 80, 90');
    },
  },
  drone: {
    hw: 18,
    hh: 18,
    paint: ctx => {
      plate(
        ctx,
        [
          [0, 13],
          [-13, -6],
          [-4, -4],
          [0, -11],
          [4, -4],
          [13, -6],
        ],
        PLUM,
        1.6
      );
      lamp(ctx, 0, 1, 2.6, '255, 190, 110');
    },
  },
};

function paintTurretBase(ctx: Ctx): void {
  disc(ctx, 0, 0, 20, INK);
  const g = ctx.createRadialGradient(-7, -7, 2, 0, 0, 19);
  g.addColorStop(0, GUN.light);
  g.addColorStop(1, GUN.dark);
  disc(ctx, 0, 0, 18, g);
  rivets(
    ctx,
    [0, 1, 2, 3, 4, 5].map(
      i => [Math.cos(i) * 14.5, Math.sin(i) * 14.5] as Point
    )
  );
}

function paintTurretGun(ctx: Ctx): void {
  for (const s of [-1, 1]) {
    plate(
      ctx,
      [
        [s * 2, 4],
        [s * 7, 4],
        [s * 6, 27],
        [s * 3, 27],
      ],
      GUN,
      1.3
    );
  }
  plate(
    ctx,
    [
      [-10, -8],
      [10, -8],
      [11, 6],
      [5, 11],
      [-5, 11],
      [-11, 6],
    ],
    RUST
  );
  lamp(ctx, 0, 0, 3, '255, 120, 110');
}

const BOSS_ART: Record<
  BossKind,
  { hw: number; hh: number; paint: (ctx: Ctx) => void }
> = {
  ironclad: {
    hw: 160,
    hh: 96,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 40, -52],
            [s * 140, -26],
            [s * 148, 18],
            [s * 118, 48],
            [s * 56, 36],
          ],
          GUN,
          3
        );
        plate(
          ctx,
          [
            [s * 70, -66],
            [s * 96, -58],
            [s * 98, -38],
            [s * 70, -44],
          ],
          RUST
        );
        disc(ctx, s * 108, 16, 34, INK);
        disc(ctx, s * 108, 16, 31, '#2b2f3b');
        seam(ctx, [
          [s * 56, -40],
          [s * 70, 34],
        ]);
        seam(ctx, [
          [s * 70, -4],
          [s * 146, 10],
        ]);
        rivets(
          ctx,
          [0, 1, 2, 3, 4, 5, 6].map(
            i => [s * (52 + i * 13), -42 + i * 4.4] as Point
          )
        );
        plate(
          ctx,
          [
            [s * 28, -88],
            [s * 46, -84],
            [s * 48, -50],
            [s * 30, -54],
          ],
          GUN,
          2
        );
        lamp(ctx, s * 38, -84, 4, '255, 150, 80');
      }
      plate(
        ctx,
        hull([
          [0, 92],
          [26, 72],
          [62, 24],
          [66, -34],
          [34, -70],
        ]),
        RUST,
        3
      );
      plate(
        ctx,
        hull([
          [0, 80],
          [20, 62],
          [26, 40],
          [0, 52],
        ]),
        BONE,
        2
      );
      plate(
        ctx,
        hull([
          [24, -62],
          [30, -44],
        ]),
        BONE,
        2
      );
      seam(ctx, [
        [-62, -8],
        [-48, -8],
      ]);
      seam(ctx, [
        [48, -8],
        [62, -8],
      ]);
      disc(ctx, 0, 6, 50, INK);
      disc(ctx, 0, 6, 46, '#352530');
    },
  },
  queen: {
    hw: 160,
    hh: 100,
    paint: ctx => {
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 30, -70],
            [s * 92, -84],
            [s * 138, -40],
            [s * 122, 14],
            [s * 80, 6],
            [s * 52, 40],
          ],
          OLIVE,
          3
        );
        // claw arms
        plate(
          ctx,
          [
            [s * 74, -10],
            [s * 126, 18],
            [s * 118, 46],
            [s * 100, 30],
            [s * 70, 16],
          ],
          GUN,
          2.4
        );
        for (let i = 0; i < 3; i++) {
          lamp(ctx, s * (66 + i * 22), -62 + i * 12, 3, '190, 255, 140');
        }
        seam(ctx, [
          [s * 52, -66],
          [s * 80, -2],
        ]);
      }
      plate(
        ctx,
        hull([
          [0, 76],
          [42, 62],
          [72, 6],
          [56, -60],
          [20, -88],
        ]),
        GUN,
        3
      );
      plate(
        ctx,
        hull([
          [0, -84],
          [22, -70],
          [14, -46],
          [0, -52],
        ]),
        OLIVE,
        2
      );
      for (const y of [44, 56]) {
        seam(
          ctx,
          [
            [-40, y],
            [40, y],
          ],
          0.9
        );
      }
      rivets(
        ctx,
        [-44, -26, 26, 44].map(x => [x, -40] as Point)
      );
      disc(ctx, 0, 4, 54, INK);
      disc(ctx, 0, 4, 50, '#2c3020');
    },
  },
  stormwhale: {
    hw: 66,
    hh: 66,
    paint: ctx => {
      const sea: Paint = { light: '#a7d6d4', mid: '#3f7f8c', dark: '#16323f' };
      for (const s of [-1, 1]) {
        plate(
          ctx,
          [
            [s * 24, -30],
            [s * 62, -48],
            [s * 50, -12],
            [s * 34, 4],
          ],
          sea
        );
        plate(
          ctx,
          [
            [s * 16, 30],
            [s * 30, 60],
            [s * 6, 46],
          ],
          BONE,
          1.6
        );
      }
      plate(
        ctx,
        hull([
          [0, 52],
          [30, 34],
          [44, -4],
          [28, -44],
        ]),
        sea,
        3
      );
      seam(ctx, [
        [-36, -16],
        [0, 6],
        [36, -16],
      ]);
      seam(ctx, [
        [-28, -34],
        [0, -16],
        [28, -34],
      ]);
      for (const s of [-1, 1]) lamp(ctx, s * 24, 22, 5, '255, 214, 120');
    },
  },
  gatekeeper: {
    hw: 72,
    hh: 72,
    paint: ctx => {
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        plate(
          ctx,
          [
            [42, -16],
            [68, -6],
            [68, 6],
            [42, 16],
          ],
          i % 2 ? GUN : PLUM,
          2
        );
        ctx.restore();
      }
      disc(ctx, 0, 0, 50, INK);
      const g = ctx.createRadialGradient(-16, -16, 4, 0, 0, 48);
      g.addColorStop(0, '#d9c6c9');
      g.addColorStop(0.5, '#6b3346');
      g.addColorStop(1, '#2a0f1e');
      disc(ctx, 0, 0, 47, g);
      rivets(
        ctx,
        Array.from(
          { length: 12 },
          (_, i): Point => [Math.cos(i / 1.91) * 40, Math.sin(i / 1.91) * 40]
        )
      );
    },
  },
};

function paintBossCore(ctx: Ctx, rgb: string, r: number): void {
  dab(ctx, 0, 0, r * 1.5, rgb, 0.55);
  disc(ctx, 0, 0, r * 0.72, INK);
  const g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 1, 0, 0, r * 0.66);
  g.addColorStop(0, '#fff8e8');
  g.addColorStop(0.35, `rgb(${rgb})`);
  g.addColorStop(1, '#2a0c18');
  disc(ctx, 0, 0, r * 0.64, g);
  disc(ctx, 0, 0, r * 0.2, '#1a0710');
}

const CORE_RGB: Record<BossKind, string> = {
  ironclad: '255, 106, 80',
  queen: '150, 232, 96',
  stormwhale: '110, 200, 255',
  gatekeeper: '255, 72, 140',
};

function paintClaw(ctx: Ctx): void {
  for (const s of [-1, 1]) {
    plate(
      ctx,
      [
        [s * 6, -12],
        [s * 28, -6],
        [s * 24, 18],
        [s * 8, 30],
        [s * 13, 10],
        [s * 4, 4],
      ],
      OLIVE,
      2.4
    );
  }
  disc(ctx, 0, -4, 15, INK);
  disc(ctx, 0, -4, 13, '#586044');
  lamp(ctx, 0, -4, 5, '190, 255, 130');
}

function paintNode(ctx: Ctx): void {
  plate(
    ctx,
    [
      [0, -26],
      [23, 0],
      [0, 26],
      [-23, 0],
    ],
    PLUM,
    2.4
  );
  disc(ctx, 0, 0, 12, INK);
  lamp(ctx, 0, 0, 7, '255, 96, 160');
}

function paintSegment(ctx: Ctx): void {
  const sea: Paint = { light: '#8fc4c6', mid: '#35707d', dark: '#122b37' };
  for (const s of [-1, 1]) {
    plate(
      ctx,
      [
        [s * 18, -10],
        [s * 42, -18],
        [s * 24, 8],
      ],
      BONE,
      1.4
    );
  }
  plate(
    ctx,
    hull([
      [0, 26],
      [24, 12],
      [22, -18],
      [0, -26],
    ]),
    sea,
    2.4
  );
  lamp(ctx, 0, 0, 4, '110, 200, 255');
}

/**
 * Hostile fire: a white-hot heart in a coloured skin, cut out of the sky by a
 * black rim. Nothing else in the picture is built that way.
 */
function paintFoeShot(ctx: Ctx, style: FoeShot['style']): void {
  if (style === 'dart') {
    // points along +x
    dab(ctx, 0, 0, 15, '255, 120, 30', 0.75);
    for (const [rx, ry, color] of [
      [11.6, 6, '#120206'],
      [10, 4.6, '#ff6a14'],
      [7.4, 3.1, '#ffffff'],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0.4, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  const r = style === 'heavy' ? 10 : 6.6;
  dab(ctx, 0, 0, r * 2.2, '255, 40, 160', 0.75);
  disc(ctx, 0, 0, r + 0.6, '#120209');
  disc(ctx, 0, 0, r - 1, '#ff2f9e');
  disc(ctx, 0, 0, r * 0.66, '#ffffff');
}

function paintShot(ctx: Ctx, kind: Shot['kind']): void {
  if (kind === 'missile') {
    dab(ctx, -9, 0, 8, '90, 230, 255', 0.8);
    poly(ctx, [
      [8, 0],
      [3, -3.2],
      [-6, -3.2],
      [-9, -5],
      [-7, 0],
      [-9, 5],
      [-6, 3.2],
      [3, 3.2],
    ]);
    ctx.fillStyle = '#eef6f4';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }
  const long = kind === 'lance' ? 24 : kind === 'escort' ? 8 : 13;
  const wide = kind === 'lance' ? 4.6 : kind === 'escort' ? 2.4 : 3.2;
  dab(ctx, 0, 0, long, '80, 220, 255', 0.45);
  ctx.fillStyle = kind === 'lance' ? '#7ef5e4' : '#8fe6ff';
  ctx.beginPath();
  ctx.ellipse(0, 0, long, wide, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(long * 0.25, 0, long * 0.55, wide * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
}

export interface SpriteSheet {
  player: Layer | null;
  escort: Layer | null;
  enemy: Record<EnemyKind, Layer | null>;
  turretGun: Layer | null;
  boss: Record<BossKind, Layer | null>;
  core: Record<BossKind, Layer | null>;
  claw: Layer | null;
  node: Layer | null;
  segment: Layer | null;
  foe: Record<FoeShot['style'], Layer | null>;
  shot: Record<Shot['kind'], Layer | null>;
}

export function paintSprites(): SpriteSheet {
  const enemy = (kind: Exclude<EnemyKind, 'turret'>) => {
    const art = ENEMY_ART[kind];
    return sprite(art.hw, art.hh, art.paint);
  };
  const boss = (kind: BossKind) => {
    const art = BOSS_ART[kind];
    return sprite(art.hw, art.hh, art.paint);
  };
  const core = (kind: BossKind) =>
    sprite(72, 72, ctx => paintBossCore(ctx, CORE_RGB[kind], 46));
  const foe = (style: FoeShot['style']) =>
    sprite(22, 22, ctx => paintFoeShot(ctx, style));
  const shot = (kind: Shot['kind']) =>
    sprite(26, 14, ctx => paintShot(ctx, kind));
  return {
    player: sprite(36, 36, paintPlayer),
    escort: sprite(22, 22, ctx => {
      ctx.scale(1.4, 1.4);
      paintEscort(ctx);
    }),
    enemy: {
      basic: enemy('basic'),
      sine: enemy('sine'),
      shooter: enemy('shooter'),
      diver: enemy('diver'),
      spinner: enemy('spinner'),
      tanker: enemy('tanker'),
      freighter: enemy('freighter'),
      mine: enemy('mine'),
      drone: enemy('drone'),
      turret: sprite(22, 22, paintTurretBase),
    },
    turretGun: sprite(30, 30, paintTurretGun),
    boss: {
      ironclad: boss('ironclad'),
      queen: boss('queen'),
      stormwhale: boss('stormwhale'),
      gatekeeper: boss('gatekeeper'),
    },
    core: {
      ironclad: core('ironclad'),
      queen: core('queen'),
      stormwhale: core('stormwhale'),
      gatekeeper: core('gatekeeper'),
    },
    claw: sprite(32, 34, paintClaw),
    node: sprite(28, 30, paintNode),
    segment: sprite(46, 30, paintSegment),
    foe: { orb: foe('orb'), dart: foe('dart'), heavy: foe('heavy') },
    shot: {
      bolt: shot('bolt'),
      lance: shot('lance'),
      missile: shot('missile'),
      escort: shot('escort'),
    },
  };
}

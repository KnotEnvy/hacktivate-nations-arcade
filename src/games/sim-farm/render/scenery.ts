// The whole valley for one season, painted once and kept: sky, hills, village,
// river, farmyard and whatever the player and the town have built.

import {
  blend,
  blobPath,
  brushLine,
  dab,
  darken,
  lighten,
  makeLayer,
  paintBlob,
  paintPoly,
  paper,
  rng,
  roughRectPath,
  wash,
  type Ctx,
  type Layer,
} from './brush';
import {
  barn,
  barrels,
  coop,
  fence,
  house,
  well,
  workshop,
} from './buildings';
import { fieldRect, WORKSHOP_X, WORKSHOP_Y, type Rect } from './layout';
import { PALETTES, type Palette } from './palette';
import type { Offset, Stage } from './stage';
import { bush, pine, tree, tuft } from './trees';

export interface SceneSpec {
  season: number;
  /** 1 to 3: cottages and bunting arrive as the valley wakes. */
  year: number;
  land: number;
  house: number;
  coop: number;
  byre: number;
  well: number;
  barrel: number;
  mill: number;
  kitchen: number;
  dairy: number;
  press: number;
  loom: number;
  bridge: boolean;
  bakery: boolean;
  school: boolean;
  windmill: boolean;
  lanterns: boolean;
  fair: boolean;
  granary: boolean;
  clinic: boolean;
  banquet: boolean;
}

export const sceneKey = (spec: SceneSpec): string =>
  Object.values(spec).map(Number).join('.');

/** Where live smoke and sails go, matching the painted buildings. */
export const SMOKE = {
  house: [
    [94, 116],
    [92, 108],
    [100, 86],
  ],
  bakery: [352, 108],
  kitchen: [310, 108],
} as const;
export const SAILS = { x: 560, y: 104 } as const;

function sky(ctx: Ctx, p: Palette, season: number): void {
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = blend(p.skyTop, p.skyLow, i / (bands - 1));
    ctx.fillRect(0, (i * 150) / bands, 800, 150 / bands + 1);
  }
  const r = rng(7 + season);
  // Long wet strokes so the bands melt into one another.
  for (let i = 0; i < 260; i++) {
    const y = r() * 150;
    dab(
      ctx,
      r() * 800,
      y,
      40 + r() * 90,
      5 + r() * 7,
      (r() - 0.5) * 0.12,
      blend(p.skyTop, p.skyLow, y / 150 + (r() - 0.5) * 0.3),
      0.5
    );
  }
  const sunX = season === 3 ? 620 : 560;
  const sunY = season === 1 ? 92 : 100;
  for (let i = 3; i > 0; i--) {
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = p.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 14 + i * 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  paintBlob(ctx, sunX, sunY, 17, 17, p.sun, 3, { wobble: 0.04, rim: null });
  const clouds: Array<[number, number, number]> = [
    [180, 88, 1],
    [420, 74, 0.8],
    [700, 66, 1.1],
    [40, 62, 0.7],
  ];
  clouds.forEach(([x, y, s], i) => {
    for (const [dx, dy, rx, ry] of [
      [-28, 4, 26, 12],
      [0, -4, 30, 17],
      [30, 3, 28, 12],
    ]) {
      paintBlob(ctx, x + dx * s, y + dy * s, rx * s, ry * s, p.cloud, 20 + i + dx, {
        rim: null,
        light: '#ffffff',
        shade: blend(p.cloud, p.skyTop, 0.3),
      });
    }
  });
}

function ridge(
  ctx: Ctx,
  points: Array<[number, number]>,
  color: string,
  seed: number,
  bottom = 190
): void {
  paintPoly(
    ctx,
    [...points, [810, bottom], [-10, bottom]],
    color,
    seed,
    { jitter: 1.5, size: 18, dabs: 190, rim: null }
  );
}

function mountains(ctx: Ctx, p: Palette): void {
  ridge(
    ctx,
    [
      [-10, 130],
      [70, 100],
      [130, 122],
      [215, 80],
      [300, 128],
      [370, 108],
      [445, 76],
      [520, 120],
      [600, 100],
      [672, 118],
      [735, 82],
      [810, 122],
    ],
    p.far,
    201
  );
  for (const [x, y, w] of [
    [215, 80, 34],
    [445, 76, 36],
    [735, 82, 32],
    [70, 100, 22],
  ]) {
    paintPoly(
      ctx,
      [
        [x, y - 1],
        [x + w * 0.62, y + w * 0.46],
        [x + w * 0.25, y + w * 0.4],
        [x, y + w * 0.66],
        [x - w * 0.22, y + w * 0.38],
        [x - w * 0.64, y + w * 0.5],
      ],
      p.farCap,
      210 + x,
      { jitter: 1, rim: null }
    );
  }
}

function village(ctx: Ctx, p: Palette, spec: SceneSpec): void {
  const houses: Array<[number, number, number, string]> = [
    [246, 134, 17, '#b4503c'],
    [272, 140, 21, '#8a5a6a'],
    [300, 132, 15, '#c1743c'],
    [352, 138, 22, '#b4503c'],
    [384, 133, 16, '#56788a'],
    [468, 137, 19, '#b4503c'],
  ];
  if (spec.year >= 2) {
    houses.push([176, 140, 17, '#56788a'], [522, 141, 18, '#c1743c']);
  }
  if (spec.year >= 3) {
    houses.push([146, 133, 15, '#b4503c'], [630, 139, 19, '#8a5a6a']);
  }
  // The church tower that marks the middle of town.
  paintPoly(ctx, [[322, 108], [336, 108], [336, 144], [322, 144]], '#e9d9b8', 230);
  paintPoly(ctx, [[319, 110], [329, 88], [339, 110]], '#6d5a72', 231);
  ctx.fillStyle = '#6d5a72';
  ctx.fillRect(327, 115, 4, 7);
  houses.forEach(([x, y, w, roof], i) => {
    paintPoly(
      ctx,
      [
        [x, y],
        [x + w, y],
        [x + w, y + 13],
        [x, y + 13],
      ],
      '#f1e1bd',
      240 + i,
      { jitter: 0.4 }
    );
    paintPoly(
      ctx,
      [
        [x - 3, y + 1],
        [x + w / 2, y - 11],
        [x + w + 3, y + 1],
      ],
      p.snow ? '#eef2f8' : roof,
      250 + i,
      { jitter: 0.4 }
    );
    ctx.fillStyle = p.snow ? '#ffd77a' : '#8a6a52';
    ctx.fillRect(x + 3, y + 4, 4, 5);
    if (w > 16) ctx.fillRect(x + w - 8, y + 4, 4, 5);
  });
  if (spec.bakery) {
    // Rosa's bakery: a striped awning and a fat chimney.
    paintPoly(ctx, [[348, 112], [356, 112], [356, 130], [348, 130]], '#a45a44', 260);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#fff1d6' : '#c8463c';
      ctx.fillRect(350 + i * 5, 141, 5, 5);
    }
  }
  if (spec.school) {
    brushLine(ctx, 392, 134, 392, 104, 2, '#5b4638');
    paintPoly(ctx, [[393, 105], [414, 110], [393, 117]], '#e0563f', 261, {
      jitter: 0.5,
    });
  }
  if (spec.fair) {
    for (const [x, c] of [
      [436, '#e0563f'],
      [452, '#f2b23c'],
    ] as const) {
      paintPoly(ctx, [[x, 140], [x + 8, 127], [x + 16, 140]], c, 262 + x);
    }
  }
  // Windmill on the far rise: broken until the town mends it.
  const x = SAILS.x;
  paintPoly(
    ctx,
    [
      [x - 13, 152],
      [x - 8, 100],
      [x + 8, 100],
      [x + 13, 152],
    ],
    '#e8dcc0',
    270
  );
  paintBlob(ctx, x, 100, 11, 9, p.snow ? '#eef2f8' : '#8a4a3c', 271);
  ctx.fillStyle = '#6d5040';
  ctx.fillRect(x - 3, 134, 6, 12);
  if (!spec.windmill) {
    brushLine(ctx, x, 104, x - 22, 124, 2.4, '#7a5a44');
    brushLine(ctx, x, 104, x + 10, 86, 2.4, '#7a5a44');
  }
  if (spec.granary) {
    paintPoly(ctx, [[596, 126], [624, 126], [624, 152], [596, 152]], '#c9a25a', 272);
    paintPoly(ctx, [[592, 128], [610, 110], [628, 128]], '#7a4a36', 273);
  }
  if (spec.clinic) {
    paintPoly(ctx, [[492, 132], [514, 132], [514, 151], [492, 151]], '#f7f1e0', 274);
    paintPoly(ctx, [[488, 134], [503, 118], [518, 134]], '#4f8a5a', 275);
    // A green sprig over the door.
    brushLine(ctx, 503, 149, 503, 137, 2.4, '#3f7d46', 0);
    dab(ctx, 499, 141, 7, 4, 0.5, '#57a05c');
    dab(ctx, 507, 138, 7, 4, -0.5, '#57a05c');
  }
  if (spec.banquet) {
    // Long tables under a white cloth, laden.
    paintPoly(ctx, [[196, 144], [240, 142], [242, 152], [198, 154]], '#fff4dc', 276);
    for (let i = 0; i < 6; i++) {
      dab(ctx, 201 + i * 7, 142 - (i % 2), 5, 4, 0, ['#e0563f', '#f2b23c', '#8fbf4a'][i % 3]);
    }
    brushLine(ctx, 202, 153, 202, 160, 2, '#7a5432', 0);
    brushLine(ctx, 236, 152, 236, 159, 2, '#7a5432', 0);
  }
  if (spec.year >= 2) bunting(ctx, 146, spec.year >= 3 ? 520 : 320);
}

function bunting(ctx: Ctx, from: number, to: number): void {
  const colours = ['#e0563f', '#f2b23c', '#7cc4ea', '#8fbf4a'];
  brushLine(ctx, from, 127, to, 127, 1, '#5b4638', 4);
  for (let x = from + 8, i = 0; x < to - 6; x += 13, i++) {
    const sag = Math.sin(((x - from) / (to - from)) * Math.PI) * 4;
    ctx.fillStyle = colours[i % colours.length];
    ctx.beginPath();
    ctx.moveTo(x - 4, 127 + sag);
    ctx.lineTo(x + 4, 127 + sag);
    ctx.lineTo(x, 135 + sag);
    ctx.closePath();
    ctx.fill();
  }
}

function hills(ctx: Ctx, p: Palette, season: number): void {
  ridge(
    ctx,
    [
      [-10, 134],
      [90, 118],
      [190, 142],
      [300, 144],
      [420, 140],
      [520, 146],
      [640, 122],
      [730, 136],
      [810, 118],
    ],
    p.hill,
    301
  );
  // Patchwork fields on the slopes.
  const patches: Array<Array<[number, number]>> = [
    [[30, 140], [92, 126], [118, 148], [52, 164]],
    [[120, 146], [182, 146], [196, 170], [126, 168]],
    [[500, 152], [566, 150], [578, 170], [506, 172]],
    [[652, 130], [712, 140], [700, 164], [640, 158]],
    [[716, 142], [794, 124], [802, 156], [712, 168]],
  ];
  patches.forEach((points, i) => {
    paintPoly(ctx, points, p.patch[i % p.patch.length], 320 + i, {
      jitter: 1.5,
      rim: null,
    });
    ctx.save();
    ctx.globalAlpha = 0.3;
    for (let k = 1; k < 4; k++) {
      const t = k / 4;
      brushLine(
        ctx,
        points[0][0] + (points[1][0] - points[0][0]) * t,
        points[0][1] + (points[1][1] - points[0][1]) * t,
        points[3][0] + (points[2][0] - points[3][0]) * t,
        points[3][1] + (points[2][1] - points[3][1]) * t,
        1.6,
        darken(p.patch[i % p.patch.length], 0.3)
      );
    }
    ctx.restore();
  });
  const r = rng(330);
  const clumps = [150, 168, 204, 222, 430, 446, 530, 548, 668, 690];
  clumps.forEach((x, i) => {
    const y = 140 + r() * 14;
    if (season === 3 || i % 4 === 0) pine(ctx, x, y + 6, 8, p, 340 + i);
    else {
      paintBlob(ctx, x, y - 2, 9, 10, p.crowns[i % p.crowns.length], 340 + i, {
        rim: null,
      });
    }
  });
}

function river(ctx: Ctx, p: Palette, spec: SceneSpec): void {
  const pts: Array<[number, number]> = [
    [-10, 160],
    [120, 152],
    [240, 158],
    [360, 154],
    [430, 160],
    [520, 156],
    [640, 164],
    [810, 152],
  ];
  const under: Array<[number, number]> = pts
    .map(([x, y]): [number, number] => [x, y + 10])
    .reverse();
  paintPoly(ctx, [...pts, ...under], p.water, 350, {
    jitter: 1,
    light: p.waterLight,
    rim: null,
    angle: 0,
  });
  const r = rng(351);
  for (let i = 0; i < 36; i++) {
    dab(ctx, r() * 800, 158 + r() * 7, 10 + r() * 14, 1.4, 0, '#ffffff', 0.5);
  }
  // The stone bridge.
  const bx = 424;
  if (spec.bridge) {
    paintPoly(
      ctx,
      [
        [bx - 30, 170],
        [bx - 24, 152],
        [bx, 146],
        [bx + 24, 152],
        [bx + 30, 170],
        [bx + 14, 170],
        [bx + 8, 160],
        [bx - 8, 160],
        [bx - 14, 170],
      ],
      '#c3b6a2',
      360
    );
    brushLine(ctx, bx - 26, 150, bx + 26, 150, 2.4, '#8f8272', 0);
  } else {
    paintPoly(ctx, [[bx - 30, 170], [bx - 24, 152], [bx - 9, 149], [bx - 12, 170]], '#a89c8a', 361);
    paintPoly(ctx, [[bx + 30, 170], [bx + 24, 152], [bx + 12, 150], [bx + 15, 170]], '#a89c8a', 362);
    paintBlob(ctx, bx + 2, 166, 6, 3, '#8f8272', 363);
    paintBlob(ctx, bx - 5, 168, 4, 3, '#8f8272', 364);
  }
}

function meadow(ctx: Ctx, p: Palette, season: number, bottom = 600): void {
  // A longer meadow gets its share of grass and litter.
  const area = (bottom - 176) / 424;
  paintPoly(
    ctx,
    [
      [-10, 176],
      [140, 170],
      [320, 174],
      [500, 170],
      [660, 176],
      [810, 170],
      [810, bottom + 10],
      [-10, bottom + 10],
    ],
    p.meadow,
    400,
    {
      jitter: 2,
      size: 22,
      dabs: Math.round(620 * area),
      light: p.meadowLight,
      shade: p.meadowDark,
      alpha: 0.4,
      rim: null,
    }
  );
  const r = rng(410 + season);
  for (let i = 0; i < 300 * area; i++) {
    const x = r() * 800;
    const y = 182 + r() * (bottom - 280);
    tuft(ctx, x, y, 4 + r() * 4, season === 3 ? p.grass : r() < 0.5 ? p.grass : p.meadowLight, i);
  }
  // Season's litter: blossom, daisies, fallen leaves, drifts.
  const count = area * (season === 1 ? 110 : season === 3 ? 70 : 190);
  for (let i = 0; i < count; i++) {
    const x = r() * 800;
    const y = 184 + r() * (bottom - 284);
    const c = p.speck[i % p.speck.length];
    if (season === 2) {
      dab(ctx, x, y, 6, 3.4, r() * 3, c, 0.85);
    } else if (season === 3) {
      dab(ctx, x, y, 10 + r() * 24, 4 + r() * 5, -0.1, '#ffffff', 0.65);
    } else {
      dab(ctx, x, y, 3.4, 3.4, 0, c, 0.9);
      dab(ctx, x, y, 1.4, 1.4, 0, '#e0a52c');
    }
  }
}

function paths(ctx: Ctx, p: Palette): void {
  const trail = (pts: Array<[number, number]>, width: number) => {
    const r = rng(430 + pts[0][0]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 7);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        dab(
          ctx,
          x0 + (x1 - x0) * t + (r() - 0.5) * 5,
          y0 + (y1 - y0) * t + (r() - 0.5) * 5,
          width * (0.8 + r() * 0.5),
          width * 0.62,
          (r() - 0.5) * 0.4,
          r() < 0.3 ? lighten(p.path, 0.2) : p.path,
          0.85
        );
      }
    }
  };
  trail(
    [
      [82, 204],
      [112, 220],
      [128, 300],
      [130, 420],
      [156, 494],
      [400, 500],
    ],
    15
  );
  trail(
    [
      [724, 206],
      [672, 218],
      [668, 300],
      [666, 440],
      [640, 494],
      [400, 500],
    ],
    14
  );
}

/** The fenced, stone-edged ground the player owns, and what lies fallow. */
function fieldGround(ctx: Ctx, p: Palette, field: Rect): void {
  const r = rng(450);
  const { x, y, w, h } = field;
  // A worn earth apron around the beds.
  roughRectPath(ctx, x - 7, y - 7, w + 14, h + 14, r, 3);
  wash(ctx, blend(p.meadow, p.path, p.snow ? 0.15 : 0.42), {
    box: [x - 7, y - 7, w + 14, h + 14],
    seed: 451,
    size: 16,
    rim: 'rgba(80,55,35,0.35)',
  });
  // Edging stones.
  const stone = p.snow ? '#e9eef5' : '#cbbfa8';
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 16);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      paintBlob(
        ctx,
        x0 + (x1 - x0) * t + (r() - 0.5) * 3,
        y0 + (y1 - y0) * t + (r() - 0.5) * 3,
        4 + r() * 3,
        3 + r() * 2,
        stone,
        460 + i
      );
    }
  };
  edge(x - 6, y - 6, x + w + 6, y - 6);
  edge(x - 6, y + h + 6, x + w + 6, y + h + 6);
  edge(x - 6, y - 6, x - 6, y + h + 6);
  edge(x + w + 6, y - 6, x + w + 6, y + h + 6);
}

function hedge(ctx: Ctx, p: Palette, season: number, spec: SceneSpec): void {
  const built = (x: number) =>
    (spec.mill && Math.abs(x - WORKSHOP_X.mill) < 46) ||
    (spec.kitchen && Math.abs(x - WORKSHOP_X.kitchen) < 46) ||
    (spec.dairy && Math.abs(x - WORKSHOP_X.dairy) < 46) ||
    (spec.press && Math.abs(x - WORKSHOP_X.press) < 46) ||
    (spec.loom && Math.abs(x - WORKSHOP_X.loom) < 46);
  for (let x = 146, i = 0; x <= 656; x += 24, i++) {
    if (!built(x)) bush(ctx, x, 170 + (i % 3) * 2, 9 + (i % 2) * 2, season, p, 480 + i);
  }
}

function pond(ctx: Ctx, p: Palette, season: number): void {
  const x = 66;
  const y = 456;
  paintBlob(ctx, x, y + 2, 62, 33, blend(p.meadowDark, '#6b5a3a', 0.4), 500, {
    wobble: 0.1,
  });
  blobPath(ctx, x, y, 54, 27, rng(501), 0.1);
  wash(ctx, season === 3 ? '#bcd6e6' : p.water, {
    box: [x - 54, y - 27, 108, 54],
    seed: 502,
    light: p.waterLight,
    angle: 0,
    size: 16,
  });
  if (season === 3) {
    brushLine(ctx, x - 26, y - 8, x + 4, y + 6, 1.2, '#ffffff');
    brushLine(ctx, x + 4, y + 6, x + 28, y - 2, 1.2, '#ffffff');
  } else {
    for (const [dx, dy] of [
      [-22, 6],
      [12, -9],
      [24, 9],
    ]) {
      paintBlob(ctx, x + dx, y + dy, 9, 5, season === 2 ? '#a58a3a' : '#5f9a4a', 510 + dx);
    }
    if (season === 0 || season === 1) dab(ctx, x + 12, y - 12, 6, 6, 0, '#f6b8c8');
  }
  for (const [dx, h] of [
    [-50, 26],
    [-44, 34],
    [-38, 22],
    [42, 30],
    [50, 24],
  ]) {
    brushLine(ctx, x + dx, y + 8, x + dx + 3, y + 8 - h, 2, season === 3 ? '#a89878' : '#6c8a3c', 3);
    dab(ctx, x + dx + 3, y + 6 - h, 4, 11, 0.1, '#7a4a2a');
  }
}

function yard(ctx: Ctx, p: Palette, spec: SceneSpec): void {
  const season = spec.season;
  // Trees that frame the picture.
  tree(ctx, 14, 210, 20, season, p, 601);
  tree(ctx, 138, 182, 17, season, p, 604);
  tree(ctx, 660, 188, 16, season, p, 605);
  pine(ctx, 796, 216, 22, p, 606);
  house(ctx, spec.house, p, season === 3);
  barn(ctx, spec.byre > 0, p, season === 3);
  well(ctx, spec.well, p);
  if (spec.barrel) barrels(ctx, p);
  coop(ctx, spec.coop > 0, p);
  hiveStand(ctx);
  // Pasture.
  paintBlob(ctx, 734, 408, 60, 80, blend(p.meadow, p.meadowDark, 0.45), 610, {
    wobble: 0.08,
    rim: null,
  });
  fence(ctx, 676, 326, 796, 322, p, 611);
  fence(ctx, 676, 326, 674, 488, p, 612);
  fence(ctx, 674, 490, 798, 494, p, 613);
  paintPoly(ctx, [[752, 474], [790, 474], [784, 488], [758, 488]], '#8a5a3c', 614);
  dab(ctx, 771, 474, 34, 7, 0, p.snow ? '#e3ebf4' : '#d9b95a');
  pond(ctx, p, season);
  if (spec.lanterns) lanterns(ctx, 178);
}

function hiveStand(ctx: Ctx): void {
  brushLine(ctx, 10, 344, 122, 344, 5, '#8a6240');
  brushLine(ctx, 18, 344, 18, 354, 4, '#8a6240');
  brushLine(ctx, 114, 344, 114, 354, 4, '#8a6240');
}

/** The lantern feast's string, hung from `y`. */
function lanterns(ctx: Ctx, y: number): void {
  brushLine(ctx, 126, y, 400, y + 8, 1.2, '#4a3426', 0);
  brushLine(ctx, 400, y + 8, 672, y, 1.2, '#4a3426', 0);
  for (let i = 0; i < 13; i++) {
    const x = 140 + i * 43;
    const at = y + 8 + Math.sin(i * 1.9) * 2;
    dab(ctx, x, at, 18, 18, 0, '#ffd77a', 0.35);
    paintBlob(ctx, x, at, 5, 7, i % 2 ? '#e0563f' : '#f2b23c', 620 + i);
  }
}

function workshops(ctx: Ctx, p: Palette, spec: SceneSpec): void {
  for (const kind of ['mill', 'kitchen', 'dairy', 'press', 'loom'] as const) {
    if (spec[kind]) workshop(ctx, kind, WORKSHOP_X[kind], WORKSHOP_Y, p);
  }
}

/** Draw something where its part of the valley has moved to. */
function moved(ctx: Ctx, by: Offset, draw: () => void): void {
  ctx.save();
  ctx.translate(by.x, by.y);
  draw();
  ctx.restore();
}

/** The stock's paddock on a tall screen: long and low, trough at the end. */
function paddock(ctx: Ctx, p: Palette, r: Rect): void {
  const { x, y, w, h } = r;
  paintBlob(
    ctx,
    x + w / 2,
    y + h * 0.58,
    w / 2 - 6,
    h * 0.42,
    blend(p.meadow, p.meadowDark, 0.45),
    610,
    { wobble: 0.08, rim: null }
  );
  fence(ctx, x + 4, y + 8, x + w - 4, y + 4, p, 611);
  fence(ctx, x + 4, y + 8, x + 2, y + h - 8, p, 612);
  fence(ctx, x + w - 4, y + 4, x + w - 2, y + h - 8, p, 613);
  const tx = x + w - 48;
  const ty = y + h - 22;
  paintPoly(
    ctx,
    [[tx, ty], [tx + 38, ty], [tx + 32, ty + 14], [tx + 6, ty + 14]],
    '#8a5a3c',
    614
  );
  dab(ctx, tx + 19, ty, 34, 7, 0, p.snow ? '#e3ebf4' : '#d9b95a');
}

/** The valley and yard painted for an upright phone, as `stage` has them. */
/** The sun's colour in spring, summer, autumn and winter. */
const SUN = ['255,236,170', '255,208,112', '255,176,96', '206,228,255'] as const;

/**
 * A low sun from the top right: a glow, a few long shafts across the valley
 * and a little shade at the edges to gather the eye.
 */
function sunlight(ctx: Ctx, season: number, h: number, top: number): void {
  const sun = SUN[season];
  const x = 690;
  const y = top + 30;
  const glow = ctx.createRadialGradient(x, y, 20, x, y, 520);
  glow.addColorStop(0, `rgba(${sun},0.42)`);
  glow.addColorStop(0.45, `rgba(${sun},0.16)`);
  glow.addColorStop(1, `rgba(${sun},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 800, h);
  ctx.fillStyle = `rgba(${sun},0.07)`;
  for (const [from, to, wide] of [
    [-40, 300, 90],
    [120, 620, 130],
    [330, 900, 70],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 40);
    ctx.lineTo(x + 20, y - 40);
    ctx.lineTo(from + wide, y + to * 0.9);
    ctx.lineTo(from - wide, y + to * 0.9);
    ctx.fill();
  }
  const shade = ctx.createRadialGradient(400, h * 0.46, 260, 400, h * 0.5, Math.max(520, h * 0.66));
  shade.addColorStop(0, 'rgba(40,26,44,0)');
  shade.addColorStop(1, 'rgba(40,26,44,0.26)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 800, h);
}

function tallScene(spec: SceneSpec, stage: Stage, scale: number): Layer {
  const layer = makeLayer(800, stage.h, scale);
  const { ctx } = layer;
  const p = PALETTES[spec.season];
  const season = spec.season;
  const { shift, spots } = stage;
  ctx.fillStyle = p.skyTop;
  ctx.fillRect(0, 0, 800, shift.far.y + 2);
  moved(ctx, shift.far, () => {
    sky(ctx, p, season);
    mountains(ctx, p);
    hills(ctx, p, season);
    village(ctx, p, spec);
    river(ctx, p, spec);
    meadow(ctx, p, season, stage.h - shift.far.y);
    hedge(ctx, p, season, { ...spec, mill: 0, kitchen: 0, dairy: 0, press: 0, loom: 0 });
  });
  for (const kind of ['mill', 'kitchen', 'dairy', 'press', 'loom'] as const) {
    const at = stage.shops[kind];
    if (spec[kind]) workshop(ctx, kind, at.x, at.y, p);
  }
  tree(ctx, 138, spots.house.y + 70, 17, season, p, 604);
  tree(ctx, 664, spots.barn.y + 82, 16, season, p, 605);
  moved(ctx, shift.house, () => house(ctx, spec.house, p, season === 3));
  moved(ctx, shift.barn, () => barn(ctx, spec.byre > 0, p, season === 3));
  moved(ctx, shift.well, () => well(ctx, spec.well, p));
  if (spec.barrel) moved(ctx, shift.well, () => barrels(ctx, p));
  paddock(ctx, p, stage.paddock);
  moved(ctx, shift.coop, () => coop(ctx, spec.coop > 0, p));
  moved(ctx, shift.hives, () => hiveStand(ctx));
  moved(ctx, shift.pond, () => pond(ctx, p, season));
  if (spec.lanterns) lanterns(ctx, spots.house.y - 2);
  // The way from the yard to the beds, and the beds themselves.
  fieldGround(ctx, p, stage.field);
  sunlight(ctx, season, stage.h, shift.far.y);
  paper(ctx, 0, 0, 800, stage.h, 0.75);
  return layer;
}

/** `stage` and `scale` are for a tall screen; the 4:3 picture is fixed. */
export function paintScene(
  spec: SceneSpec,
  stage?: Stage,
  scale = 1
): Layer {
  if (stage?.tall) return tallScene(spec, stage, scale);
  const layer = makeLayer(800, 600, 2);
  const { ctx } = layer;
  const p = PALETTES[spec.season];
  sky(ctx, p, spec.season);
  mountains(ctx, p);
  hills(ctx, p, spec.season);
  village(ctx, p, spec);
  river(ctx, p, spec);
  meadow(ctx, p, spec.season);
  paths(ctx, p);
  hedge(ctx, p, spec.season, spec);
  workshops(ctx, p, spec);
  yard(ctx, p, spec);
  fieldGround(ctx, p, fieldRect(spec.land));
  sunlight(ctx, spec.season, 600, 0);
  paper(ctx, 0, 0, 800, 600, 0.75);
  return layer;
}

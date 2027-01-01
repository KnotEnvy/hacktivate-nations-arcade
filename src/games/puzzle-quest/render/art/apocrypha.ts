// Chapter IV: the pages that were scorched and bound in anyway, and the three
// who go in after them.

import { INK, BONE, GOLD, GOLD_LIGHT, LAPIS, MALACHITE, VERMILION } from '../theme';
import { wing } from './bestiary';
import {
  blob,
  curve,
  disc,
  dots,
  eye,
  flame,
  flourish,
  limb,
  oval,
  poly,
  scales,
  type Ctx,
  type Mood,
  type Painter,
} from './kit';

function blemmye(c: Ctx, mood: Mood) {
  const skin = '#cf9668';
  const swing = mood === 'attack' ? 1 : 0;
  limb(c, [[62, 140], [54, 170], [38, 172]], skin, 16);
  limb(c, [[102, 140], [110, 170], [96, 172]], skin, 16);
  // The club.
  limb(c, [[122, 112], swing ? [40, 30] : [146, 56]], '#6b3a18', 8);
  blob(c, swing ? [[14, 22], [34, 8], [52, 22], [46, 40], [24, 42]] : [[132, 30], [152, 22], [164, 44], [150, 64], [136, 56]], '#6b3a18');
  dots(c, swing ? [[28, 20], [40, 30], [26, 34]] : [[146, 34], [154, 46], [142, 48]], '#c9c4bc', 3);
  // All torso.
  blob(c, [[46, 70], [80, 56], [116, 70], [124, 114], [108, 146], [56, 146], [40, 114]], skin);
  eye(c, 62, 86, 11, mood, -1);
  eye(c, 100, 86, 11, mood, -1);
  curve(c, [[48, 70], [62, 66], [76, 74]], '#5b2a12', 4);
  curve(c, [[86, 74], [100, 66], [114, 70]], '#5b2a12', 4);
  blob(c, [[76, 92], [86, 92], [90, 106], [81, 110], [72, 106]], '#b97a58', 1.4);
  const gape = mood === 'attack' ? 16 : mood === 'hurt' ? 5 : 9;
  blob(c, [[56, 116], [81, 120 - gape * 0.2], [106, 116], [96, 118 + gape], [66, 118 + gape]], '#5a1420');
  for (const x of [64, 74, 86, 96]) poly(c, [[x, 119], [x + 3, 125], [x + 6, 119]], BONE, 1);
  poly(c, [[52, 136], [112, 136], [118, 154], [100, 150], [82, 160], [64, 150], [46, 154]], LAPIS);
  poly(c, [[52, 134], [112, 134], [112, 141], [52, 141]], GOLD, 1.3);
  limb(c, [[114, 98], [128, 116], [122, 112]], skin, 13);
  limb(c, [[48, 98], [30, 120]], skin, 13);
  disc(c, 30, 122, 24, VERMILION);
  disc(c, 30, 122, 17, GOLD, 1.3);
  poly(c, [[30, 108], [35, 122], [30, 136], [25, 122]], INK, 0);
  poly(c, [[16, 122], [30, 117], [44, 122], [30, 127]], INK, 0);
  flourish(c, [[104, 72], [116, 92], [116, 116]]);
}

function grotesque(c: Ctx, mood: Mood) {
  const stone = '#8f8a80';
  const dark = '#6a655e';
  wing(c, [96, 98], [[92, 34], [122, 24], [150, 42], [156, 80], [144, 108]], dark, INK);
  // Carved ledge.
  poly(c, [[20, 154], [146, 154], [138, 176], [30, 176]], '#b4ab9a');
  curve(c, [[26, 162], [140, 162]], INK, 1.2);
  for (let x = 38; x < 136; x += 20) disc(c, x, 169, 3.5, '#8f8a80', 1);
  blob(c, [[70, 90], [110, 92], [134, 126], [128, 156], [92, 150], [66, 124]], stone);
  limb(c, [[112, 126], [136, 140], [118, 154]], stone, 15);
  limb(c, [[72, 112], [50, 134], [54, 154]], stone, 12);
  limb(c, [[94, 118], [82, 144], [86, 154]], stone, 12);
  for (const x of [54, 86, 118]) {
    for (const t of [-8, 0, 8]) curve(c, [[x, 152], [x + t - 2, 159]], INK, 2);
  }
  limb(c, [[56, 60], [42, 36], [52, 22]], dark, 8);
  limb(c, [[92, 60], [112, 38], [104, 22]], dark, 8);
  blob(c, [[40, 66], [56, 50], [90, 52], [100, 74], [90, 96], [62, 100], [42, 90]], stone);
  poly(c, [[88, 62], [114, 56], [96, 80]], stone);
  eye(c, 58, 70, 7, mood, -1, '#9a3412');
  eye(c, 80, 70, 7, mood, -1, '#9a3412');
  curve(c, [[46, 62], [58, 58], [68, 66], [80, 58], [92, 62]], INK, 2.4);
  // Gutter mouth.
  const open = mood === 'attack' ? 13 : 7;
  oval(c, 52, 87, 16, open, '#2a2420');
  for (const x of [42, 52, 62]) poly(c, [[x - 3, 87 - open + 2], [x, 87 - open + 9], [x + 3, 87 - open + 2]], BONE, 1);
  if (mood === 'attack') {
    blob(c, [[44, 92], [20, 104], [6, 140], [14, 164], [22, 142], [34, 112], [56, 96]], '#4f8fc0', 1.3);
    flourish(c, [[38, 100], [20, 122], [14, 150]], 2);
  }
  // Cracks and moss.
  curve(c, [[108, 96], [102, 110], [112, 118], [106, 130]], INK, 1.1);
  dots(c, [[96, 100], [120, 134], [76, 98], [124, 126], [66, 58]], '#5f7d3a', 3);
  flourish(c, [[58, 54], [74, 50], [88, 56]]);
}

function wraith(c: Ctx, mood: Mood) {
  const soot = '#1c1822';
  const glow = mood === 'hurt' ? '#ff9a6a' : '#ffe08a';
  blob(c, [[50, 60], [82, 26], [116, 52], [128, 108], [150, 150], [128, 146], [132, 172], [108, 156], [96, 178], [78, 154], [58, 172], [56, 148], [30, 158], [46, 118]], soot);
  blob(c, [[56, 62], [82, 38], [108, 58], [104, 92], [78, 104], [56, 92]], '#06040a', 0);
  for (const x of [68, 94]) {
    disc(c, x, 70, 9, 'rgba(255,220,120,0.28)', 0);
    if (mood === 'hurt') curve(c, [[x - 5, 67], [x + 2, 70], [x - 5, 73]], glow, 2.4);
    else oval(c, x, 70, 5.5, mood === 'attack' ? 2.6 : 4.5, glow, x < 80 ? 0.35 : -0.35, 0);
  }
  // Quill fingers reaching for your words.
  const reach = mood === 'attack' ? -18 : 0;
  limb(c, [[58, 106], [36, 112], [24 + reach, 96]], soot, 10);
  for (const [dx, dy] of [[-18, -14], [-20, 2], [-12, 14]] as const) {
    curve(c, [[24 + reach, 96], [24 + reach + dx, 96 + dy]], INK, 3);
    dots(c, [[24 + reach + dx, 96 + dy]], glow, 2);
  }
  limb(c, [[108, 104], [134, 96], [144, 74]], soot, 9);
  blob(c, [[136, 84], [140, 56], [156, 30], [156, 62], [146, 84]], BONE, 1.4);
  curve(c, [[142, 82], [154, 38]], INK, 1);
  for (const [x, y, r] of [[40, 172, 5], [118, 180, 4], [140, 164, 3], [22, 146, 3]] as const) disc(c, x, y, r, soot, 0);
  flourish(c, [[60, 56], [82, 34], [106, 54]], 1.6, 0.45);
  flourish(c, [[112, 80], [118, 112], [134, 138]], 1.4, 0.35);
}

function salamander(c: Ctx, mood: Mood) {
  const hide = '#e06a1f';
  for (const [x, y, h] of [[30, 172, 46], [56, 176, 70], [96, 176, 84], [130, 172, 62], [150, 170, 36]] as const) {
    flame(c, x, y, h * (mood === 'attack' ? 1.25 : 1), 6);
  }
  limb(c, [[104, 142], [136, 156], [148, 134], [134, 122]], hide, 12);
  limb(c, [[70, 128], [44, 148], [36, 164]], hide, 10);
  limb(c, [[104, 136], [112, 162], [128, 170]], hide, 10);
  limb(c, [[100, 146], [80, 132], [70, 106], [68, 86]], hide, 34);
  curve(c, [[92, 146], [70, 130], [60, 104], [58, 90]], '#f6c14a', 9);
  dots(c, [[86, 108], [94, 124], [82, 94], [104, 140]], INK, 3.4);
  blob(c, [[36, 66], [56, 46], [84, 50], [94, 72], [80, 90], [48, 92]], hide);
  const gape = mood === 'attack' ? 20 : mood === 'hurt' ? 4 : 12;
  blob(c, [[40, 76], [62, 80], [60, 82 + gape], [40, 78 + gape * 0.6]], '#5a1420');
  blob(c, [[34, 78 + gape * 0.8], [62, 82 + gape], [80, 86], [56, 96 + gape * 0.6]], hide);
  eye(c, 52, 62, 7.5, mood, -1, '#7a1408');
  eye(c, 76, 62, 6.5, mood, -1, '#7a1408');
  // A hymn sheet and the notes leaving it.
  limb(c, [[62, 118], [42, 116]], hide, 8);
  poly(c, [[10, 100], [40, 108], [36, 138], [6, 130]], BONE);
  for (let i = 0; i < 4; i++) curve(c, [[12, 108 + i * 6], [34, 114 + i * 6]], INK, 1);
  dots(c, [[18, 112], [26, 118], [20, 124]], INK, 2.4);
  for (const [x, y] of [[16, 62], [8, 40], [26, 28]] as const) {
    const lift = mood === 'attack' ? -8 : 0;
    oval(c, x, y + lift, 4.5, 3.5, INK, -0.4, 0);
    curve(c, [[x + 4, y + lift], [x + 5, y - 14 + lift], [x + 11, y - 9 + lift]], INK, 1.6);
  }
  poly(c, [[60, 48], [64, 26], [72, 46], [82, 30], [84, 54]], GOLD, 1.3);
}

function blotBeast(c: Ctx, mood: Mood) {
  const ink = '#100c16';
  // A page being eaten.
  poly(c, [[6, 132], [70, 124], [62, 144], [76, 150], [60, 164], [68, 176], [10, 174]], BONE);
  for (let y = 138; y < 170; y += 7) curve(c, [[14, y], [52, y - 3]], 'rgba(42,24,15,0.5)', 1);
  wing(c, [104, 90], [[84, 14], [118, 4], [150, 22], [164, 62], [156, 104]], '#241c30', '#6a5a80');
  wing(c, [70, 96], [[14, 34], [2, 62], [6, 92], [22, 112]], '#241c30', '#6a5a80');
  blob(c, [[46, 96], [82, 66], [124, 82], [142, 124], [164, 140], [138, 146], [150, 174], [118, 162], [100, 180], [80, 162], [52, 170], [62, 142], [38, 128]], ink);
  // Quill horns.
  for (const [x, y, tx, ty] of [[62, 56, 44, 6], [94, 52, 118, 10]] as const) {
    blob(c, [[x - 7, y], [tx - 8, ty + 18], [tx, ty], [tx + 6, ty + 20], [x + 7, y]], BONE, 1.4);
    curve(c, [[x, y], [tx, ty]], INK, 1.2);
  }
  blob(c, [[40, 70], [60, 46], [96, 44], [116, 70], [104, 104], [66, 112], [40, 96]], ink);
  const glow = mood === 'hurt' ? '#ff8a5a' : '#ffd34a';
  const eyes: Array<[number, number, number]> = [[58, 68, 9], [88, 66, 11], [104, 90, 5], [76, 48, 4.5], [124, 108, 6], [96, 130, 4]];
  for (const [x, y, r] of eyes) {
    if (mood === 'hurt') curve(c, [[x - r, y - r * 0.5], [x + r * 0.4, y], [x - r, y + r * 0.5]], glow, 2.2);
    else {
      oval(c, x, y, r, mood === 'attack' ? r * 0.55 : r * 0.8, glow, 0, 0);
      oval(c, x - r * 0.3, y, r * 0.22, r * 0.6, ink, 0, 0);
    }
  }
  const gape = mood === 'attack' ? 20 : 8;
  blob(c, [[40, 88], [62, 92], [84, 88], [78, 94 + gape], [62, 98 + gape], [46, 94 + gape]], '#7a1424');
  for (const x of [46, 56, 68, 76]) {
    poly(c, [[x, 90], [x + 3, 98], [x + 6, 90]], BONE, 1);
    poly(c, [[x + 2, 95 + gape], [x + 5, 87 + gape], [x + 8, 95 + gape]], BONE, 1);
  }
  for (const [x, y, r] of [[28, 120, 7], [20, 106, 4], [146, 160, 6], [40, 150, 5], [152, 120, 4]] as const) disc(c, x, y, r, ink, 0);
  flourish(c, [[56, 50], [80, 42], [104, 54]], 1.8, 0.4);
  dots(c, [[120, 90], [132, 112], [110, 150], [90, 160]], 'rgba(200,180,255,0.5)', 2);
}

/** A hooded or hatted bust, the shared build of the three heroes. */
function bust(c: Ctx, robe: string, trim: string) {
  blob(c, [[30, 176], [40, 122], [66, 104], [100, 106], [124, 126], [134, 176]], robe);
  curve(c, [[66, 108], [80, 140], [96, 110]], trim, 5);
  flourish(c, [[46, 128], [44, 150], [40, 170]]);
  flourish(c, [[112, 130], [118, 150], [122, 170]]);
}

function face(c: Ctx, x: number, y: number, mood: Mood) {
  oval(c, x, y, 21, 24, '#dfb08a');
  eye(c, x - 6, y - 3, 4.6, mood, 1);
  eye(c, x + 10, y - 3, 4.6, mood, 1);
  curve(c, [[x + 3, y - 1], [x + 7, y + 8], [x + 2, y + 9]], INK, 1.3);
  curve(c, mood === 'hurt' ? [[x - 5, y + 17], [x + 3, y + 14], [x + 11, y + 17]] : [[x - 5, y + 15], [x + 4, y + 17], [x + 11, y + 14]], '#8d2a20', 1.8);
}

function rubricator(c: Ctx, mood: Mood) {
  blob(c, [[42, 116], [40, 52], [80, 24], [120, 50], [122, 112], [82, 130]], '#8e2318');
  bust(c, VERMILION, GOLD);
  face(c, 82, 74, mood);
  blob(c, [[56, 70], [60, 44], [86, 36], [112, 52], [108, 74], [96, 52], [72, 52]], '#8e2318');
  // The red quill and the inkhorn.
  const up = mood === 'attack' ? -12 : 0;
  limb(c, [[108, 150], [128, 118 + up]], '#dfb08a', 8);
  blob(c, [[124, 122 + up], [128, 74 + up], [152, 32 + up], [152, 80 + up], [134, 118 + up]], VERMILION);
  curve(c, [[126, 126 + up], [150, 40 + up]], GOLD_LIGHT, 1.6);
  poly(c, [[44, 140], [62, 138], [56, 168]], '#3a2616');
  poly(c, [[42, 134], [64, 132], [62, 140], [44, 142]], GOLD, 1.3);
}

function glazier(c: Ctx, mood: Mood) {
  bust(c, LAPIS, BONE);
  blob(c, [[62, 130], [102, 130], [110, 176], [54, 176]], '#8a5f2c');
  face(c, 82, 76, mood);
  blob(c, [[56, 68], [62, 44], [90, 36], [110, 50], [106, 66], [84, 54]], '#5b3a1e');
  poly(c, [[52, 56], [112, 46], [108, 36], [56, 42]], '#2f4f8a');
  disc(c, 108, 42, 5, GOLD);
  blob(c, [[68, 94], [82, 104], [98, 92], [94, 108], [82, 114], [70, 106]], '#5b3a1e', 1.2);
  // A leaded pane held to the light.
  const up = mood === 'attack' ? -14 : 0;
  poly(c, [[112, 96 + up], [132, 78 + up], [152, 96 + up], [152, 146 + up], [112, 146 + up]], '#59a6ff', 4);
  poly(c, [[132, 90 + up], [144, 112 + up], [132, 134 + up], [120, 112 + up]], VERMILION, 2.4);
  for (const l of [[[132, 78], [132, 90]], [[112, 112], [120, 112]], [[144, 112], [152, 112]], [[132, 134], [132, 146]]] as const) {
    curve(c, l.map(([x, y]) => [x, y + up] as const), INK, 2.4);
  }
  flourish(c, [[118, 100 + up], [124, 90 + up], [130, 86 + up]], 2.4);
  disc(c, 113, 140 + up, 8, '#dfb08a');
  limb(c, [[52, 140], [34, 158]], '#dfb08a', 9);
  poly(c, [[20, 148], [38, 160], [32, 168], [14, 156]], '#c9c4bc', 1.4);
}

function apiarist(c: Ctx, mood: Mood) {
  bust(c, MALACHITE, GOLD);
  face(c, 82, 76, mood);
  blob(c, [[54, 70], [60, 50], [82, 44], [104, 50], [110, 70], [96, 56], [68, 56]], '#6b3a18');
  // Straw hat and veil.
  oval(c, 82, 50, 46, 11, '#d9a93a');
  blob(c, [[58, 48], [62, 24], [82, 16], [102, 24], [106, 48], [82, 52]], '#e8bd55');
  poly(c, [[60, 40], [104, 40], [105, 46], [59, 46]], VERMILION, 1.2);
  for (let x = 44; x <= 120; x += 13) curve(c, [[x, 56], [x + 2, 92]], 'rgba(42,24,15,0.28)', 0.9);
  curve(c, [[42, 92], [82, 104], [122, 92]], 'rgba(42,24,15,0.4)', 1);
  // Smoker and bees.
  poly(c, [[112, 132], [140, 132], [138, 168], [114, 168]], '#a9b0ba');
  poly(c, [[116, 132], [136, 132], [130, 114], [122, 114]], '#8b929c');
  limb(c, [[104, 148], [118, 150]], '#dfb08a', 9);
  for (const [x, y, r] of [[120, 104, 7], [112, 90, 5], [124, 82, 4]] as const) disc(c, x, y - (mood === 'attack' ? 10 : 0), r, 'rgba(220,214,200,0.8)', 0);
  for (const [x, y] of [[26, 74], [40, 112], [142, 66], [30, 40], [134, 98]] as const) {
    oval(c, x - 2, y - 6, 5, 3.4, 'rgba(230,240,255,0.9)', -0.5, 1);
    oval(c, x, y, 7, 5, '#f0b429');
    curve(c, [[x - 1, y - 5], [x - 1, y + 5]], INK, 2);
    curve(c, [[x + 3, y - 4], [x + 3, y + 4]], INK, 1.6);
  }
  scales(c, 62, 130, 4, 12, 7, GOLD_LIGHT);
}

export const APOCRYPHA: Record<string, Painter> = {
  blemmye,
  grotesque,
  wraith,
  salamander,
  blot: blotBeast,
  rubricator,
  glazier,
  apiarist,
};

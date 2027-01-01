// Chapter I: the beasts of the calendar margins. Each is painted facing left,
// into the board, in a 160 x 190 box with its feet near y = 172.

import { INK, BONE, GOLD, GOLD_LIGHT, LAPIS, VERMILION } from '../theme';
import {
  blob,
  curve,
  disc,
  dots,
  eye,
  flourish,
  limb,
  oval,
  poly,
  trace,
  type Ctx,
  type Mood,
  type Painter,
  type Pt,
} from './kit';

/** A coiled shell: nested whorls with penwork along each. */
function shell(c: Ctx, x: number, y: number, r: number, base: string, inner: string) {
  oval(c, x, y, r, r * 0.92, base, -0.2, 2.2);
  const whorls: Array<[number, number, number, string]> = [
    [x + r * 0.08, y + r * 0.08, r * 0.72, inner],
    [x + r * 0.14, y + r * 0.14, r * 0.48, base],
    [x + r * 0.18, y + r * 0.18, r * 0.27, inner],
    [x + r * 0.2, y + r * 0.2, r * 0.11, base],
  ];
  for (const [cx, cy, rr, fill] of whorls) oval(c, cx, cy, rr, rr * 0.92, fill, -0.2, 1.5);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.62 + i * 0.17);
    curve(c, [[x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.68], [x + Math.cos(a + 0.05) * r * 0.97, y + Math.sin(a + 0.05) * r * 0.89]], 'rgba(255,248,225,0.8)', 1.2);
  }
}

const eyeStalk = (c: Ctx, root: Pt, tip: Pt, skin: string, mood: Mood) => {
  limb(c, [root, [(root[0] + tip[0]) / 2 - 3, (root[1] + tip[1]) / 2], tip], skin, 4.5);
  disc(c, tip[0], tip[1], 6.5, skin);
  eye(c, tip[0] - 1, tip[1], 4.6, mood);
};

function snail(c: Ctx, mood: Mood) {
  const skin = '#9bae7e';
  // Lance behind, pennon flying.
  limb(c, [[8, mood === 'attack' ? 118 : 56], [96, 146]], '#8a5f2c', 3);
  poly(c, mood === 'attack' ? [[8, 118], [30, 114], [24, 132]] : [[10, 57], [40, 52], [30, 64], [38, 76], [18, 70]], VERMILION);
  blob(c, [[22, 168], [30, 150], [44, 140], [46, 108], [62, 106], [70, 140], [98, 150], [146, 160], [154, 170], [120, 174], [60, 174]], skin);
  shell(c, 103, 112, 47, '#c9862f', '#a63a22');
  eyeStalk(c, [50, 112], [32, 72], skin, mood);
  eyeStalk(c, [62, 112], [66, 70], skin, mood);
  // Knight's helm and plume.
  blob(c, [[40, 118], [41, 101], [56, 94], [70, 103], [69, 118], [55, 122]], '#a9b0ba');
  poly(c, [[40, 108], [68, 108], [68, 113], [40, 113]], INK, 0);
  blob(c, [[56, 95], [64, 78], [82, 74], [76, 84], [86, 88], [66, 94]], VERMILION);
  curve(c, [[30, 160], [46, 154], [60, 160]], 'rgba(42,24,15,0.5)', 1.2);
  flourish(c, [[52, 165], [90, 167], [130, 167]]);
  dots(c, [[50, 150], [56, 156], [82, 162], [112, 165]]);
}

function hare(c: Ctx, mood: Mood) {
  const fur = '#c8a678';
  // Ears.
  blob(c, [[86, 72], [84, 36], [92, 10], [101, 36], [99, 72]], fur);
  blob(c, [[91, 64], [89, 38], [93, 22], [96, 40], [95, 64]], '#d98a78', 0);
  blob(c, [[100, 76], [112, 46], [132, 28], [128, 56], [112, 82]], fur);
  // Haunches and body.
  blob(c, [[92, 108], [126, 122], [136, 152], [122, 172], [92, 170], [80, 140]], fur);
  blob(c, [[72, 104], [96, 98], [110, 122], [108, 156], [78, 160], [66, 130]], LAPIS);
  poly(c, [[80, 106], [98, 104], [92, 150], [82, 152]], GOLD, 1.4);
  dots(c, [[88, 116], [87, 128], [86, 140]], INK, 1.8);
  limb(c, [[96, 164], [68, 170]], fur, 8);
  limb(c, [[118, 168], [100, 174]], fur, 8);
  // Head.
  blob(c, [[66, 80], [80, 68], [102, 68], [110, 86], [98, 104], [76, 104], [62, 94]], fur);
  eye(c, 85, 80, 7, mood);
  disc(c, 64, 90, 3.2, '#8d4a3a', 1.2);
  curve(c, [[68, 92], [52, 88]], INK, 0.9);
  curve(c, [[69, 96], [54, 100]], INK, 0.9);
  // The long horn, bell to the left.
  const lift = mood === 'attack' ? -14 : 0;
  limb(c, [[70, 98], [46, 100 + lift * 0.4], [24, 94 + lift]], GOLD, 5);
  blob(c, [[30, 90 + lift], [10, 78 + lift], [6, 94 + lift], [12, 110 + lift], [30, 100 + lift]], GOLD);
  oval(c, 9, 94 + lift, 4, 15, '#7a4d12', 0.1);
  poly(c, [[40, 100 + lift * 0.5], [58, 100], [55, 118], [48, 112], [42, 120]], VERMILION, 1.4);
  limb(c, [[84, 112], [62, 106], [52, 102]], fur, 6);
  if (mood === 'attack') {
    for (const dy of [-12, 0, 12]) curve(c, [[2, 94 + lift + dy], [-6, 94 + lift + dy * 1.6]], INK, 2);
  }
  flourish(c, [[112, 134], [126, 148], [120, 164]]);
  flourish(c, [[74, 74], [90, 71], [102, 75]]);
}

function cat(c: Ctx, mood: Mood) {
  const fur = '#8d8578';
  const stripe = '#5b5248';
  limb(c, [[118, 164], [146, 156], [150, 124], [134, 100], [142, 86]], fur, 11);
  blob(c, [[72, 92], [108, 98], [128, 130], [130, 166], [108, 174], [60, 174], [54, 140], [60, 108]], fur);
  blob(c, [[64, 112], [82, 108], [88, 140], [80, 168], [66, 160], [60, 136]], BONE, 0);
  for (const y of [118, 132, 146]) curve(c, [[104, y - 6], [116, y], [128, y + 2]], stripe, 4);
  limb(c, [[70, 140], [66, 170]], fur, 11);
  limb(c, [[94, 144], [96, 170]], fur, 11);
  if (mood === 'attack') {
    limb(c, [[72, 126], [42, 116], [22, 100]], fur, 12);
    for (const d of [-7, 0, 7]) curve(c, [[20 + d * 0.4, 98 + d], [8 + d * 0.3, 90 + d]], INK, 1.8);
  }
  // Ruff and head.
  blob(c, [[48, 98], [58, 108], [72, 100], [84, 112], [96, 100], [106, 108], [108, 90], [80, 94]], VERMILION, 1.4);
  poly(c, [[52, 58], [54, 30], [72, 48]], fur);
  poly(c, [[88, 48], [108, 30], [106, 62]], fur);
  poly(c, [[56, 50], [57, 38], [66, 47]], '#d98a78', 0);
  poly(c, [[93, 48], [103, 39], [102, 55]], '#d98a78', 0);
  blob(c, [[46, 70], [58, 48], [82, 44], [104, 52], [112, 76], [96, 96], [66, 98], [50, 88]], fur);
  for (const x of [72, 80, 88]) curve(c, [[x, 47], [x - 1, 58]], stripe, 2.6);
  if (mood === 'hurt') {
    eye(c, 66, 70, 7, mood);
    eye(c, 92, 70, 7, mood);
  } else {
    for (const x of [66, 92]) {
      oval(c, x, 70, 9, 6.5, '#d8d24a');
      oval(c, x - 2, 70, 2, 5.6, INK, 0, 0);
      // Heavy, unimpressed lids.
      poly(c, [[x - 11, 62], [x + 11, 62], [x + 10, mood === 'attack' ? 66 : 69], [x - 10, mood === 'attack' ? 70 : 68]], fur, 1.4);
    }
  }
  poly(c, [[74, 80], [84, 80], [79, 86]], '#b4564a', 1.2);
  curve(c, [[70, 89], [79, 92], [79, 86], [79, 92], [90, 88]], INK, 1.5);
  for (const dy of [0, 6]) {
    curve(c, [[66, 84 + dy], [40, 80 + dy * 1.8]], INK, 0.9);
    curve(c, [[92, 84 + dy], [118, 80 + dy * 1.8]], INK, 0.9);
  }
  // A mouse that has seen better days, under one paw.
  oval(c, 44, 169, 13, 7, '#b9a892');
  disc(c, 35, 165, 4, '#d98a78', 1.2);
  curve(c, [[56, 170], [66, 176], [76, 173]], INK, 1.2);
  curve(c, [[37, 167], [40, 170], [37, 171]], INK, 1);
  flourish(c, [[112, 110], [124, 134], [122, 160]]);
}

function ape(c: Ctx, mood: Mood) {
  const fur = '#7a4f31';
  const face = '#d9ab80';
  limb(c, [[104, 140], [132, 154], [124, 172]], fur, 13);
  limb(c, [[86, 146], [62, 156], [72, 173]], fur, 13);
  blob(c, [[70, 92], [106, 90], [124, 118], [116, 152], [84, 156], [68, 128]], fur);
  // Bagpipe drones over the shoulder.
  for (const [x, y, len] of [[104, 40, 0], [118, 46, 0], [132, 56, 0]] as const) {
    limb(c, [[86 + len, 118], [x, y]], '#8a5f2c', 4);
    poly(c, [[x - 6, y + 2], [x - 2, y - 10], [x + 8, y - 6], [x + 5, y + 6]], GOLD, 1.3);
  }
  const puff = mood === 'attack' ? 6 : 0;
  blob(c, [[58 - puff, 112], [82, 100 - puff], [108 + puff, 112], [104, 140 + puff], [76, 148 + puff], [56 - puff, 134]], VERMILION);
  flourish(c, [[66, 112], [82, 106], [100, 114]]);
  curve(c, [[60, 130], [82, 136], [104, 128]], GOLD_LIGHT, 2);
  limb(c, [[58, 128], [40, 156]], '#8a5f2c', 5);
  limb(c, [[74, 104], [46, 118], [46, 138]], fur, 10);
  limb(c, [[108, 106], [96, 132], [62, 142]], fur, 10);
  disc(c, 46, 140, 6, face);
  disc(c, 60, 143, 6, face);
  // Head.
  disc(c, 104, 68, 11, face);
  disc(c, 104, 68, 5, '#b97a58', 0);
  blob(c, [[54, 60], [68, 44], [90, 46], [102, 66], [94, 90], [70, 96], [52, 82]], fur);
  blob(c, [[50, 68], [62, 56], [74, 62], [82, 56], [88, 70], [82, 88], [66, 94], [50, 84]], face);
  eye(c, 62, 68, 5.5, mood);
  eye(c, 78, 68, 5.5, mood);
  disc(c, 56, 78, 1.4, INK, 0);
  disc(c, 62, 78, 1.4, INK, 0);
  if (mood === 'hurt') oval(c, 62, 86, 5, 6, '#5a1f14');
  else {
    // Cheeks full of wind, lips on the blowpipe.
    limb(c, [[58, 86], [62, 108]], '#8a5f2c', 3);
    curve(c, [[52, 84], [62, 88], [74, 85]], INK, 1.6);
  }
  poly(c, [[70, 44], [92, 40], [86, 24], [80, 34], [72, 26]], LAPIS, 1.4);
  disc(c, 72, 24, 3.5, GOLD);
}

function prior(c: Ctx, mood: Mood) {
  const skin = '#a9b98a';
  blob(c, [[10, 172], [18, 150], [34, 138], [34, 96], [56, 90], [66, 136], [100, 148], [150, 158], [158, 172], [110, 178], [50, 178]], skin);
  // The shell is a chapter house: lancet windows round the whorl.
  shell(c, 106, 100, 54, '#7b5aa6', '#c9862f');
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.12 + i * 0.19);
    const x = 106 + Math.cos(a) * 45;
    const y = 100 + Math.sin(a) * 42;
    c.save();
    c.translate(x, y);
    c.rotate(a + Math.PI / 2);
    c.beginPath();
    trace(c, [[-4, 7], [-4, -2], [0, -8], [4, -2], [4, 7]], true);
    c.fillStyle = i % 2 ? '#8cc4ff' : '#ffd36b';
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();
  }
  poly(c, [[100, 36], [112, 36], [112, 46], [100, 46]], GOLD);
  poly(c, [[103, 22], [109, 22], [109, 36], [103, 36]], GOLD, 1.3);
  poly(c, [[97, 27], [115, 27], [115, 32], [97, 32]], GOLD, 1.3);
  eyeStalk(c, [38, 100], [20, 74], skin, mood);
  eyeStalk(c, [52, 100], [60, 72], skin, mood);
  // Mitre.
  blob(c, [[26, 96], [28, 72], [44, 46], [58, 72], [62, 96], [44, 102]], BONE);
  poly(c, [[41, 54], [47, 54], [49, 100], [40, 100]], GOLD, 1.3);
  poly(c, [[28, 88], [61, 88], [62, 96], [28, 96]], VERMILION, 1.3);
  // Crozier.
  limb(c, [[20, 174], [mood === 'attack' ? 4 : 12, 60]], GOLD, 4);
  curve(c, [[mood === 'attack' ? 4 : 12, 62], [6, 44], [18, 36], [30, 44], [24, 54], [18, 50]], INK, 7);
  curve(c, [[mood === 'attack' ? 4 : 12, 62], [6, 44], [18, 36], [30, 44], [24, 54], [18, 50]], GOLD, 4);
  // A stern, drooping mouth and episcopal jowls.
  curve(c, [[34, 126], [44, 121], [56, 127]], INK, 2);
  curve(c, [[36, 134], [46, 138], [56, 134]], 'rgba(42,24,15,0.6)', 1.3);
  poly(c, [[58, 150], [96, 156], [92, 176], [74, 168], [58, 174]], VERMILION);
  dots(c, [[70, 160], [80, 163], [86, 158]], GOLD_LIGHT, 2);
  flourish(c, [[40, 168], [90, 171], [140, 168]]);
}

export const MARGINS: Record<string, Painter> = { snail, hare, cat, ape, prior };

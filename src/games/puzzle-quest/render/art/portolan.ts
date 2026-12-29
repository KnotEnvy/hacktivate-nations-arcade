// Chapter III: what the chart-maker drew where the known sea ends.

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
  scales,
  type Ctx,
  type Mood,
  type Painter,
  type Pt,
} from './kit';

/** Stylised chart waves across the foot of the picture. */
function waves(c: Ctx, y: number) {
  blob(c, [[-4, y + 6], [18, y - 6], [32, y + 4], [52, y - 6], [66, y + 4], [86, y - 6], [100, y + 4], [120, y - 6], [134, y + 4], [154, y - 6], [166, y + 4], [164, y + 30], [-4, y + 30]], '#2f5d9e');
  for (let x = 8; x < 160; x += 34) flourish(c, [[x, y + 6], [x + 10, y], [x + 18, y + 5], [x + 14, y + 8]]);
  for (let x = 24; x < 160; x += 34) flourish(c, [[x - 8, y + 18], [x, y + 13], [x + 8, y + 18]], 1, 0.5);
}

function sciapod(c: Ctx, mood: Mood) {
  const skin = '#dba97c';
  const stomp = mood === 'attack' ? 34 : 0;
  oval(c, 84, 170, 56, 7, 'rgba(42,24,15,0.25)', 0, 0);
  // Reclining body.
  limb(c, [[96, 140], [132, 160], [152, 150]], skin, 9);
  blob(c, [[46, 126], [76, 112], [104, 128], [108, 156], [78, 168], [48, 160]], VERMILION);
  dots(c, [[64, 134], [78, 128], [92, 138], [72, 150], [90, 154]], GOLD_LIGHT, 2);
  limb(c, [[52, 134], [24, 150], [30, 168]], skin, 8);
  // The one great leg and foot, raised as a parasol.
  limb(c, [[96, 136], [122, 112], [112, 82], [92, 66 + stomp]], skin, 20);
  blob(c, [[20, 54 + stomp], [48, 34 + stomp], [104, 30 + stomp], [128, 48 + stomp], [112, 64 + stomp], [66, 66 + stomp], [30, 72 + stomp]], skin);
  for (const [x, y, r] of [[20, 58, 9], [20, 42, 7], [30, 33, 6], [42, 27, 5.5], [54, 25, 5]] as const) {
    disc(c, x, y + stomp, r, skin);
  }
  curve(c, [[50, 56 + stomp], [76, 46 + stomp], [108, 46 + stomp]], 'rgba(42,24,15,0.4)', 1.3);
  flourish(c, [[50, 38 + stomp], [82, 33 + stomp], [108, 37 + stomp]]);
  // Head, resting.
  disc(c, 46, 112, 22, skin);
  blob(c, [[26, 108], [30, 88], [52, 82], [70, 96], [66, 108], [46, 98]], '#7a4f31');
  eye(c, 38, 112, 5.5, mood);
  eye(c, 54, 112, 5.5, mood);
  curve(c, [[44, 114], [40, 122], [45, 122]], INK, 1.4);
  curve(c, mood === 'hurt' ? [[38, 130], [46, 127], [54, 130]] : [[36, 126], [46, 130], [54, 125]], INK, 1.6);
  poly(c, [[50, 84], [74, 70], [68, 92]], LAPIS, 1.4);
}

function siren(c: Ctx, mood: Mood) {
  const skin = '#e5bd97';
  const tail = '#2f8f86';
  const hair = '#d9a22a';
  waves(c, 160);
  limb(c, [[82, 118], [96, 146], [122, 156], [142, 138], [134, 114]], tail, 24);
  blob(c, [[134, 118], [120, 96], [138, 102], [152, 90], [150, 112], [140, 120]], tail);
  for (const [x, y] of [[86, 136], [100, 146], [114, 148]] as const) scales(c, x, y, 3, 9, 6);
  blob(c, [[72, 44], [104, 48], [118, 80], [108, 108], [126, 126], [96, 122], [92, 90]], hair);
  blob(c, [[68, 78], [92, 76], [96, 100], [90, 126], [72, 126], [66, 100]], skin);
  blob(c, [[66, 96], [80, 104], [94, 96], [90, 126], [72, 126]], LAPIS);
  curve(c, [[68, 100], [80, 107], [92, 100]], GOLD, 2);
  limb(c, [[90, 86], [110, 100], [96, 112]], skin, 7);
  // The mirror held up to the board.
  const reach = mood === 'attack' ? -14 : 0;
  limb(c, [[72, 86], [52, 100], [38 + reach, 84]], skin, 7);
  disc(c, 30 + reach, 66, 20, GOLD);
  disc(c, 30 + reach, 66, 14, mood === 'attack' ? '#fff4b8' : '#bfe4ff', 1.4);
  flourish(c, [[22 + reach, 64], [28 + reach, 56], [36 + reach, 56]], 2.4, 0.9);
  if (mood === 'attack') {
    for (const [x, y] of [[0, 44], [-4, 70], [4, 94]] as const) curve(c, [[30 + reach, 66], [x, y]], '#ffd34a', 2);
  }
  disc(c, 80, 60, 19, skin);
  blob(c, [[60, 56], [66, 36], [88, 34], [102, 52], [98, 66], [86, 48], [72, 46]], hair);
  eye(c, 72, 60, 5, mood);
  eye(c, 87, 60, 5, mood);
  curve(c, mood === 'hurt' ? [[72, 74], [78, 70], [84, 74]] : [[71, 71], [78, 74], [85, 70]], '#8d2a20', 2);
  poly(c, [[68, 36], [72, 26], [78, 34], [84, 24], [88, 36]], GOLD, 1.3);
}

function octopus(c: Ctx, mood: Mood) {
  const skin = '#54469a';
  const under = '#c59ad2';
  const arms: Pt[][] = [
    [[58, 110], [30, 124], [14, 152], [28, 166], [40, 152]],
    [[68, 116], [52, 148], [56, 172], [74, 168]],
    [[88, 118], [94, 150], [118, 170], [138, 158], [128, 148]],
    [[102, 112], [130, 122], [150, 112], [146, 92], [134, 100]],
    [[60, 100], [24, 98], mood === 'attack' ? [2, 62] : [10, 84], mood === 'attack' ? [18, 52] : [24, 74]],
  ];
  for (const arm of arms) {
    limb(c, arm, skin, 12);
    dots(c, arm.slice(1), under, 3);
  }
  blob(c, [[52, 68], [68, 34], [98, 30], [122, 56], [118, 100], [96, 122], [66, 120], [50, 98]], skin);
  for (const [x, y, r] of [[98, 48, 8], [110, 68, 5], [84, 40, 4]] as const) disc(c, x, y, r, '#7868c0', 0);
  eye(c, 68, 80, 13, mood, -1);
  eye(c, 100, 80, 11, mood, -1);
  if (mood === 'attack') {
    for (const [x, y, r] of [[20, 118, 10], [8, 132, 6], [30, 134, 5]] as const) disc(c, x, y, r, '#141118', 0);
  }
  oval(c, 78, 104, 8, mood === 'hurt' ? 3 : 6, '#2b1a4a');
  flourish(c, [[66, 46], [82, 36], [100, 38]], 2);
  // A quill it has borrowed.
  limb(c, [[128, 148], [152, 116]], BONE, 2);
  blob(c, [[146, 124], [142, 100], [158, 86], [160, 108]], BONE, 1.3);
}

function seabishop(c: Ctx, mood: Mood) {
  const skin = '#6f9e8a';
  waves(c, 156);
  blob(c, [[50, 92], [110, 92], [132, 160], [104, 168], [80, 156], [56, 168], [30, 160]], VERMILION);
  for (let y = 112; y < 156; y += 14) scales(c, 54, y, 6, 11, 7, GOLD_LIGHT);
  poly(c, [[72, 94], [88, 94], [92, 160], [68, 160]], GOLD);
  for (const y of [108, 126, 144]) poly(c, [[76, y], [80, y - 6], [84, y], [80, y + 6]], LAPIS, 1.2);
  limb(c, [[104, 104], [128, 122], [120, 136]], skin, 10);
  disc(c, 118, 137, 7, skin);
  // Staff with a fish-hook head.
  const tilt = mood === 'attack' ? -18 : 0;
  limb(c, [[40, 162], [30 + tilt, 46]], GOLD, 4);
  curve(c, [[30 + tilt, 46], [32 + tilt, 26], [46 + tilt, 28], [46 + tilt, 44], [38 + tilt, 40]], INK, 7);
  curve(c, [[30 + tilt, 46], [32 + tilt, 26], [46 + tilt, 28], [46 + tilt, 44], [38 + tilt, 40]], GOLD, 4);
  limb(c, [[56, 104], [38, 114]], skin, 10);
  disc(c, 36, 113, 7, skin);
  // Fish face under a mitre.
  poly(c, [[50, 70], [30, 60], [46, 86]], '#3f7a68');
  poly(c, [[110, 70], [130, 60], [114, 86]], '#3f7a68');
  blob(c, [[48, 58], [80, 50], [112, 58], [108, 88], [80, 104], [52, 88]], skin);
  eye(c, 66, 70, 9, mood, -1);
  eye(c, 96, 70, 9, mood, -1);
  const gape = mood === 'attack' ? 10 : mood === 'hurt' ? 6 : 3;
  oval(c, 80, 90, 14, gape, '#2a3a34');
  curve(c, [[66, 89], [80, 89 - gape], [94, 89]], '#d9ab80', 3);
  curve(c, [[58, 88], [50, 106]], skin, 3);
  curve(c, [[102, 88], [112, 104]], skin, 3);
  blob(c, [[54, 56], [58, 32], [80, 8], [102, 32], [106, 56], [80, 48]], BONE);
  poly(c, [[77, 14], [83, 14], [84, 49], [76, 49]], GOLD, 1.2);
  disc(c, 80, 30, 6, LAPIS, 1.4);
}

function leviathan(c: Ctx, mood: Mood) {
  const skin = '#1f6b78';
  const lit = '#57b0a6';
  // A compass rose behind, as on the chart.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 ? 26 : 44;
    poly(c, [[122, 46], [122 + Math.cos(a - 0.22) * 12, 46 + Math.sin(a - 0.22) * 12], [122 + Math.cos(a) * r, 46 + Math.sin(a) * r]], i % 2 ? GOLD : VERMILION, 1);
  }
  // Loops of body breaking the water.
  limb(c, [[124, 172], [132, 128], [150, 124], [158, 172]], skin, 18);
  limb(c, [[70, 174], [112, 134], [118, 96], [92, 74], [68, 78]], skin, 40);
  curve(c, [[66, 170], [100, 138], [104, 104], [84, 94], [64, 98]], '#d8c46a', 10);
  for (const [x, y] of [[106, 90], [118, 112], [110, 136]] as const) poly(c, [[x - 4, y - 8], [x + 26, y - 14], [x + 6, y + 8]], VERMILION, 1.4);
  const gape = mood === 'attack' ? 22 : mood === 'hurt' ? 2 : 10;
  blob(c, [[92, 52], [62, 40], [26, 52], [2, 76 - gape * 0.4], [10, 86 - gape * 0.4], [44, 84], [76, 88], [98, 76]], skin);
  poly(c, [[6, 86 - gape * 0.4], [46, 84], [76, 90], [50, 92 + gape * 0.4]], '#5a1420', 0);
  blob(c, [[80, 90], [46, 92 + gape], [14, 90 + gape], [18, 104 + gape], [52, 112 + gape * 0.7], [86, 102]], skin);
  for (let i = 0; i < 5; i++) {
    const x = 14 + i * 12;
    poly(c, [[x, 84 - gape * 0.4 + i], [x + 4, 94 - gape * 0.4 + i], [x + 8, 84 - gape * 0.4 + i]], BONE, 1);
    poly(c, [[x + 6, 93 + gape - i * 1.4], [x + 10, 83 + gape - i * 1.4], [x + 14, 92 + gape - i * 1.6]], BONE, 1);
  }
  eye(c, 60, 58, 10, mood, -1, '#b8860b');
  poly(c, [[66, 42], [92, 14], [84, 46]], GOLD);
  poly(c, [[82, 48], [116, 32], [96, 62]], GOLD);
  disc(c, 14, 68 - gape * 0.4, 3, INK, 0);
  curve(c, [[12, 66 - gape * 0.4], [0, 46], [14, 34]], lit, 3);
  flourish(c, [[40, 48], [66, 44], [88, 56]], 2);
  dots(c, [[92, 80], [100, 92], [96, 108], [84, 122]], lit, 3);
  waves(c, 158);
}

export const PORTOLAN: Record<string, Painter> = {
  sciapod,
  siren,
  octopus,
  seabishop,
  leviathan,
};

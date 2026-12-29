// Chapter II: creatures out of the bestiary.

import { INK, BONE, GOLD, GOLD_LIGHT, LAPIS, MALACHITE, VERMILION } from '../theme';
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
  type Pt,
} from './kit';

/** A bat or bird wing fanned from its shoulder. */
export function wing(c: Ctx, root: Pt, tips: readonly Pt[], skin: string, bone: string) {
  const [rx, ry] = root;
  const edge: Pt[] = [root];
  tips.forEach((tip, i) => {
    edge.push(tip);
    const next = tips[i + 1];
    if (next) {
      edge.push([
        (tip[0] + next[0]) / 2 + (rx - tip[0]) * 0.18,
        (tip[1] + next[1]) / 2 + (ry - tip[1]) * 0.18,
      ]);
    }
  });
  poly(c, edge, skin);
  for (const tip of tips) curve(c, [root, tip], bone, 2.2);
}

function ox(c: Ctx, mood: Mood) {
  const hide = '#8c3b22';
  const lit = mood === 'attack' ? 1.3 : 1;
  flame(c, 138, 112, 58 * lit, 14);
  flame(c, 150, 150, 40 * lit, 12);
  flame(c, 122, 92, 36 * lit, 8);
  for (const x of [76, 100, 122]) limb(c, [[x, 138], [x - 3, 168]], hide, 12);
  blob(c, [[50, 96], [82, 74], [122, 92], [140, 122], [132, 148], [88, 154], [58, 138]], hide);
  limb(c, [[60, 130], [52, 170]], hide, 13);
  for (const [x, y] of [[52, 171], [73, 169], [97, 169], [119, 169]] as const) {
    poly(c, [[x - 9, y], [x - 6, y - 8], [x + 6, y - 8], [x + 9, y]], '#2a2028', 1.3);
  }
  // Curled horns, the bonnacon's useless pride.
  for (const [x, d] of [[30, -1], [78, 1]] as const) {
    limb(c, [[x + 6 * -d, 72], [x + 12 * d, 56], [x + 18 * d, 68], [x + 9 * d, 74]], BONE, 7);
  }
  blob(c, [[30, 70], [56, 62], [78, 74], [76, 104], [58, 128], [34, 126], [22, 100]], hide);
  blob(c, [[24, 106], [44, 98], [62, 108], [56, 128], [34, 130]], '#d9ab80');
  eye(c, 40, 86, 6.5, mood);
  eye(c, 63, 86, 6.5, mood, -1);
  oval(c, 34, 114, 3.4, 4.4, INK, 0.3, 0);
  oval(c, 51, 114, 3.4, 4.4, INK, -0.3, 0);
  curve(c, [[36, 125], [46, 121], [56, 125]], INK, 1.6);
  curve(c, [[38, 116], [34, 136], [50, 136], [48, 118]], GOLD, 3);
  if (mood === 'attack') {
    for (const [x, y] of [[20, 126], [8, 136], [16, 144]] as const) disc(c, x, y, 6, 'rgba(90,70,60,0.55)', 0);
  }
  blob(c, [[40, 68], [50, 56], [56, 66], [66, 58], [68, 74], [54, 70]], '#3b1c12', 1.2);
  flourish(c, [[84, 84], [112, 96], [128, 120]]);
  dots(c, [[100, 110], [108, 122], [92, 126], [116, 136]]);
}

function serpentHead(c: Ctx, x: number, y: number, face: 1 | -1, skin: string, mood: Mood) {
  const d = face;
  blob(c, [[x - 12 * d, y - 14], [x + 8 * d, y - 16], [x + 24 * d, y - 6], [x + 26 * d, y + 2], [x + 8 * d, y + 4], [x - 10 * d, y + 12]], skin);
  if (mood !== 'hurt') {
    const gape = mood === 'attack' ? 16 : 8;
    blob(c, [[x - 8 * d, y + 6], [x + 10 * d, y + 5], [x + 22 * d, y + 4 + gape], [x + 4 * d, y + 12 + gape * 0.5], [x - 10 * d, y + 14]], skin);
    curve(c, [[x + 14 * d, y + 7], [x + 30 * d, y + 8 + gape * 0.4], [x + 36 * d, y + 4 + gape * 0.4]], VERMILION, 1.8);
    poly(c, [[x + 18 * d, y + 3], [x + 16 * d, y + 11], [x + 13 * d, y + 3]], BONE, 1);
  }
  eye(c, x + 4 * d, y - 6, 5.5, mood, d);
  poly(c, [[x - 8 * d, y - 13], [x - 18 * d, y - 30], [x + 2 * d, y - 16]], GOLD, 1.3);
}

function amphisbaena(c: Ctx, mood: Mood) {
  const skin = '#3f8f5c';
  const belly = '#d8c46a';
  wing(c, [88, 122], [[62, 60], [90, 52], [116, 64], [126, 92]], '#c6482c', INK);
  const body: Pt[] = [[36, 70], [30, 106], [42, 146], [76, 164], [108, 152], [128, 126], [146, 112], [138, 82], [116, 66]];
  limb(c, body, skin, 26);
  curve(c, body, belly, 7);
  curve(c, body, 'rgba(42,24,15,0.45)', 1);
  scales(c, 40, 140, 5, 14, 7);
  scales(c, 52, 156, 4, 14, 7);
  serpentHead(c, 36, 62, -1, skin, mood);
  serpentHead(c, 112, 62, -1, skin, mood === 'attack' ? 'calm' : mood);
  // Little claws.
  for (const x of [62, 100]) {
    limb(c, [[x, 160], [x - 6, 173]], skin, 5);
    for (const t of [-6, 0, 6]) curve(c, [[x - 6, 173], [x - 10 + t, 176]], INK, 1.4);
  }
  dots(c, [[34, 96], [38, 120], [134, 100], [122, 134]], GOLD_LIGHT, 1.8);
}

function cockatrice(c: Ctx, mood: Mood) {
  const feather = '#c98a2b';
  wing(c, [90, 112], [[92, 36], [122, 40], [144, 62], [148, 92]], '#5b2a6e', GOLD);
  limb(c, [[108, 140], [140, 154], [152, 130], [140, 114], [130, 126], [138, 134]], MALACHITE, 12);
  poly(c, [[138, 134], [154, 140], [142, 148]], VERMILION, 1.3);
  for (const x of [76, 102]) {
    limb(c, [[x, 144], [x - 4, 168]], GOLD, 5);
    for (const t of [-10, -2, 8]) curve(c, [[x - 4, 168], [x - 4 + t, 176]], INK, 2);
  }
  blob(c, [[54, 98], [86, 96], [114, 118], [116, 144], [90, 154], [62, 144], [48, 118]], feather);
  for (const [x, y] of [[62, 124], [76, 132], [92, 128]] as const) scales(c, x, y, 3, 10, 6);
  limb(c, [[66, 112], [54, 84], [52, 66]], feather, 20);
  disc(c, 52, 60, 20, feather);
  blob(c, [[40, 44], [40, 24], [50, 36], [56, 16], [62, 34], [74, 24], [68, 46], [54, 42]], VERMILION);
  const open = mood === 'attack' ? 14 : mood === 'hurt' ? 4 : 0;
  poly(c, [[36, 54], [8, 58 - open * 0.6], [34, 66]], GOLD);
  poly(c, [[36, 66], [14, 66 + open], [38, 74]], GOLD);
  blob(c, [[36, 74], [44, 76], [46, 96], [36, 98], [32, 86]], VERMILION, 1.4);
  eye(c, 52, 56, 7.5, mood, -1, '#7a1408');
  if (mood === 'attack') {
    for (const r of [14, 24, 34]) curve(c, [[16 - r * 0.3, 64 - r * 0.6], [10 - r * 0.6, 66], [16 - r * 0.3, 68 + r * 0.6]], VERMILION, 1.8);
  }
  flourish(c, [[92, 104], [108, 118], [110, 136]]);
}

function gryphon(c: Ctx, mood: Mood) {
  const pelt = '#c08a46';
  const raise = mood === 'attack' ? -14 : 0;
  wing(c, [94, 104], [[76, 30 + raise], [104, 20 + raise], [130, 32 + raise], [148, 56 + raise], [146, 86]], '#8a3a22', GOLD);
  limb(c, [[118, 130], [146, 136], [150, 112], [138, 104]], pelt, 7);
  blob(c, [[134, 108], [130, 94], [142, 88], [148, 100]], '#6b3a18', 1.3);
  limb(c, [[108, 132], [120, 168], [104, 172]], pelt, 12);
  blob(c, [[62, 90], [96, 94], [124, 116], [126, 144], [100, 150], [68, 138]], pelt);
  limb(c, [[74, 130], [64, 170]], '#d9a640', 9);
  limb(c, [[90, 134], [86, 170]], '#d9a640', 9);
  for (const x of [64, 86]) {
    for (const t of [-10, -3, 6]) curve(c, [[x, 168], [x + t, 177]], INK, 2.2);
  }
  // Feathered ruff and eagle head.
  blob(c, [[36, 70], [66, 58], [86, 80], [86, 116], [74, 108], [68, 124], [58, 108], [48, 118], [46, 98], [34, 94]], BONE);
  poly(c, [[58, 46], [66, 20], [74, 46]], BONE);
  poly(c, [[70, 48], [88, 30], [84, 58]], BONE);
  blob(c, [[34, 56], [50, 40], [74, 44], [82, 66], [68, 86], [44, 84]], BONE);
  const open = mood === 'attack' ? 12 : mood === 'hurt' ? 5 : 1;
  blob(c, [[40, 52], [18, 56], [10, 72], [14, 82 - open * 0.3], [22, 70], [42, 68]], GOLD);
  poly(c, [[24, 70 + open * 0.2], [20, 76 + open], [42, 74]], GOLD, 1.4);
  eye(c, 52, 58, 7, mood, -1, '#8a4a06');
  for (const y of [96, 104]) scales(c, 46, y, 4, 9, 6);
  flourish(c, [[100, 104], [116, 120], [118, 138]]);
}

function basilisk(c: Ctx, mood: Mood) {
  const skin = '#2f6f62';
  const belly = '#e2c468';
  // The royal coil.
  limb(c, [[30, 164], [86, 176], [138, 164], [146, 142], [112, 130], [50, 134], [32, 150]], skin, 26);
  limb(c, [[44, 146], [96, 152], [128, 140], [118, 118], [84, 112]], skin, 25);
  curve(c, [[30, 164], [86, 176], [138, 164], [146, 142]], belly, 6);
  curve(c, [[44, 146], [96, 152], [128, 140]], belly, 6);
  for (const y of [158, 134]) scales(c, 44, y, 7, 13, 7);
  limb(c, [[94, 120], [100, 90], [82, 74], [68, 68]], skin, 26);
  curve(c, [[88, 118], [90, 92], [76, 82], [66, 80]], belly, 9);
  // Hood.
  blob(c, [[58, 40], [98, 34], [128, 62], [112, 98], [90, 86], [100, 66], [82, 56]], '#8a2a3a');
  for (const p of [[[84, 50], [116, 58]], [[90, 62], [112, 88]], [[92, 52], [124, 74]]] as const) flourish(c, p);
  blob(c, [[26, 62], [46, 42], [78, 42], [94, 60], [84, 80], [52, 82], [28, 76]], skin);
  if (mood !== 'hurt') {
    blob(c, [[30, 78], [56, 82], [72, 82], [62, 96 + (mood === 'attack' ? 10 : 0)], [38, 92 + (mood === 'attack' ? 8 : 0)]], skin);
    for (const x of [34, 46]) poly(c, [[x, 78], [x + 3, 88], [x + 6, 78]], BONE, 1);
    curve(c, [[44, 88], [22, 96], [14, 90]], VERMILION, 2);
    curve(c, [[24, 96], [16, 102]], VERMILION, 2);
  }
  // Stone gaze: its eyes burn when it means it.
  if (mood === 'attack') {
    for (const x of [48, 70]) disc(c, x, 60, 12, 'rgba(255,220,90,0.45)', 0);
    curve(c, [[46, 60], [4, 74]], '#ffd34a', 3);
    curve(c, [[68, 62], [4, 98]], '#ffd34a', 3);
  }
  eye(c, 48, 60, 8, mood, -1, '#b8860b');
  eye(c, 70, 60, 8, mood, -1, '#b8860b');
  poly(c, [[40, 44], [36, 14], [50, 28], [60, 6], [70, 28], [86, 14], [82, 44]], GOLD);
  dots(c, [[37, 14], [60, 7], [86, 14]], VERMILION, 3.4);
  oval(c, 50, 36, 4, 5, LAPIS, 0, 1.2);
  oval(c, 72, 36, 4, 5, LAPIS, 0, 1.2);
  dots(c, [[32, 70], [36, 68]], INK, 1.4);
  flourish(c, [[40, 170], [88, 176], [130, 168]]);
}

export const BESTIARY: Record<string, Painter> = {
  ox,
  amphisbaena,
  cockatrice,
  gryphon,
  basilisk,
};

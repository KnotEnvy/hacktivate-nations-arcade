// The nine holes. Canvas pixels; the HUD owns y < 62.

import type { Hole, Vec } from '../logic/types';

const p = (...xy: number[]): Vec[] => {
  const out: Vec[] = [];
  for (let i = 0; i < xy.length; i += 2) out.push({ x: xy[i], y: xy[i + 1] });
  return out;
};

const oval = (x: number, y: number, rx: number, ry: number, n = 20): Vec[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry };
  });

export const HOLES: Hole[] = [
  {
    name: 'The Opener',
    theme: 'garden',
    par: 2,
    gold: 1,
    silver: 2,
    tip: 'Arrows on the felt run downhill',
    tee: { x: 130, y: 330 },
    cup: { x: 660, y: 310 },
    greens: [p(60, 220, 320, 220, 410, 160, 700, 160, 750, 215, 750, 440, 690, 500, 410, 500, 320, 440, 60, 440)],
    slopes: [{ kind: 'mound', x: 390, y: 358, r: 90, push: 150 }],
    mechanisms: [
      { kind: 'slider', from: { x: 540, y: 196 }, to: { x: 540, y: 464 }, w: 30, h: 38, period: 5.2, phase: 0.18, look: 'gnome' },
    ],
  },
  {
    name: 'The L',
    theme: 'toybox',
    par: 3,
    gold: 2,
    silver: 3,
    tip: 'The slanted rail banks it round',
    tee: { x: 190, y: 448 },
    cup: { x: 600, y: 190 },
    greens: [p(90, 370, 490, 370, 490, 90, 710, 90, 710, 338, 518, 530, 90, 530)],
    mechanisms: [
      { kind: 'slider', from: { x: 522, y: 290 }, to: { x: 678, y: 290 }, w: 44, h: 26, period: 4.4, look: 'block' },
    ],
  },
  {
    name: 'Pond Hop',
    theme: 'pond',
    par: 3,
    gold: 2,
    silver: 3,
    tip: 'Go round, cross the plank, or jump it',
    tee: { x: 120, y: 450 },
    cup: { x: 662, y: 432 },
    greens: [p(60, 116, 100, 82, 700, 82, 740, 116, 740, 530, 710, 562, 90, 562, 60, 530)],
    patches: [
      {
        kind: 'water',
        poly: p(250, 200, 290, 170, 380, 160, 480, 172, 540, 220, 548, 300, 520, 380, 500, 460, 506, 572, 244, 572, 250, 470, 226, 390, 222, 280),
      },
    ],
    bridges: [{ x: 212, y: 286, w: 344, h: 40 }],
    jumps: [{ rect: { x: 182, y: 424, w: 40, h: 56 }, dx: 1, dy: 0, minSpeed: 390 }],
    slopes: [{ kind: 'mound', x: 662, y: 432, r: 74, push: -70 }],
  },
  {
    name: 'Desert Oasis',
    theme: 'desert',
    par: 3,
    gold: 2,
    silver: 3,
    tip: 'Sand grabs. The dune leans south',
    bannerLow: true,
    tee: { x: 130, y: 486 },
    cup: { x: 662, y: 168 },
    greens: [p(70, 120, 130, 88, 710, 88, 744, 130, 744, 270, 690, 318, 570, 330, 534, 380, 534, 530, 500, 562, 90, 562, 60, 520)],
    patches: [
      { kind: 'sand', poly: oval(236, 286, 62, 46) },
      { kind: 'sand', poly: oval(446, 458, 58, 50) },
      { kind: 'sand', poly: oval(660, 266, 46, 30) },
      { kind: 'water', poly: oval(392, 326, 66, 52) },
    ],
    slopes: [{ kind: 'ramp', rect: { x: 438, y: 96, w: 130, h: 170 }, gx: 0, gy: 66 }],
    mechanisms: [
      { kind: 'pendulum', x: 590, y: 88, length: 110, angle: Math.PI / 2, swing: 0.85, period: 3.4, r: 15 },
    ],
  },
  {
    name: 'Pinball',
    theme: 'arcade',
    par: 3,
    gold: 1,
    silver: 2,
    tip: 'The left chute is a short cut',
    tee: { x: 400, y: 526 },
    cup: { x: 400, y: 134 },
    greens: [p(190, 84, 610, 84, 704, 178, 704, 562, 96, 562, 96, 178)],
    bumpers: [
      { x: 316, y: 254, r: 22, kick: true },
      { x: 484, y: 254, r: 22, kick: true },
      { x: 400, y: 326, r: 22, kick: true },
    ],
    walls: [
      { a: { x: 96, y: 332 }, b: { x: 172, y: 392 }, r: 6 },
      { a: { x: 704, y: 332 }, b: { x: 628, y: 392 }, r: 6 },
    ],
    mechanisms: [
      { kind: 'paddle', x: 240, y: 428, length: 56, arms: 2, speed: 1.7 },
      { kind: 'paddle', x: 560, y: 428, length: 56, arms: 2, speed: -1.7, phase: Math.PI },
    ],
    tunnels: [{ in: { x: 134, y: 214 }, out: { x: 576, y: 134 }, angle: Math.PI, minSpeed: 190, maxSpeed: 300 }],
    slopes: [{ kind: 'mound', x: 400, y: 134, r: 70, push: -75 }],
  },
  {
    name: 'The Gauntlet',
    theme: 'castle',
    par: 4,
    gold: 2,
    silver: 3,
    tip: 'Time the gate, or try the drain',
    tee: { x: 150, y: 496 },
    cup: { x: 662, y: 494 },
    greens: [p(60, 90, 740, 90, 740, 560, 60, 560)],
    walls: [
      { a: { x: 270, y: 90 }, b: { x: 270, y: 414 }, r: 9 },
      { a: { x: 270, y: 506 }, b: { x: 270, y: 560 }, r: 9 },
      { a: { x: 510, y: 236 }, b: { x: 510, y: 560 }, r: 9 },
    ],
    patches: [
      { kind: 'water', poly: p(330, 90, 450, 90, 436, 134, 390, 146, 344, 130) },
      { kind: 'sand', poly: oval(566, 380, 38, 52) },
    ],
    mechanisms: [
      { kind: 'door', a: { x: 270, y: 414 }, b: { x: 270, y: 506 }, period: 3.6, open: 0.55, look: 'portcullis' },
      { kind: 'pendulum', x: 510, y: 90, length: 74, angle: Math.PI / 2, swing: 1.25, period: 2.8, r: 17 },
    ],
    tunnels: [{ in: { x: 112, y: 134 }, out: { x: 696, y: 304 }, angle: Math.PI * 0.6, minSpeed: 180, maxSpeed: 300 }],
  },
  {
    name: 'Windmill Way',
    theme: 'tulip',
    par: 4,
    gold: 2,
    silver: 3,
    tip: 'Through the mill while the sails are clear',
    bannerLow: true,
    tee: { x: 138, y: 424 },
    cup: { x: 664, y: 262 },
    greens: [p(60, 130, 100, 92, 700, 92, 740, 130, 740, 520, 700, 560, 100, 560, 60, 520)],
    walls: [
      { a: { x: 400, y: 92 }, b: { x: 400, y: 252 }, r: 16 },
      { a: { x: 400, y: 316 }, b: { x: 400, y: 448 }, r: 16 },
    ],
    patches: [
      { kind: 'sand', poly: oval(250, 160, 52, 34) },
      { kind: 'sand', poly: oval(566, 440, 56, 38) },
      { kind: 'water', poly: oval(656, 140, 56, 38) },
    ],
    slopes: [
      { kind: 'ramp', rect: { x: 330, y: 470, w: 140, h: 90 }, gx: 0, gy: -48 },
      { kind: 'mound', x: 560, y: 222, r: 76, push: 100 },
    ],
    mechanisms: [
      { kind: 'door', a: { x: 400, y: 252 }, b: { x: 400, y: 316 }, period: 3.2, open: 0.5, look: 'windmill' },
    ],
  },
  {
    name: 'Midnight Magic',
    theme: 'night',
    par: 4,
    gold: 2,
    silver: 3,
    tip: 'The spinning disc throws what it catches',
    tee: { x: 140, y: 322 },
    cup: { x: 664, y: 320 },
    greens: [p(206, 84, 594, 84, 752, 322, 594, 562, 206, 562, 48, 322)],
    patches: [{ kind: 'water', poly: p(362, 70, 436, 70, 448, 200, 426, 330, 446, 450, 436, 576, 360, 576, 372, 440, 354, 320, 374, 190) }],
    bridges: [{ x: 346, y: 138, w: 118, h: 48 }],
    jumps: [{ rect: { x: 298, y: 232, w: 40, h: 52 }, dx: 1, dy: 0, minSpeed: 360 }],
    bumpers: [
      { x: 250, y: 224, r: 14 },
      { x: 250, y: 420, r: 14 },
      { x: 664, y: 234, r: 14 },
      { x: 664, y: 406, r: 14 },
    ],
    mechanisms: [{ kind: 'turntable', x: 552, y: 300, r: 66, speed: 2.1 }],
    tunnels: [{ in: { x: 250, y: 506 }, out: { x: 520, y: 500 }, angle: -0.35, minSpeed: 170, maxSpeed: 320 }],
  },
  {
    name: 'The Finale',
    theme: 'toytown',
    par: 5,
    gold: 3,
    silver: 4,
    tip: 'Mind the train. The bowl forgives',
    tee: { x: 130, y: 500 },
    cup: { x: 660, y: 456 },
    greens: [p(56, 130, 96, 88, 704, 88, 744, 130, 744, 524, 704, 564, 96, 564, 56, 524)],
    walls: [
      { a: { x: 232, y: 236 }, b: { x: 232, y: 564 }, r: 7, low: true },
      { a: { x: 560, y: 88 }, b: { x: 560, y: 136 }, r: 9 },
      { a: { x: 560, y: 236 }, b: { x: 560, y: 564 }, r: 9 },
    ],
    patches: [
      { kind: 'water', poly: p(569, 282, 690, 282, 704, 306, 690, 334, 569, 334) },
      { kind: 'sand', poly: oval(648, 132, 44, 28) },
    ],
    jumps: [{ rect: { x: 170, y: 370, w: 40, h: 58 }, dx: 1, dy: 0, minSpeed: 380 }],
    slopes: [{ kind: 'mound', x: 660, y: 456, r: 90, push: -105 }],
    mechanisms: [
      { kind: 'door', a: { x: 560, y: 136 }, b: { x: 560, y: 236 }, period: 4.2, open: 0.56, look: 'drawbridge' },
      {
        kind: 'train',
        track: oval(396, 328, 100, 176, 40),
        cars: 7,
        speed: 92,
      },
    ],
  },
];

export const TOTAL_PAR = HOLES.reduce((sum, hole) => sum + hole.par, 0);

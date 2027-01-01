// Draws the world as it stands. Reads only. `k` spreads positions down an
// upright phone's taller sky (render/layout.ts); it is 1 everywhere else.
import { VIEW } from '../data/constants';
import { blink, idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { coreArmoured, partX, partY, whaleSegments } from '../sim/bosses';
import type { Boss, Enemy, PickupKind } from '../sim/types';
import type { World } from '../sim/world';
import {
  dab,
  disc,
  grown,
  makeLayer,
  poly,
  stamp,
  turned,
  type Layer,
  type Point,
} from './layer';
import { onScreen } from './layout';
import type { SpriteSheet } from './sprites';

type Ctx = CanvasRenderingContext2D;

const IVORY_RING = 'rgba(232, 244, 255, 0.9)';

const TAU = Math.PI * 2;

const flashing = () => getPlayerSettings().flashes;

/**
 * How much larger than its field size a craft is drawn on a phone's tall sky,
 * which would otherwise look empty. Art only: every hit area is the field's.
 */
const TALL_BODY = { enemy: 1.18, ship: 1.22, pickup: 1.15, shot: 1.12 };
const WIDE_BODY = { enemy: 1, ship: 1, pickup: 1, shot: 1 };
type Body = typeof WIDE_BODY;

/** Brightens a sprite for the frames after it is hit. */
function flashed(ctx: Ctx, flash: number, paint: () => void): void {
  paint();
  if (flash <= 0 || !flashing()) return;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.85;
  paint();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

const DECKS: Array<[Point[], string]> = [
  [
    [
      [-128, -38],
      [-58, -46],
      [-42, -20],
      [-116, -14],
    ],
    '#4d4044',
  ],
  [
    [
      [-28, -74],
      [18, -70],
      [30, -40],
      [-34, -36],
    ],
    '#5c4c4c',
  ],
  [
    [
      [52, -34],
      [138, -32],
      [156, -10],
      [60, -6],
    ],
    '#43363b',
  ],
  [
    [
      [-84, 14],
      [30, 20],
      [18, 44],
      [-70, 36],
    ],
    '#2b2126',
  ],
];

function drawHulk(ctx: Ctx, w: World, k: number): void {
  const h = w.hulk;
  if (!h) return;
  ctx.save();
  ctx.translate(h.x, h.y * k);
  // spread with the sky, so its guns stay seated on its decks
  ctx.scale(1, k);
  const g = ctx.createLinearGradient(-180, -80, 160, 90);
  g.addColorStop(0, '#6b5a55');
  g.addColorStop(0.5, '#3a2f33');
  g.addColorStop(1, '#181216');
  poly(ctx, [
    [-190, 8],
    [-150, -46],
    [-60, -58],
    [-30, -86],
    [24, -80],
    [40, -52],
    [140, -44],
    [188, -8],
    [150, 40],
    [84, 34],
    [60, 66],
    [-40, 58],
    [-90, 44],
    [-160, 50],
  ]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#0c080c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10, 6, 10, 0.7)';
  ctx.lineWidth = 1.4;
  for (let x = -150; x < 160; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, -42);
    ctx.lineTo(x + 12, 40);
    ctx.stroke();
  }
  // raised decks and a bridge tower, lit from the fire below
  for (const [points, fill] of DECKS) {
    poly(ctx, points);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 6, 10, 0.85)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 196, 150, 0.22)';
    ctx.beginPath();
    ctx.moveTo(points[0][0] + 2, points[0][1] + 2);
    ctx.lineTo(points[1][0] - 2, points[1][1] + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10, 6, 10, 0.7)';
  }
  ctx.fillStyle = 'rgba(255, 214, 150, 0.75)';
  for (let x = -22; x < 16; x += 9) ctx.fillRect(x, -62, 4, 3);
  ctx.strokeStyle = 'rgba(230, 170, 120, 0.35)';
  ctx.beginPath();
  ctx.moveTo(-188, 6);
  ctx.lineTo(-150, -46);
  ctx.lineTo(-60, -58);
  ctx.lineTo(-30, -86);
  ctx.stroke();
  for (let i = 0; i < 22; i++) {
    const lit = (i + Math.floor(idleTime(h.t) * 3)) % 7;
    ctx.fillStyle = lit ? '#d99052' : '#5a3a30';
    ctx.fillRect(-140 + i * 13, -16 + (i % 3) * 5, 5, 2);
  }
  const burn = idleTime(h.t);
  dab(ctx, -168, 30, 34 + Math.sin(burn * 9) * 4, '255, 110, 30', 0.6);
  dab(ctx, 120, -30, 24 + Math.sin(burn * 7) * 3, '255, 150, 50', 0.45);
  ctx.restore();
}

function drawHazards(ctx: Ctx, w: World, time: number, k: number): void {
  const floor = VIEW.h * k;
  for (const h of w.hazards) {
    const left = h.x - h.width / 2;
    const fromY = h.fromY * k;
    if (h.warn > 0) {
      const on = Math.floor(time * 10) % 2;
      ctx.fillStyle = `rgba(255, 90, 120, ${blink(on ? 0.17 : 0.09, 0.13)})`;
      ctx.fillRect(left, fromY, h.width, floor - fromY);
      ctx.fillStyle = '#ffd3dc';
      for (let y = fromY; y < floor; y += 22) {
        ctx.fillRect(left, y, 2, 11);
        ctx.fillRect(left + h.width - 2, y, 2, 11);
      }
      // Warning chevrons at the foot, so it never relies on colour.
      poly(ctx, [
        [h.x - 14, floor - 34],
        [h.x + 14, floor - 34],
        [h.x, floor - 14],
      ]);
      ctx.fill();
      continue;
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(120, 150, 255, 0.35)';
    ctx.fillRect(left, fromY, h.width, floor - fromY);
    for (const [wide, color] of [
      [12, 'rgba(190, 210, 255, 0.8)'],
      [4, '#ffffff'],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(h.x, fromY);
      for (let y = fromY + 30; y < floor + 30; y += 30) {
        const jag = Math.sin(y * 0.7 + idleTime(time) * 60);
        ctx.lineTo(h.x + jag * h.width * 0.28, y);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

export const PICKUP_COLOR: Record<PickupKind, string> = {
  spread: '#ff8a5c',
  lance: '#5cf0d2',
  swarm: '#c39bff',
  wingman: '#dfe9f2',
  rapid: '#fff27a',
  speed: '#72d8ff',
  shield: '#6ea8ff',
  bomb: '#ff6d77',
  heal: '#7ee08a',
};

/** Each crate is told apart by its drawing, not only by its colour. */
export function pickupGlyph(ctx: Ctx, kind: PickupKind): void {
  const line = (points: Point[]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  ctx.strokeStyle = PICKUP_COLOR[kind];
  ctx.fillStyle = PICKUP_COLOR[kind];
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'spread':
      for (const x of [-7, 0, 7])
        line([
          [0, 8],
          [x, -8],
        ]);
      break;
    case 'lance':
      line([
        [0, 9],
        [0, -9],
      ]);
      line([
        [-5, -3],
        [0, -9],
        [5, -3],
      ]);
      break;
    case 'swarm':
      line([
        [-7, 8],
        [-7, -1],
        [-1, -8],
      ]);
      line([
        [7, 8],
        [7, -1],
        [1, -8],
      ]);
      break;
    case 'wingman':
      for (const s of [-1, 1]) {
        poly(ctx, [
          [s * 6, -5],
          [s * 10, 6],
          [s * 2, 6],
        ]);
        ctx.fill();
      }
      break;
    case 'rapid':
      line([
        [-6, 1],
        [0, -5],
        [6, 1],
      ]);
      line([
        [-6, 8],
        [0, 2],
        [6, 8],
      ]);
      break;
    case 'speed':
      poly(ctx, [
        [2, -10],
        [-6, 2],
        [0, 2],
        [-2, 10],
        [7, -3],
        [1, -3],
      ]);
      ctx.fill();
      break;
    case 'shield':
      line([
        [-8, -7],
        [0, -10],
        [8, -7],
        [6, 4],
        [0, 10],
        [-6, 4],
        [-8, -7],
      ]);
      break;
    case 'bomb':
      disc(ctx, -1, 2, 6.5, PICKUP_COLOR.bomb);
      line([
        [3, -3],
        [8, -8],
      ]);
      break;
    case 'heal':
      ctx.lineWidth = 4.4;
      line([
        [0, -7],
        [0, 7],
      ]);
      line([
        [-7, 0],
        [7, 0],
      ]);
      break;
  }
}

/** A reward is gold-ringed and lit: nothing that hurts looks like this. */
const crates = new Map<PickupKind, Layer | null>();
let halo: Layer | null = null;

function crate(kind: PickupKind): Layer | null {
  let made = crates.get(kind);
  if (made === undefined) {
    made = makeLayer(72, 72, ctx => {
      ctx.translate(36, 36);
      dab(ctx, 0, 0, 36, '255, 214, 120', 0.6);
      // a parachute crate: octagon with a bright rim
      poly(
        ctx,
        Array.from(
          { length: 8 },
          (_, i): Point => [
            Math.cos(((i + 0.5) / 8) * TAU) * 18,
            Math.sin(((i + 0.5) / 8) * TAU) * 18,
          ]
        )
      );
      ctx.fillStyle = '#141925';
      ctx.fill();
      ctx.strokeStyle = PICKUP_COLOR[kind];
      ctx.lineWidth = 3;
      ctx.stroke();
      pickupGlyph(ctx, kind);
    });
    crates.set(kind, made);
  }
  return made;
}

function ring(): Layer | null {
  halo ??= makeLayer(64, 64, ctx => {
    ctx.strokeStyle = '#ffd66b';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(32, 32, 27, (i / 6) * TAU, ((i + 0.55) / 6) * TAU);
      ctx.stroke();
    }
  });
  return halo;
}

function drawPickups(ctx: Ctx, w: World, k: number, body: number): void {
  for (const item of w.items) {
    const pulse = 1 + Math.sin(idleTime(item.t) * 6) * 0.07;
    const y = item.y * k;
    grown(ctx, crate(item.kind), item.x, y, pulse * body);
    grown(ctx, turned(ring(), idleTime(item.t) * 1.6, 90), item.x, y, body);
  }
}

function eliteMark(ctx: Ctx, e: Enemy, time: number): void {
  ctx.strokeStyle = `rgba(226, 190, 255, ${0.65 + Math.sin(idleTime(time) * 7) * 0.2})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const turn = idleTime(time);
  ctx.arc(0, 0, e.r + 7, turn, turn + TAU * 0.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, e.r + 7, turn + TAU * 0.5, turn + TAU * 0.8);
  ctx.stroke();
  // ace chevrons above the craft
  ctx.strokeStyle = '#f0dcff';
  for (const y of [-e.r - 12, -e.r - 17]) {
    ctx.beginPath();
    ctx.moveTo(-6, y);
    ctx.lineTo(0, y + 4);
    ctx.lineTo(6, y);
    ctx.stroke();
  }
}

/** An aim kept as the sprite's turn from straight down, as the screen shows it. */
const aimed = (angle: number, k: number): number =>
  onScreen(angle + Math.PI / 2, k) - Math.PI / 2;

function drawEnemy(
  ctx: Ctx,
  art: SpriteSheet,
  e: Enemy,
  time: number,
  k: number,
  body: number
): void {
  const layer = art.enemy[e.kind];
  ctx.save();
  ctx.translate(e.x, e.y * k);

  if (e.kind === 'diver' && e.mode === 1) {
    // the lancer's aim line: exactly where it is about to go
    ctx.strokeStyle = `rgba(255, 130, 110, ${0.25 + e.telegraph * 0.6})`;
    ctx.lineWidth = 1 + e.telegraph * 2;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -idleTime(time) * 80;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo((e.aimX - e.x) * 1.25, (e.aimY - e.y) * 1.25 * k);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (e.elite) eliteMark(ctx, e, time);

  const squash = e.flash > 0 ? 1.08 : 1;
  const scale = (e.elite ? 1.2 : 1) * squash * body;
  ctx.save();
  ctx.scale(scale, scale);
  if (e.kind === 'spinner') ctx.rotate(e.angle);
  else if (e.kind === 'diver') {
    ctx.rotate(
      e.mode === 2
        ? Math.atan2(e.vy * k, e.vx) - Math.PI / 2
        : aimed(e.angle, k)
    );
  } else if (e.kind === 'mine') ctx.rotate(e.angle * 0.6);
  else if (e.kind === 'sine' || e.kind === 'drone' || e.kind === 'basic') {
    ctx.rotate(Math.max(-0.35, Math.min(0.35, -e.vx / 320)));
  }
  flashed(ctx, e.flash, () => stamp(ctx, layer, 0, 0));
  if (e.kind === 'turret') {
    ctx.rotate(aimed(e.angle, k));
    flashed(ctx, e.flash, () => stamp(ctx, art.turretGun, 0, 0));
  }
  ctx.restore();

  if (e.telegraph > 0 && e.kind !== 'diver') {
    const y = e.kind === 'turret' ? 0 : e.r * 0.8 * body;
    // a tanker below the firing line counts past its wind-up: a radius under
    // zero throws, and the rest of the frame would be lost
    const wound = Math.min(1, e.telegraph);
    dab(ctx, 0, y, 8 + wound * 16, '255, 190, 120', wound);
    ctx.strokeStyle = '#ffe9cf';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, y, 24 * (1 - wound) + 5, 0, TAU);
    ctx.stroke();
  }
  if (e.shield > 0) {
    ctx.strokeStyle = 'rgba(130, 190, 255, 0.85)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < e.shield; i++) {
      const a = Math.PI / 2 + (i - 1) * 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * body + 12, a - 0.3, a + 0.3);
      ctx.stroke();
    }
  }
  if (e.maxHp >= 10 && e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(8, 6, 12, 0.7)';
    const over = -e.r * body - 10;
    ctx.fillRect(-20, over, 40, 4);
    ctx.fillStyle = '#ffb08a';
    ctx.fillRect(-20, over, 40 * (e.hp / e.maxHp), 4);
  }
  ctx.restore();
}

function drawBoss(
  ctx: Ctx,
  art: SpriteSheet,
  b: Boss,
  time: number,
  k: number
): void {
  const by = b.y * k;
  if (b.kind === 'stormwhale') {
    const segments = whaleSegments(b).map(s => ({ x: s.x, y: s.y * k }));
    const head = { x: b.x, y: by };
    for (let i = segments.length - 1; i >= 0; i--) {
      const at = segments[i];
      const ahead = i ? segments[i - 1] : head;
      const taper = 1 - i * 0.07;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(Math.atan2(ahead.y - at.y, ahead.x - at.x) - Math.PI / 2);
      ctx.scale(taper, taper);
      flashed(ctx, b.core.flash, () => stamp(ctx, art.segment, 0, 0));
      ctx.restore();
    }
  }
  // spread down a tall sky the queen's claws hang clear of her hull, so there
  // they are shown on their arms
  if (b.kind === 'gatekeeper' || (b.kind === 'queen' && k > 1)) {
    const tether = b.kind === 'gatekeeper';
    ctx.strokeStyle = tether
      ? 'rgba(255, 130, 180, 0.35)'
      : 'rgba(112, 122, 62, 0.9)';
    ctx.lineWidth = tether ? 2 : 9;
    for (const p of b.parts) {
      if (p.hp <= 0) continue;
      ctx.beginPath();
      ctx.moveTo(b.x, by);
      ctx.lineTo(partX(b, p), partY(b, p) * k);
      ctx.stroke();
    }
  }

  flashed(ctx, b.kind === 'stormwhale' ? b.core.flash : 0, () =>
    stamp(ctx, art.boss[b.kind], b.x, by)
  );

  const breath = Math.sin(idleTime(time) * (2 + b.phase * 2));
  const beat = 1 + breath * 0.05 * b.phase;
  if (b.kind !== 'gatekeeper' && b.kind !== 'stormwhale') {
    flashed(ctx, b.core.flash, () =>
      stamp(ctx, art.core[b.kind], b.x, (b.y + 6) * k, 144 * beat, 144 * beat)
    );
  } else {
    const size = (b.kind === 'gatekeeper' ? 118 : 86) * beat;
    flashed(ctx, b.core.flash, () =>
      stamp(ctx, art.core[b.kind], b.x, by, size, size)
    );
  }
  if (coreArmoured(b)) {
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.7)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = idleTime(time) * 0.8 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(b.x, (b.y + 4) * k, b.core.r + 6, a, a + 0.9);
      ctx.stroke();
    }
  }

  for (const p of b.parts) {
    const x = partX(b, p);
    const y = partY(b, p) * k;
    if (p.hp <= 0) {
      dab(ctx, x, y, 26, '20, 10, 10', 0.9);
      const fire = 14 + Math.sin(idleTime(time) * 20 + p.id) * 4;
      dab(ctx, x, y, fire, '255, 120, 40', 0.7);
      continue;
    }
    ctx.save();
    ctx.translate(x, y);
    if (p.role === 'turret') {
      flashed(ctx, p.flash, () => stamp(ctx, art.enemy.turret, 0, 0, 58, 58));
      ctx.rotate(Math.sin(idleTime(time) * 1.3 + p.id) * 0.3);
      flashed(ctx, p.flash, () => stamp(ctx, art.turretGun, 0, 0, 76, 76));
    } else {
      flashed(ctx, p.flash, () =>
        stamp(ctx, p.role === 'claw' ? art.claw : art.node, 0, 0)
      );
    }
    ctx.restore();
    if (p.telegraph > 0) {
      dab(ctx, x, y + 22, 8 + p.telegraph * 20, '255, 190, 120', p.telegraph);
    }
    ctx.fillStyle = 'rgba(8, 6, 12, 0.75)';
    ctx.fillRect(x - 20, y - p.r - 9, 40, 4);
    ctx.fillStyle = '#ffd0b0';
    ctx.fillRect(x - 20, y - p.r - 9, 40 * (p.hp / p.maxHp), 4);
  }
}

function drawPlayer(
  ctx: Ctx,
  art: SpriteSheet,
  w: World,
  time: number,
  k: number,
  body: number
): void {
  if (w.phase === 'dying' || w.phase === 'over') return;
  const p = w.player;
  for (const wing of w.wingmen) {
    dab(ctx, wing.x, wing.y * k + 13 * body, 8 * body, '90, 220, 255', 0.8);
    grown(ctx, art.escort, wing.x, wing.y * k, body);
  }
  ctx.save();
  ctx.translate(p.x, p.y * k);
  ctx.save();
  ctx.scale(body, body);

  const boost = p.speed > 0 ? 1.7 : 1;
  const flicker = 0.85 + Math.sin(idleTime(time) * 47) * 0.15;
  ctx.globalCompositeOperation = 'lighter';
  for (const s of [-1, 1]) {
    const x = s * 11.3 * (1 - Math.abs(p.bank) * 0.2);
    const long = (19 - p.vy / 60) * boost * flicker;
    dab(ctx, x, 31, 9, '70, 190, 255', 0.8);
    poly(ctx, [
      [x - 3.4, 28],
      [x, 28 + long],
      [x + 3.4, 28],
    ]);
    ctx.fillStyle = 'rgba(190, 245, 255, 0.9)';
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Untouchable: the ship strobes, or sits steady in a broken ring.
  const safe = p.invulnerable > 0;
  const faded = safe && flashing() && Math.floor(time * 14) % 2 === 0;
  if (safe && !flashing()) {
    ctx.save();
    ctx.strokeStyle = IVORY_RING;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 36 * body, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  // banking foreshortens the wings
  ctx.scale(1 - Math.abs(p.bank) * 0.24, 1);
  ctx.rotate(p.bank * 0.07);
  ctx.globalAlpha = faded ? 0.45 : 1;
  stamp(ctx, art.player, 0, 0);
  ctx.restore();
  ctx.restore();

  // the hit core: the only part enemy fire can touch
  disc(ctx, 0, 2, 5.5, '#08101c');
  disc(ctx, 0, 2, 3.8, '#ffffff');
  disc(ctx, 0, 2, 1.6, '#39c8ff');

  if (
    p.shield > 0 &&
    (p.shield > 1.5 || !flashing() || Math.floor(time * 8) % 2)
  ) {
    // Running out: it strobes, or closes in with flashes off.
    const reach =
      (!flashing() && p.shield <= 1.5 ? 26 + p.shield * 10 : 41) * body;
    const turn = idleTime(time) * 1.4;
    ctx.strokeStyle = 'rgba(140, 190, 255, 0.9)';
    ctx.lineWidth = 2;
    poly(
      ctx,
      Array.from(
        { length: 6 },
        (_, i): Point => [
          Math.cos(turn + (i / 6) * TAU) * reach,
          Math.sin(turn + (i / 6) * TAU) * reach,
        ]
      )
    );
    ctx.stroke();
    dab(ctx, 0, 0, 44 * body, '90, 150, 255', 0.22);
  }
  ctx.restore();
}

function drawShots(
  ctx: Ctx,
  art: SpriteSheet,
  w: World,
  k: number,
  body: number
): void {
  for (const s of w.shots) {
    const heading = Math.atan2(s.vy * k, s.vx);
    grown(ctx, turned(art.shot[s.kind], heading), s.x, s.y * k, body);
  }
}

/** Always drawn last among the craft, so nothing hides a bullet. */
function drawFoeShots(ctx: Ctx, art: SpriteSheet, w: World, k: number): void {
  for (const s of w.foeShots) {
    const layer = art.foe[s.style];
    if (s.style === 'dart') {
      const heading = Math.atan2(s.vy * k, s.vx);
      stamp(ctx, turned(layer, heading), s.x, s.y * k);
    } else {
      const beat = 1 + Math.sin(idleTime(s.t) * 14) * 0.08;
      stamp(ctx, layer, s.x, s.y * k, 44 * beat, 44 * beat);
    }
  }
}

export function drawBattle(
  ctx: Ctx,
  art: SpriteSheet,
  w: World,
  time: number,
  k = 1,
  /** Laid over the enemies and under the ship, its fire and theirs. */
  shade?: () => void,
  /** Fireballs and words: over everything except hostile fire. */
  over?: () => void
): void {
  const body: Body = k > 1 ? TALL_BODY : WIDE_BODY;
  drawHulk(ctx, w, k);
  drawHazards(ctx, w, time, k);
  drawPickups(ctx, w, k, body.pickup);
  for (const e of w.enemies) {
    if (e.delay <= 0) drawEnemy(ctx, art, e, time, k, body.enemy);
  }
  if (w.boss) {
    if (w.phase !== 'boss-down') drawBoss(ctx, art, w.boss, time, k);
    else {
      // breaking up: it shudders and tips while the charges go off
      ctx.save();
      const sink = 2.8 - w.phaseClock;
      const shudder = Math.sin(time * 70) * 4 * getPlayerSettings().screenShake;
      ctx.translate(idleTime(shudder), sink * 22);
      ctx.globalAlpha = Math.max(0, 1 - sink * 0.7);
      drawBoss(ctx, art, w.boss, time, k);
      ctx.restore();
    }
  }
  shade?.();
  drawShots(ctx, art, w, k, body.shot);
  drawPlayer(ctx, art, w, time, k, body.ship);
  over?.();
  drawFoeShots(ctx, art, w, k);
}

/** High contrast: the ship ringed, what hurts cornered, what pays dashed. */
export function drawMarks(ctx: Ctx, w: World, k = 1): void {
  if (!getPlayerSettings().highContrast) return;
  if (w.phase !== 'dying' && w.phase !== 'over') {
    mark(ctx, 'player', w.player.x, w.player.y * k, 34, 36);
  }
  for (const item of w.items) mark(ctx, 'pickup', item.x, item.y * k, 27);
  for (const e of w.enemies) {
    if (e.delay <= 0) mark(ctx, 'danger', e.x, e.y * k, e.r + 6);
  }
  if (w.boss && w.phase !== 'boss-down') {
    const b = w.boss;
    mark(ctx, 'danger', b.x, b.y * k, b.core.r + 10);
    for (const p of b.parts) {
      if (p.hp > 0) mark(ctx, 'danger', partX(b, p), partY(b, p) * k, p.r + 4);
    }
  }
  for (const s of w.foeShots)
    mark(ctx, 'danger', s.x, s.y * k, s.r + 6, s.r + 6, 2);
}

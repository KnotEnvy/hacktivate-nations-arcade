// Choosing a fighter: a large rehearsal of their moves beside what makes them
// different, and how far they have been mastered.

import { boonById } from '../content/boons';
import { KIND_IDS, KITS } from '../content/fighters';
import {
  keepsakes,
  LEVEL_XP,
  LOCKS,
  masteryLevel,
  MASTERY_REWARDS,
  paletteCount,
  unlocked,
} from '../content/mastery';
import { playerPalette } from '../render/palettes';
import {
  headline,
  lockIcon,
  meter,
  MUTED,
  paragraph,
  slab,
  TEAL,
  text,
} from '../render/ui';
import { CREAM, INK } from '../render/view';
import type { Progress } from '../save/progress';
import type { KindId } from '../sim/types';
import type { Hot } from './menu';
import { portrait } from './portrait';

const tileX = (i: number) => 22 + i * 128;

export const selectHots = (): Hot[] => [
  ...KIND_IDS.map((id, i) => ({ id, x: tileX(i), y: 418, w: 116, h: 100 })),
  { id: 'back', x: 22, y: 536, w: 130, h: 42 },
  { id: 'colours', x: 168, y: 536, w: 232, h: 42 },
  { id: 'fight', x: 558, y: 536, w: 220, h: 42 },
];

/** The fighter whose sheet is shown: the focused tile, else the chosen one. */
export const shownKind = (p: Progress, focus: string): KindId =>
  (KIND_IDS as string[]).includes(focus) ? (focus as KindId) : p.fighter;

export function drawSelect(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number,
  mode: string
): void {
  ctx.fillStyle = 'rgba(42, 18, 48, 0.74)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, 'CHOOSE YOUR FIGHTER', 400, 50, 32);

  const kind = shownKind(p, focus);
  const kit = KITS[kind];
  const open = unlocked(kind, p.totals);
  const level = masteryLevel(p.xp[kind]);
  const colour = Math.min(p.colours[kind] ?? 0, paletteCount(level) - 1);
  const palette = playerPalette(kind, colour);

  // The stage.
  slab(ctx, 22, 72, 300, 330, '#e8cf9c');
  ctx.save();
  ctx.beginPath();
  ctx.rect(25, 75, 294, 324);
  ctx.clip();
  ctx.fillStyle = '#c4704a';
  ctx.fillRect(22, 72, 300, 112);
  ctx.beginPath();
  ctx.arc(246, 138, 44, 0, Math.PI * 2);
  ctx.fillStyle = '#fff4d8';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(172, 340, 108, 30, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(48, 22, 44, 0.24)';
  ctx.fill();
  portrait(
    ctx,
    kind,
    palette,
    172,
    346,
    2.15,
    Math.PI * 0.32 + Math.sin(time * 0.5) * 0.25,
    time,
    open
  );
  ctx.restore();
  if (!open) {
    ctx.fillStyle = 'rgba(42, 18, 48, 0.55)';
    ctx.fillRect(25, 75, 294, 324);
    lockIcon(ctx, 172, 210);
    text(ctx, LOCKS[kind]!.text, 172, 256, 16, CREAM, 'center', 900);
  }

  // The sheet.
  slab(ctx, 340, 72, 438, 330);
  text(ctx, kit.name, 358, 106, 27, CREAM, 'left', 900);
  text(
    ctx,
    `${kit.title}  |  ${kit.style}`,
    358,
    128,
    14,
    '#8fe3d8',
    'left',
    700
  );
  text(ctx, kit.passive.name.toUpperCase(), 358, 158, 13, MUTED, 'left', 900);
  paragraph(ctx, kit.passive.text, 358, 176, 404, 14, CREAM, 'left');
  text(
    ctx,
    `SIGNATURE: ${kit.signature.name.toUpperCase()}`,
    358,
    222,
    13,
    MUTED,
    'left',
    900
  );
  paragraph(ctx, kit.signature.text, 358, 240, 404, 14, CREAM, 'left');

  const bars: Array<[string, number]> = [
    ['Power', kit.rating.power],
    ['Speed', kit.rating.speed],
    ['Reach', kit.rating.reach],
    ['Ease', kit.rating.ease],
  ];
  bars.forEach(([name, n], i) => {
    const x = 358 + (i % 2) * 210;
    const y = 288 + Math.floor(i / 2) * 22;
    text(ctx, name, x, y, 13, MUTED, 'left', 700);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < n ? CREAM : '#5d4263';
      ctx.fillRect(x + 56 + k * 36, y - 10, 30, 9);
    }
  });

  const next = LEVEL_XP[level];
  const from = LEVEL_XP[level - 1];
  text(ctx, `Mastery ${level}`, 358, 346, 15, CREAM, 'left', 900);
  meter(
    ctx,
    452,
    337,
    308,
    9,
    next ? (p.xp[kind] - from) / (next - from) : 1,
    TEAL
  );
  const reward = MASTERY_REWARDS.find(r => r.level > level);
  text(
    ctx,
    reward ? `Level ${reward.level}: ${reward.text}` : 'Fully mastered',
    358,
    368,
    13,
    MUTED,
    'left'
  );
  const kept = keepsakes(kind, level)
    .map(id => boonById(id)?.name)
    .join(', ');
  text(
    ctx,
    kept ? `Carries: ${kept}` : 'No keepsake yet',
    358,
    389,
    13,
    kept ? '#8fe3d8' : MUTED,
    'left'
  );

  KIND_IDS.forEach((id, i) => {
    const x = tileX(i);
    const chosen = p.fighter === id;
    const free = unlocked(id, p.totals);
    slab(
      ctx,
      x,
      418,
      116,
      100,
      chosen ? '#7a2f5c' : '#3b2344',
      focus === id
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, 420, 112, 96);
    ctx.clip();
    if (!free) ctx.globalAlpha = 0.35;
    portrait(
      ctx,
      id,
      playerPalette(id, p.colours[id] ?? 0),
      x + 58,
      499,
      0.86,
      Math.PI * 0.35,
      time,
      false
    );
    ctx.restore();
    if (!free) lockIcon(ctx, x + 58, 458);
    ctx.fillStyle = INK;
    ctx.fillRect(x + 2, 501, 112, 15);
    text(
      ctx,
      KITS[id].name.split(' ')[0].toUpperCase(),
      x + 58,
      513,
      13,
      chosen ? CREAM : MUTED,
      'center',
      900
    );
  });

  const button = (id: string, x: number, w: number, label: string) => {
    const on = focus === id;
    slab(ctx, x, 536, w, 42, on ? '#7a2f5c' : INK, on);
    text(ctx, label, x + w / 2, 563, 17, CREAM, 'center', 900);
  };
  button('back', 22, 130, 'BACK');
  button(
    'colours',
    168,
    232,
    paletteCount(level) > 1 ? `COLOURS ${colour + 1}` : 'COLOURS: MASTERY 2'
  );
  button('fight', 558, 220, open ? 'FIGHT' : 'LOCKED');
  text(ctx, mode.toUpperCase(), 478, 563, 14, MUTED, 'center', 800);
}

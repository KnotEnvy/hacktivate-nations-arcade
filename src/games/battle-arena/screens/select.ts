// Choosing a fighter: a large rehearsal of their moves beside what makes them
// different, how far they have been mastered, and which moves they bring.

import { idleTime } from '@/games/shared/fx/comfort';
import { ALTERNATES } from '../content/alternates';
import { KIND_IDS, KITS } from '../content/fighters';
import {
  HEAVY_LEVEL,
  LEVEL_XP,
  LOCKS,
  masteryLevel,
  paletteCount,
  SPECIAL_LEVEL,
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
import { CREAM, INK, upright } from '../render/view';
import type { Progress } from '../save/progress';
import type { KindId } from '../sim/types';
import type { Hot } from './menu';
import { portrait } from './portrait';
import { drawSelectTall, selectHotsTall } from './tall';

const tileX = (i: number) => 22 + i * 128;
const HEAVY = { x: 296, y: 278, w: 236, h: 106 };
const SPECIAL = { x: 542, y: 278, w: 236, h: 106 };

export const selectHots = (): Hot[] =>
  upright() ? selectHotsTall() : wideHots();

const wideHots = (): Hot[] => [
  { id: 'heavy', ...HEAVY },
  { id: 'special', ...SPECIAL },
  ...KIND_IDS.map((id, i) => ({ id, x: tileX(i), y: 396, w: 116, h: 122 })),
  { id: 'back', x: 22, y: 532, w: 148, h: 52 },
  { id: 'colours', x: 186, y: 532, w: 208, h: 52 },
  { id: 'fight', x: 518, y: 532, w: 260, h: 52 },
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
  if (upright()) {
    const who = shownKind(p, focus);
    const heavy = HEAVY_NAMES[who];
    return drawSelectTall(ctx, p, focus, time, mode, who, heavy);
  }
  ctx.fillStyle = 'rgba(42, 18, 48, 0.78)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, mode.toUpperCase(), 400, 46, 34);

  const kind = shownKind(p, focus);
  const kit = KITS[kind];
  const open = unlocked(kind, p.totals);
  const level = masteryLevel(p.xp[kind]);
  const colour = Math.min(p.colours[kind] ?? 0, paletteCount(level) - 1);

  // The stage.
  slab(ctx, 22, 66, 258, 310, '#e8cf9c');
  ctx.save();
  ctx.beginPath();
  ctx.rect(25, 69, 252, 304);
  ctx.clip();
  ctx.fillStyle = '#c4704a';
  ctx.fillRect(22, 66, 258, 106);
  ctx.beginPath();
  ctx.arc(216, 128, 40, 0, Math.PI * 2);
  ctx.fillStyle = '#fff4d8';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(150, 316, 100, 28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(48, 22, 44, 0.24)';
  ctx.fill();
  portrait(
    ctx,
    kind,
    playerPalette(kind, colour),
    150,
    322,
    2.05,
    Math.PI * 0.32 + Math.sin(idleTime(time) * 0.5) * 0.25,
    time,
    open
  );
  ctx.restore();
  if (!open) {
    ctx.fillStyle = 'rgba(42, 18, 48, 0.6)';
    ctx.fillRect(25, 69, 252, 304);
    lockIcon(ctx, 151, 196);
    text(ctx, LOCKS[kind]!.text, 151, 246, 22, CREAM, 'center', 900);
  }

  // The sheet.
  text(ctx, kit.name, 298, 100, 34, CREAM, 'left', 900);
  text(ctx, kit.style, 298, 128, 22, '#8fe3d8', 'left', 700);
  paragraph(ctx, kit.passive.text, 298, 162, 470, 21, CREAM, 'left');

  text(ctx, `Mastery ${level}`, 298, 240, 22, CREAM, 'left', 900);
  const next = LEVEL_XP[level];
  const from = LEVEL_XP[level - 1];
  meter(
    ctx,
    430,
    228,
    344,
    12,
    next ? (p.xp[kind] - from) / (next - from) : 1,
    TEAL
  );
  text(ctx, 'MOVES BROUGHT', 298, 268, 20, MUTED, 'left', 900);

  // The move carried in is never padlocked. The line under it names the other
  // one and what it still takes to earn it.
  const chosen = p.moves[kind] ?? {};
  const slot = (
    id: 'heavy' | 'special',
    box: typeof HEAVY,
    label: string,
    base: string,
    alternate: string,
    needs: number
  ) => {
    const on = focus === id;
    const locked = level < needs;
    const swapped = !locked && !!chosen[id];
    slab(ctx, box.x, box.y, box.w, box.h, on ? '#7a2f5c' : INK, on);
    const left = box.x + 12;
    text(ctx, label, left, box.y + 25, 20, MUTED, 'left', 700);
    const name = swapped ? alternate : base;
    text(ctx, name, left, box.y + 52, 24, CREAM, 'left', 900);
    const other = swapped ? base : alternate;
    if (!locked) {
      const right = box.x + box.w - 12;
      text(ctx, 'SWAP', right, box.y + 25, 20, '#8fe3d8', 'right', 900);
      text(ctx, `or ${other}`, left, box.y + 80, 20, MUTED, 'left', 700);
      return;
    }
    ctx.save();
    ctx.translate(left + 8, box.y + 72);
    ctx.scale(0.65, 0.65);
    lockIcon(ctx, 0, 0);
    ctx.restore();
    text(ctx, other, left + 24, box.y + 79, 20, MUTED, 'left', 900);
    const short = LEVEL_XP[needs - 1] - p.xp[kind];
    const how = `${short} XP to Mastery ${needs}`;
    text(ctx, how, left, box.y + 99, 18, MUTED, 'left', 700);
  };
  const alternates = ALTERNATES[kind];
  slot(
    'heavy',
    HEAVY,
    'Heavy',
    HEAVY_NAMES[kind],
    alternates.heavy.name,
    HEAVY_LEVEL
  );
  slot(
    'special',
    SPECIAL,
    'Signature',
    kit.signature.name,
    alternates.special.script.name,
    SPECIAL_LEVEL
  );

  KIND_IDS.forEach((id, i) => {
    const x = tileX(i);
    const mine = p.fighter === id;
    const free = unlocked(id, p.totals);
    slab(ctx, x, 396, 116, 122, mine ? '#7a2f5c' : '#3b2344', focus === id);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, 398, 112, 92);
    ctx.clip();
    if (!free) ctx.globalAlpha = 0.35;
    portrait(
      ctx,
      id,
      playerPalette(id, p.colours[id] ?? 0),
      x + 58,
      482,
      0.9,
      Math.PI * 0.35,
      time,
      false
    );
    ctx.restore();
    if (!free) lockIcon(ctx, x + 58, 436);
    ctx.fillStyle = INK;
    ctx.fillRect(x + 2, 490, 112, 26);
    text(
      ctx,
      KITS[id].name.split(' ')[0],
      x + 58,
      511,
      22,
      mine ? CREAM : MUTED,
      'center',
      900
    );
  });

  const button = (id: string, x: number, w: number, label: string) => {
    const on = focus === id;
    slab(ctx, x, 532, w, 52, on ? '#7a2f5c' : INK, on);
    text(ctx, label, x + w / 2, 567, 24, CREAM, 'center', 900);
  };
  button('back', 22, 148, 'BACK');
  button(
    'colours',
    186,
    208,
    paletteCount(level) > 1 ? `COLOUR ${colour + 1}` : 'COLOUR 1'
  );
  button('fight', 518, 260, open ? 'FIGHT' : 'LOCKED');
}

const HEAVY_NAMES: Record<KindId, string> = {
  vela: 'Cleave',
  brugg: 'Slam',
  sable: 'Shadowstep',
  oryx: 'Skewer',
  juno: 'Reel',
  pell: 'Riser',
};

// The big moments, called out across the screen: a boss arriving, changing or
// coming apart, the stage won, the runner down. One card at a time, and the
// weightier moment wins.

import { displayFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW_W } from '../core/constants';
import type { Layout } from './layout';
import { ALLY, AMBER, BONE, DANGER, FOE, INK, SODIUM } from './palette';

type Ctx = CanvasRenderingContext2D;

export type CardKind = 'stage' | 'chain' | 'boss' | 'phase' | 'down' | 'clear' | 'death' | 'over';

/** A card already up only gives way to one at least as weighty. */
const RANK: Record<CardKind, number> = {
  chain: 0,
  stage: 1,
  boss: 2,
  phase: 3,
  down: 4,
  death: 5,
  clear: 6,
  over: 7,
};

export interface Card {
  kind: CardKind;
  title: string;
  sub: string;
  /** A small line above the title. */
  kicker: string;
  age: number;
  life: number;
}

export const card = (kind: CardKind, title: string, sub = '', life = 1.6, kicker = ''): Card => ({
  kind,
  title,
  sub,
  kicker,
  age: 0,
  life,
});

export const outranks = (next: Card, held: Card | null): boolean =>
  !held || held.age >= held.life || RANK[next.kind] >= RANK[held.kind];

const LOOK: Record<CardKind, { ink: string; rule: string; size: number }> = {
  stage: { ink: BONE, rule: '#c9622f', size: 50 },
  chain: { ink: ALLY, rule: ALLY, size: 44 },
  boss: { ink: FOE, rule: FOE, size: 58 },
  phase: { ink: BONE, rule: FOE, size: 50 },
  down: { ink: AMBER, rule: AMBER, size: 60 },
  clear: { ink: BONE, rule: SODIUM, size: 66 },
  death: { ink: DANGER, rule: DANGER, size: 52 },
  over: { ink: DANGER, rule: DANGER, size: 58 },
};

/** Diagonal works stripes along a rule, for the warnings. */
function stripes(ctx: Ctx, y: number, h: number, color: string, shift: number): void {
  ctx.fillStyle = INK;
  ctx.fillRect(0, y, VIEW_W, h);
  ctx.fillStyle = color;
  for (let x = -24 + (shift % 24); x < VIEW_W; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + h, y);
    ctx.lineTo(x + h + 12, y);
    ctx.lineTo(x + 12, y + h);
    ctx.closePath();
    ctx.fill();
  }
}

/** Where a card sits: high in the view, over sky, clear of the footing. */
export const cardY = (layout: Layout): number => (layout.tall ? layout.top + 150 : 190);

export function drawCard(ctx: Ctx, c: Card | null, layout: Layout): void {
  if (!c || c.age >= c.life) return;
  const calm = getPlayerSettings().reducedMotion;
  const look = LOOK[c.kind];
  const fade = Math.max(0, Math.min(1, (c.life - c.age) * 4));
  const enter = calm ? 1 : Math.min(1, c.age / 0.18);
  const y = cardY(layout);
  const size = look.size + (layout.tall && c.kind !== 'chain' ? 4 : 0);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (c.kind === 'chain') {
    // A callout, not a band: the fight carries on under it.
    ctx.globalAlpha = fade;
    const pop = 1 + (1 - enter) * 0.5;
    ctx.translate(VIEW_W / 2, y - 24);
    ctx.scale(pop, pop);
    ctx.font = displayFont(size, 900);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.strokeText(c.title, 0, 0);
    ctx.fillStyle = look.ink;
    ctx.fillText(c.title, 0, 0);
    if (c.sub) {
      ctx.font = sansFont(28, 800);
      ctx.lineWidth = 6;
      ctx.strokeText(c.sub, 0, 36);
      ctx.fillStyle = BONE;
      ctx.fillText(c.sub, 0, 36);
    }
    ctx.restore();
    return;
  }

  const over = c.kicker ? 40 : 0;
  const under = c.sub ? 48 : 12;
  const top = y - size - over;
  const height = size + over + under + 16;
  // The band opens from its middle line, then the words settle into it.
  const open = calm ? 1 : Math.min(1, c.age / 0.12);
  const mid = top + height / 2;
  ctx.globalAlpha = fade * 0.88;
  ctx.fillStyle = '#0c0708';
  ctx.fillRect(0, mid - (height / 2) * open, VIEW_W, height * open);
  ctx.globalAlpha = fade;
  const warning = c.kind === 'boss' || c.kind === 'death' || c.kind === 'over';
  for (const edge of [mid - (height / 2) * open - 5, mid + (height / 2) * open - 3]) {
    if (warning) {
      stripes(ctx, edge, 8, look.rule, calm ? 0 : c.age * 60 * (edge < mid ? 1 : -1));
    } else {
      ctx.fillStyle = look.rule;
      ctx.fillRect(0, edge + 3, VIEW_W, 3);
    }
  }
  if (open < 1) {
    ctx.restore();
    return;
  }

  const slide = (1 - enter) * 60;
  if (c.kicker) {
    ctx.font = sansFont(28, 800);
    ctx.fillStyle = look.rule;
    ctx.fillText(c.kicker, VIEW_W / 2 - slide, y - size + 2);
  }
  ctx.font = displayFont(size, 900);
  const width = ctx.measureText(c.title).width;
  const fit = Math.min(1, (VIEW_W - 40) / width);
  ctx.save();
  ctx.translate(VIEW_W / 2 + slide, y);
  ctx.scale(fit * (1 + (1 - enter) * 0.25), 1 + (1 - enter) * 0.25);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.strokeText(c.title, 0, 0);
  ctx.fillStyle = look.ink;
  ctx.fillText(c.title, 0, 0);
  ctx.restore();
  if (c.sub) {
    ctx.font = sansFont(28, 700);
    ctx.fillStyle = BONE;
    ctx.fillText(c.sub, VIEW_W / 2 - slide, y + 40, VIEW_W - 30);
  }
  ctx.restore();
}

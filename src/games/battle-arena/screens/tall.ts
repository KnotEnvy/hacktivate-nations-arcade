// The title, the fighter select and the trials on an upright phone: the same
// choices in the same order, stacked down the screen with large portraits and
// buttons a thumb can hit.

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
import { TRIALS } from '../content/trials';
import { playerPalette } from '../render/palettes';
import {
  fit,
  headline,
  lockIcon,
  meter,
  MUTED,
  paragraph,
  slab,
  TEAL,
  text,
} from '../render/ui';
import { CREAM, INK, view } from '../render/view';
import type { Progress } from '../save/progress';
import type { KindId } from '../sim/types';
import type { Hot } from './menu';
import { portrait } from './portrait';

const FOCUSED = '#7a2f5c';

/** A button as large as a thumb, its words in the middle of it. */
export function tallButton(
  ctx: CanvasRenderingContext2D,
  h: Hot,
  label: string,
  on: boolean,
  size = 36,
  lit: string = FOCUSED
): void {
  slab(ctx, h.x, h.y, h.w, h.h, on ? lit : INK, on, 14);
  const ink = on && lit === TEAL ? INK : CREAM;
  const y = h.y + h.h / 2 + size * 0.36;
  const s = fit(label, h.w - 16, size);
  text(ctx, label, h.x + h.w / 2, y, s, ink, 'center', 900);
}

// ------------------------------------------------------------------ title ----

function titleLayout(p: Progress) {
  const H = view.height;
  const chips = H - 170;
  const bottom = chips - 22;
  const resume = p.checkpoint ? 128 : 0;
  const high = Math.min(200, Math.floor((bottom - 196 - resume - 16) / 2));
  const cards = bottom - high * 2 - 16;
  return { chips, cards, high, resume: cards - 128 };
}

export function titleHotsTall(p: Progress, ids: string[]): Hot[] {
  const m = titleLayout(p);
  return [
    ...(p.checkpoint
      ? [{ id: 'continue', x: 16, y: m.resume, w: 768, h: 112 }]
      : []),
    ...ids.map((id, i) => ({
      id,
      x: 16 + (i % 2) * 392,
      y: m.cards + Math.floor(i / 2) * (m.high + 16),
      w: 376,
      h: m.high,
    })),
    ...['difficulty', 'lockOn', 'damageAssist'].map((id, i) => ({
      id,
      x: 16 + i * 260,
      y: m.chips,
      w: 248,
      h: 110,
    })),
  ];
}

export interface TitleWords {
  cards: Array<{ id: string; name: string; line: string; best: string }>;
  resume: string;
  chips: string[];
  difficulty: string;
}

export function drawTitleTall(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number,
  words: TitleWords
): void {
  const H = view.height;
  const hots = titleHotsTall(
    p,
    words.cards.map(c => c.id)
  );
  const m = titleLayout(p);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.28)';
  ctx.fillRect(0, 0, 800, H);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.62)';
  const dark = (p.checkpoint ? m.resume : m.cards) - 20;
  ctx.fillRect(0, dark, 800, H - dark);

  headline(ctx, 'BATTLE ARENA', 400, 106, 88);
  slab(ctx, 180, 130, 440, 52);
  text(ctx, 'LAST FIGHTER STANDING', 400, 167, 30, CREAM, 'center', 900);

  for (const h of hots) {
    const on = focus === h.id;
    if (h.id === 'continue') {
      slab(ctx, h.x, h.y, h.w, h.h, on ? TEAL : FOCUSED, on, 14);
      const ink = on ? INK : CREAM;
      text(ctx, words.resume, 400, h.y + 52, 40, ink, 'center', 900);
      const who = KITS[p.checkpoint!.kind].name;
      text(ctx, who, 400, h.y + 94, 30, ink, 'center', 700);
      continue;
    }
    const card = words.cards.find(c => c.id === h.id);
    if (!card) continue;
    const y = h.y + (on ? Math.sin(idleTime(time) * 4) * 1.5 - 2 : 0);
    slab(ctx, h.x, y, h.w, h.h, on ? FOCUSED : INK, on, 14);
    const size = fit(card.name, h.w - 36, 44);
    text(ctx, card.name, h.x + 20, y + h.h * 0.36, size, CREAM, 'left', 900);
    text(ctx, card.line, h.x + 20, y + h.h * 0.64, 30, MUTED, 'left', 600);
    const right = h.x + h.w - 18;
    text(ctx, card.best, right, y + h.h - 14, 30, '#8fe3d8', 'right', 900);
  }

  ['difficulty', 'lockOn', 'damageAssist'].forEach((id, i) => {
    const h = hots.find(b => b.id === id)!;
    tallButton(ctx, h, words.chips[i], focus === id, 32);
  });
  text(ctx, words.difficulty, 400, H - 20, 29, MUTED, 'center', 600);
}

// ----------------------------------------------------------------- select ----

function selectLayout() {
  const H = view.height;
  // Room for two rows of portraits and a full-width stage.
  const roomy = H >= 1200;
  const buttons = H - 124;
  const high = roomy ? 168 : 150;
  const tiles = buttons - 14 - (roomy ? high * 2 + 12 : high);
  const slots = tiles - 16 - 158;
  return { roomy, buttons, tiles, high, slots };
}

export function selectHotsTall(): Hot[] {
  const m = selectLayout();
  return [
    { id: 'heavy', x: 12, y: m.slots, w: 382, h: 158 },
    { id: 'special', x: 406, y: m.slots, w: 382, h: 158 },
    ...KIND_IDS.map((id, i) =>
      m.roomy
        ? {
            id,
            x: 12 + (i % 3) * 262,
            y: m.tiles + Math.floor(i / 3) * (m.high + 12),
            w: 252,
            h: m.high,
          }
        : { id, x: 12 + i * 130, y: m.tiles, w: 124, h: m.high }
    ),
    { id: 'back', x: 12, y: m.buttons, w: 200, h: 110 },
    { id: 'colours', x: 226, y: m.buttons, w: 250, h: 110 },
    { id: 'fight', x: 490, y: m.buttons, w: 298, h: 110 },
  ];
}

export function drawSelectTall(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number,
  mode: string,
  kind: KindId,
  heavyName: string
): void {
  const m = selectLayout();
  const hots = selectHotsTall();
  const at = (id: string) => hots.find(h => h.id === id)!;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.8)';
  ctx.fillRect(0, 0, 800, view.height);
  headline(ctx, mode.toUpperCase(), 400, 58, 48);

  const kit = KITS[kind];
  const open = unlocked(kind, p.totals);
  const level = masteryLevel(p.xp[kind]);
  const colour = Math.min(p.colours[kind] ?? 0, paletteCount(level) - 1);

  // The stage: as large as the screen allows.
  const room = m.slots - 16 - 76;
  const stage = m.roomy
    ? { x: 12, y: 76, w: 776, h: room - 224 }
    : { x: 12, y: 76, w: 250, h: room };
  const cx = stage.x + stage.w / 2;
  const floor = stage.y + stage.h * 0.84;
  slab(ctx, stage.x, stage.y, stage.w, stage.h, '#e8cf9c', false, 14);
  ctx.save();
  ctx.beginPath();
  ctx.rect(stage.x + 3, stage.y + 3, stage.w - 6, stage.h - 6);
  ctx.clip();
  ctx.fillStyle = '#c4704a';
  ctx.fillRect(stage.x, stage.y, stage.w, stage.h * 0.34);
  ctx.beginPath();
  ctx.arc(
    stage.x + stage.w * 0.76,
    stage.y + stage.h * 0.24,
    Math.min(70, stage.w * 0.14),
    0,
    Math.PI * 2
  );
  ctx.fillStyle = '#fff4d8';
  ctx.fill();
  // Room above the head for a raised blade and the salute.
  const scale = Math.min(stage.h / 128, stage.w / 82);
  ctx.beginPath();
  ctx.ellipse(cx, floor - 4, scale * 40, scale * 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(48, 22, 44, 0.24)';
  ctx.fill();
  portrait(
    ctx,
    kind,
    playerPalette(kind, colour),
    cx,
    floor,
    scale,
    Math.PI * 0.32 + Math.sin(idleTime(time) * 0.5) * 0.25,
    time,
    open
  );
  ctx.restore();
  if (!open) {
    ctx.fillStyle = 'rgba(42, 18, 48, 0.64)';
    ctx.fillRect(stage.x + 3, stage.y + 3, stage.w - 6, stage.h - 6);
    const mid = stage.y + stage.h / 2;
    lockIcon(ctx, cx, mid - 40);
    paragraph(ctx, LOCKS[kind]!.text, cx, mid + 10, stage.w - 20, 30, CREAM);
  }

  // The sheet: beside the stage, or under it.
  const x = m.roomy ? 20 : 280;
  const wide = m.roomy ? 760 : 506;
  const top = m.roomy ? stage.y + stage.h + 8 : stage.y;
  const size = fit(kit.name, wide, 46);
  text(ctx, kit.name, x, top + 40, size, CREAM, 'left', 900);
  text(ctx, kit.style, x, top + 76, 30, '#8fe3d8', 'left', 700);
  paragraph(ctx, kit.passive.text, x, top + 112, wide, 29, CREAM, 'left');
  const bar = m.roomy ? top + 196 : Math.max(top + 218, stage.y + room - 30);
  text(ctx, `Mastery ${level}`, x, bar + 10, 30, CREAM, 'left', 900);
  const next = LEVEL_XP[level];
  const from = LEVEL_XP[level - 1];
  meter(
    ctx,
    x + 180,
    bar - 8,
    wide - 186,
    18,
    next ? (p.xp[kind] - from) / (next - from) : 1,
    TEAL
  );

  const chosen = p.moves[kind] ?? {};
  const slot = (
    id: 'heavy' | 'special',
    label: string,
    base: string,
    alternate: string,
    needs: number
  ) => {
    const b = at(id);
    const on = focus === id;
    const locked = level < needs;
    const swapped = !locked && !!chosen[id];
    slab(ctx, b.x, b.y, b.w, b.h, on ? FOCUSED : INK, on, 14);
    const left = b.x + 16;
    text(ctx, label, left, b.y + 34, 28, MUTED, 'left', 700);
    const name = swapped ? alternate : base;
    const big = fit(name, b.w - 30, 38);
    text(ctx, name, left, b.y + 76, big, CREAM, 'left', 900);
    const other = swapped ? base : alternate;
    if (!locked) {
      const right = b.x + b.w - 16;
      text(ctx, 'SWAP', right, b.y + 34, 28, '#8fe3d8', 'right', 900);
      text(ctx, `or ${other}`, left, b.y + 130, 29, MUTED, 'left', 700);
      return;
    }
    lockIcon(ctx, left + 10, b.y + 104);
    text(ctx, other, left + 32, b.y + 114, 29, MUTED, 'left', 900);
    const short = LEVEL_XP[needs - 1] - p.xp[kind];
    const how = `${short} XP: Mastery ${needs}`;
    text(ctx, how, left, b.y + 148, 28, MUTED, 'left', 700);
  };
  const alternates = ALTERNATES[kind];
  slot('heavy', 'Heavy', heavyName, alternates.heavy.name, HEAVY_LEVEL);
  slot(
    'special',
    'Signature',
    kit.signature.name,
    alternates.special.script.name,
    SPECIAL_LEVEL
  );

  KIND_IDS.forEach(id => {
    const b = at(id);
    const mine = p.fighter === id;
    const free = unlocked(id, p.totals);
    slab(ctx, b.x, b.y, b.w, b.h, mine ? FOCUSED : '#3b2344', focus === id);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 38);
    ctx.clip();
    if (!free) ctx.globalAlpha = 0.35;
    portrait(
      ctx,
      id,
      playerPalette(id, p.colours[id] ?? 0),
      b.x + b.w / 2,
      b.y + b.h - 40,
      m.roomy ? 1.4 : 1.12,
      Math.PI * 0.35,
      time,
      false
    );
    ctx.restore();
    if (!free) lockIcon(ctx, b.x + b.w / 2, b.y + b.h / 2 - 28);
    ctx.fillStyle = INK;
    ctx.fillRect(b.x + 2, b.y + b.h - 38, b.w - 4, 36);
    const first = KITS[id].name.split(' ')[0];
    const ink = mine ? CREAM : MUTED;
    text(ctx, first, b.x + b.w / 2, b.y + b.h - 10, 30, ink, 'center', 900);
  });

  tallButton(ctx, at('back'), 'BACK', focus === 'back');
  tallButton(
    ctx,
    at('colours'),
    paletteCount(level) > 1 ? `COLOUR ${colour + 1}` : 'COLOUR 1',
    focus === 'colours'
  );
  const go = at('fight');
  tallButton(ctx, go, open ? 'FIGHT' : 'LOCKED', focus === 'fight', 46);
}

// ----------------------------------------------------------------- trials ----

export function trialHotsTall(): Hot[] {
  const H = view.height;
  const row = Math.min(176, Math.floor((H - 138 - 86) / 6));
  return [
    ...TRIALS.map((t, i) => ({
      id: t.id,
      x: 8 + (i % 2) * 396,
      y: 86 + Math.floor(i / 2) * row,
      w: 388,
      h: row - 10,
    })),
    { id: 'back', x: 240, y: H - 124, w: 320, h: 110 },
  ];
}

export function drawTrialsTall(
  ctx: CanvasRenderingContext2D,
  p: Progress,
  focus: string,
  time: number
): void {
  const hots = trialHotsTall();
  ctx.fillStyle = 'rgba(42, 18, 48, 0.86)';
  ctx.fillRect(0, 0, 800, view.height);
  headline(ctx, `TRIALS ${p.trials.length}/${TRIALS.length}`, 400, 60, 48);

  TRIALS.forEach((trial, i) => {
    const b = hots[i];
    const on = focus === trial.id;
    const done = p.trials.includes(trial.id);
    slab(ctx, b.x, b.y, b.w, b.h, on ? FOCUSED : INK, on, 12);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x + 4, b.y + 4, 64, b.h - 8);
    ctx.clip();
    portrait(
      ctx,
      trial.fighter,
      playerPalette(trial.fighter, p.colours[trial.fighter] ?? 0),
      b.x + 35,
      b.y + b.h / 2 + 40,
      0.98,
      Math.PI * 0.35,
      time,
      false
    );
    ctx.restore();
    const x = b.x + 70;
    const mid = b.y + b.h / 2;
    const size = fit(trial.name, b.w - 74, 31);
    text(ctx, trial.name, x, mid - 6, size, CREAM, 'left', 900);
    const who = KITS[trial.fighter].name.split(' ')[0];
    text(ctx, who, x, mid + 32, 28, MUTED, 'left', 600);
    // A drawn tick, plus the word, so it never rests on colour.
    if (done) {
      const right = b.x + b.w - 14;
      text(ctx, 'PASSED', right, mid + 32, 28, '#8fe3d8', 'right', 900);
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(right - 156, mid + 22);
      ctx.lineTo(right - 144, mid + 34);
      ctx.lineTo(right - 126, mid + 8);
      ctx.stroke();
    }
  });

  const back = hots[hots.length - 1];
  tallButton(ctx, back, 'BACK', focus === 'back', 40, TEAL);
}

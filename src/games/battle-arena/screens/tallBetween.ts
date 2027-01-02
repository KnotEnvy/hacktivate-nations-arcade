// Between bouts on an upright phone: the call to the sand, the verdict, the
// boon draft, the bracket, the ending card and the reckoning. Stacked, large,
// and at least 42 units once the run has ended and the shell shrinks it.

import { getPlayerSettings } from '@/lib/playerSettings';
import { ARENAS } from '../content/arenas';
import { BOSSES } from '../content/bosses';
import { schoolCount, SCHOOLS, type Boon, type School } from '../content/boons';
import { KITS } from '../content/fighters';
import { PATHS } from '../content/paths';
import { playerPalette, rivalPalette } from '../render/palettes';
import {
  fit,
  headline,
  meter,
  MUTED,
  paragraph,
  schoolIcon,
  slab,
  TEAL,
  text,
} from '../render/ui';
import { CREAM, INK, view } from '../render/view';
import { TOURNAMENT_ROUNDS, type BoutPlan, type Run } from '../sim/run';
import type { KindId } from '../sim/types';
import type { Summary } from './between';
import type { Hot } from './menu';
import { portrait } from './portrait';
import { tallButton } from './tall';

/** A headline as large as will fit the width. */
const title = (
  ctx: CanvasRenderingContext2D,
  value: string,
  y: number,
  size: number
): void => {
  const s = Math.min(size, Math.floor(760 / (value.length * 0.66)));
  headline(ctx, value, 400, y, s);
};

// ------------------------------------------------------------------ intro ----

const goBox = (): Hot => ({
  id: 'go',
  x: 140,
  y: view.height - 138,
  w: 520,
  h: 118,
});

export function drawIntroTall(
  ctx: CanvasRenderingContext2D,
  plan: BoutPlan,
  age: number,
  time: number
): void {
  const H = view.height;
  const calm = getPlayerSettings().reducedMotion;
  const k = calm ? 1 : Math.min(1, age / 0.25);
  const slide = (1 - k) * (1 - k) * 500;
  ctx.fillStyle = `rgba(42, 18, 48, ${0.7 * k})`;
  ctx.fillRect(0, 0, 800, H);
  title(ctx, plan.title.toUpperCase(), 92, 68);
  const arena = ARENAS[plan.arena];
  text(ctx, plan.subtitle, 400 + slide, 140, 32, CREAM, 'center', 800);
  text(ctx, arena.name, 400 - slide, 180, 30, MUTED, 'center', 800);
  ctx.save();
  ctx.translate(slide, 0);
  paragraph(ctx, plan.call, 400, 228, 750, 36, '#8fe3d8');
  ctx.restore();

  const trial = plan.subtitle === 'Trial';
  const from = 290;
  const to = H - (trial ? 156 : 236);
  const room = to - from;

  if (plan.scene) {
    const s = plan.scene;
    const tall = Math.min(520, room - 200);
    const y = from + (room - tall - 200) / 2;
    slab(ctx, 20 + slide, y, 760, tall + 196, INK, false, 16);
    ctx.save();
    ctx.beginPath();
    ctx.rect(24 + slide, y + 4, 752, tall);
    ctx.clip();
    ctx.fillStyle = '#5c1f33';
    ctx.fillRect(24 + slide, y + 4, 752, tall);
    ctx.beginPath();
    ctx.arc(400 + slide, y + tall * 0.44, tall * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 244, 216, 0.18)';
    ctx.fill();
    portrait(
      ctx,
      s.kind,
      rivalPalette(s.kind, 2, s.champion ?? null),
      400 + slide,
      y + tall - 8,
      tall / 104,
      Math.PI * 0.4,
      time,
      false,
      s.champion ? BOSSES[s.champion].crest : null
    );
    ctx.restore();
    const below = y + tall;
    text(ctx, s.speaker, 400 + slide, below + 48, 40, '#8fe3d8', 'center', 900);
    let line = below + 98;
    for (const words of s.lines) {
      const used = paragraph(ctx, words, 400 + slide, line, 720, 32, CREAM);
      line += used * 38 + 12;
    }
  } else {
    const all = [
      ...plan.rivals,
      ...plan.waves.flatMap(w => w.rivals),
      ...plan.reserve,
    ].slice(0, 7);
    const cols = all.length <= 1 ? 1 : all.length <= 4 ? 2 : 3;
    const rows = Math.ceil(all.length / cols);
    const wide = 760 / cols;
    const tall = Math.min(380, Math.floor(room / rows));
    const top = from + (room - tall * rows) / 2;
    all.forEach((r, i) => {
      const row = Math.floor(i / cols);
      // A short last row sits in the middle.
      const here = Math.min(cols, all.length - row * cols);
      const left = 400 - (here * wide) / 2 + (i % cols) * wide;
      const y = top + row * tall + (1 - k) * 60;
      const champ = r.boss ?? null;
      const fill = champ ? '#3a1630' : INK;
      slab(ctx, left + 8, y + 6, wide - 16, tall - 14, fill, false, 14);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left + 10, y + 8, wide - 20, tall - 60);
      ctx.clip();
      portrait(
        ctx,
        r.entrant.kind,
        rivalPalette(r.entrant.kind, r.entrant.variant, champ),
        left + wide / 2,
        y + tall - 88,
        Math.min(wide / 110, (tall - 70) / 112) * (champ ? 1 : 0.92),
        Math.PI * 0.42,
        time,
        false,
        champ ? BOSSES[champ].crest : null
      );
      ctx.restore();
      const name = r.entrant.name;
      const size = fit(name, wide - 28, 36);
      text(
        ctx,
        name,
        left + wide / 2,
        y + tall - 24,
        size,
        CREAM,
        'center',
        900
      );
    });
  }
  if (!trial) {
    paragraph(ctx, arena.warning, 400, H - 200, 740, 30, '#ffc9b8');
  }
  if (age > 0.4) tallButton(ctx, goBox(), 'TO THE SAND', true, 46, TEAL);
}

// ---------------------------------------------------------------- verdict ----

export function drawVerdictTall(
  ctx: CanvasRenderingContext2D,
  won: boolean,
  age: number,
  line: string
): void {
  const k = getPlayerSettings().reducedMotion ? 1 : Math.min(1, age / 0.22);
  ctx.save();
  ctx.translate(400, (view.top + view.bottom) / 2 - 80);
  ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
  ctx.globalAlpha = k;
  const fill = won ? '#1f5f5a' : '#5c1f33';
  slab(ctx, -388, -140, 776, 280, fill, false, 20);
  headline(ctx, won ? 'VICTORY' : 'FELLED', 0, 6, 138, CREAM, INK);
  paragraph(ctx, line, 0, 70, 730, 36, CREAM);
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ draft ----

function draftLayout() {
  const H = view.height;
  const strip = H - 130;
  const from = 134;
  const high = Math.min(310, Math.floor((strip - 16 - from - 28) / 3));
  const top = from + (strip - 16 - from - high * 3 - 28) / 2;
  return { strip, high, top };
}

export function draftHotsTall(boons: Boon[]): Hot[] {
  const m = draftLayout();
  return boons.map((b, i) => ({
    id: b.id,
    x: 14,
    y: m.top + i * (m.high + 14),
    w: 772,
    h: m.high,
  }));
}

export function drawDraftTall(
  ctx: CanvasRenderingContext2D,
  run: Run,
  boons: Boon[],
  focus: string,
  age: number
): void {
  const m = draftLayout();
  ctx.fillStyle = 'rgba(42, 18, 48, 0.88)';
  ctx.fillRect(0, 0, 800, view.height);
  headline(ctx, 'TAKE A BOON', 400, 70, 58);
  const health = `Health ${Math.round(run.hp * 100)}%`;
  text(ctx, health, 400, 114, 32, MUTED, 'center', 800);
  const calm = getPlayerSettings().reducedMotion;
  draftHotsTall(boons).forEach((h, i) => {
    const boon = boons[i];
    const on = focus === boon.id;
    const rise = calm ? 0 : Math.max(0, 1 - (age - i * 0.07) / 0.2);
    const x = h.x + rise * rise * 500;
    const school = SCHOOLS[boon.school];
    slab(ctx, x, h.y, h.w, h.h, on ? '#5a2b55' : INK, on, 14);
    ctx.fillStyle = school.color;
    ctx.fillRect(x + 12, h.y + 12, 156, h.h - 24);
    schoolIcon(ctx, boon.school, x + 90, h.y + h.h / 2, 52, CREAM);
    const left = x + 188;
    const roomy = h.h >= 220;
    const named = fit(boon.name, 560, roomy ? 54 : 42);
    const top = h.y + (roomy ? 70 : 48);
    text(ctx, boon.name, left, top, named, CREAM, 'left', 900);
    const words = roomy ? 39 : 31;
    const first = top + (roomy ? 60 : 40);
    paragraph(ctx, boon.text, left, first, 566, words, CREAM, 'left');
    const have = schoolCount(run.boons, boon.school);
    const count = `${school.name} ${Math.min(3, have + 1)}/3`;
    text(ctx, count, left, h.y + h.h - 14, 31, school.color, 'left', 900);
    if (have + 1 === 3) {
      const wakes = `Wakes ${school.oath.name}`;
      const right = x + h.w - 16;
      text(ctx, wakes, right, h.y + h.h - 14, 29, CREAM, 'right', 800);
    }
  });
  (Object.keys(SCHOOLS) as School[]).forEach((school, i) => {
    const x = 14 + i * 156;
    const y = m.strip;
    const n = schoolCount(run.boons, school);
    const s = SCHOOLS[school];
    slab(ctx, x, y, 148, 112, n >= 3 ? '#5a2b55' : INK, false, 12);
    schoolIcon(ctx, school, x + 74, y + 28, 17, s.color);
    text(ctx, s.name, x + 74, y + 74, 30, CREAM, 'center', 900);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < n ? s.color : '#5d4263';
      ctx.fillRect(x + 17 + k * 39, y + 86, 35, 14);
    }
  });
}

// ---------------------------------------------------------------- bracket ----

export const bracketHotsTall = (): Hot[] => [
  { id: 'go', x: 200, y: view.height - 134, w: 400, h: 116 },
];

export function drawBracketTall(
  ctx: CanvasRenderingContext2D,
  run: Run,
  focus: string,
  colour: number
): void {
  const H = view.height;
  const bracket = run.bracket!;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.9)';
  ctx.fillRect(0, 0, 800, H);
  const stage = Math.min(2, bracket.rounds.length - 1);
  headline(ctx, TOURNAMENT_ROUNDS[stage].toUpperCase(), 400, 64, 52);
  const note =
    stage === 2
      ? `Best of three: ${run.series.won} - ${run.series.lost}`
      : 'One fall decides it';
  text(ctx, note, 400, 110, 32, '#8fe3d8', 'center', 900);
  const cols = [8, 214, 420, 626];
  const widths = [188, 188, 188, 166];
  const from = 134;
  const all = H - 156 - from;
  for (let col = 0; col < 4; col++) {
    const slots = 8 >> col;
    const round = bracket.rounds[col];
    for (let i = 0; i < slots; i++) {
      const span = all / slots;
      const high = Math.min(92, all / 8 - 10);
      const mid = from + span * i + span / 2;
      const y = mid - high / 2;
      const x = cols[col];
      const w = widths[col];
      const who = round?.[i];
      const mine = who === 0;
      const next = bracket.rounds[col + 1];
      const out = who !== undefined && !!next && !next.includes(who);
      if (col < 3) {
        const nextSpan = all / (slots / 2);
        const ny = from + nextSpan * Math.floor(i / 2) + nextSpan / 2;
        ctx.strokeStyle = next?.includes(who ?? -1) ? TEAL : '#6b4c70';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + w, mid);
        ctx.lineTo(x + w + 9, mid);
        ctx.lineTo(x + w + 9, ny);
        ctx.lineTo(cols[col + 1], ny);
        ctx.stroke();
      }
      slab(ctx, x, y, w, high, mine ? '#7a2f5c' : INK, false, 9);
      if (who === undefined) {
        const blank = col === 3 ? 'Crown' : '?';
        text(ctx, blank, x + w / 2, mid + 11, 32, MUTED);
        continue;
      }
      const e = bracket.entrants[who];
      const paint = mine
        ? playerPalette(e.kind, colour)
        : rivalPalette(e.kind, e.variant, null);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3, y + 3, 48, high - 6);
      ctx.clip();
      portrait(ctx, e.kind, paint, x + 27, mid + 46, 1.18, 1.1, 0, false);
      ctx.restore();
      ctx.globalAlpha = out ? 0.42 : 1;
      const name = mine ? 'YOU' : e.name;
      const size = fit(name, w - 58, 30);
      text(ctx, name, x + 54, mid + 10, size, CREAM, 'left', 900);
      // Struck through, so a loss does not rest on fading alone.
      if (out) {
        ctx.fillStyle = CREAM;
        ctx.fillRect(x + 52, mid, w - 66, 4);
      }
      ctx.globalAlpha = 1;
    }
  }
  tallButton(ctx, bracketHotsTall()[0], 'FIGHT', focus === 'go', 48, TEAL);
}

// ----------------------------------------------------------------- ending ----

export const endingHotsTall = (): Hot[] => [
  { id: 'on', x: 140, y: view.height - 136, w: 520, h: 116 },
];

export function drawEndingTall(
  ctx: CanvasRenderingContext2D,
  kind: KindId,
  colour: number,
  age: number,
  time: number,
  focus: string
): void {
  const H = view.height;
  const ending = PATHS[kind].ending;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.92)';
  ctx.fillRect(0, 0, 800, H);
  title(ctx, ending.title, 96, 70);
  const high = Math.max(260, Math.min(700, H - 620));
  const y = 134;
  slab(ctx, 90, y, 620, high, '#e8cf9c', false, 16);
  ctx.save();
  ctx.beginPath();
  ctx.rect(94, y + 4, 612, high - 8);
  ctx.clip();
  ctx.fillStyle = '#c4704a';
  ctx.fillRect(94, y + 4, 612, high * 0.38);
  ctx.beginPath();
  ctx.arc(400, y + high * 0.4, high * 0.28, Math.PI, 0);
  ctx.fillStyle = '#fff4d8';
  ctx.fill();
  portrait(
    ctx,
    kind,
    playerPalette(kind, colour),
    400,
    y + high * 0.9,
    high / 116,
    Math.PI * 0.4,
    time,
    true
  );
  ctx.restore();
  text(ctx, KITS[kind].name, 400, y + high + 44, 34, '#8fe3d8', 'center', 900);
  let line = y + high + 100;
  ending.lines.forEach((words, i) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, (age - 0.4 - i * 0.7) / 0.5));
    line += paragraph(ctx, words, 400, line, 750, 36, CREAM) * 41 + 12;
  });
  ctx.globalAlpha = 1;
  if (age > 1.5) {
    const on = focus === 'on';
    tallButton(ctx, endingHotsTall()[0], 'TAKE THE CROWN', on, 44, TEAL);
  }
}

// ---------------------------------------------------------------- results ----

export function resultsHotsTall(s: Summary): Hot[] {
  const y = view.height - 134;
  return s.trial
    ? ['retry', 'next', 'done'].map((id, i) => ({
        id,
        x: 12 + i * 262,
        y,
        w: 252,
        h: 116,
      }))
    : [{ id: 'done', x: 140, y, w: 520, h: 116 }];
}

export function drawResultsTall(
  ctx: CanvasRenderingContext2D,
  s: Summary,
  focus: string,
  age: number,
  live: boolean
): void {
  const H = view.height;
  const short = H < 960;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.92)';
  ctx.fillRect(0, 0, 800, H);
  const high = short ? 124 : 158;
  // The reckoning sits in the middle of whatever room it has.
  const unlocks = Math.min(2, s.unlocks.length);
  const deep = 112 + 2 * (high + 10) + 162 + 100 + unlocks * 70;
  const spare = H - (live ? 150 : 0) - deep;
  ctx.save();
  ctx.translate(0, Math.max(0, Math.min(150, spare / 2)));
  title(ctx, s.headline.toUpperCase(), 84, 70);

  s.stats.slice(0, 4).forEach(([name, value], i) => {
    const x = 14 + (i % 2) * 392;
    const y = 112 + Math.floor(i / 2) * (high + 10);
    slab(ctx, x, y, 380, high, INK, false, 14);
    const mid = x + 190;
    text(ctx, value, mid, y + high * 0.52, 72, CREAM, 'center', 900);
    text(ctx, name, mid, y + high - 18, 42, MUTED, 'center', 800);
  });

  let y = 112 + 2 * (high + 10);
  slab(ctx, 14, y, 772, 112, INK, false, 14);
  const k = Math.min(1, Math.max(0, (age - 0.4) / 1.2));
  const xp = s.xpBefore + (s.xpAfter - s.xpBefore) * k;
  text(ctx, `Mastery ${s.level}`, 40, y + 50, 46, CREAM, 'left', 900);
  const won = `+${Math.round(s.xpAfter - s.xpBefore)}`;
  text(ctx, won, 760, y + 50, 46, '#8fe3d8', 'right', 900);
  const into =
    s.levelTo > s.levelFrom
      ? (xp - s.levelFrom) / (s.levelTo - s.levelFrom)
      : 1;
  meter(ctx, 40, y + 70, 720, 24, into, TEAL);

  y += 162;
  y += paragraph(ctx, s.next, 400, y, 764, 43, CREAM) * 48;
  const room = (live ? H - 152 : H - 8) - Math.max(0, Math.min(150, spare / 2));
  for (const words of s.unlocks.slice(0, 2)) {
    if (y + 40 > room) break;
    slab(ctx, 30, y - 24, 740, 62, '#7a2f5c');
    text(ctx, words, 400, y + 21, fit(words, 724, 42), CREAM, 'center', 900);
    y += 70;
  }
  ctx.restore();

  if (!live) return;
  const labels: Record<string, string> = s.trial
    ? { retry: 'AGAIN', next: 'NEXT', done: 'LEAVE' }
    : { done: 'LEAVE THE SAND' };
  for (const h of resultsHotsTall(s)) {
    tallButton(ctx, h, labels[h.id], focus === h.id, 44, TEAL);
  }
}

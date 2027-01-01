// Everything between bouts: the call to the sand, the verdict, the boon
// draft, the bracket, the ending card and the final reckoning. All of it is
// lettered to be read on an upright phone.

import { getPlayerSettings } from '@/lib/playerSettings';
import { schoolCount, SCHOOLS, type Boon, type School } from '../content/boons';
import { ARENAS } from '../content/arenas';
import { BOSSES } from '../content/bosses';
import { KITS } from '../content/fighters';
import { PATHS, type Scene } from '../content/paths';
import { playerPalette, rivalPalette } from '../render/palettes';
import {
  headline,
  meter,
  MUTED,
  paragraph,
  schoolIcon,
  slab,
  TEAL,
  text,
} from '../render/ui';
import { CREAM, INK, upright } from '../render/view';
import { TOURNAMENT_ROUNDS, type BoutPlan, type Run } from '../sim/run';
import type { KindId } from '../sim/types';
import type { Hot } from './menu';
import { portrait } from './portrait';
import {
  bracketHotsTall,
  draftHotsTall,
  drawBracketTall,
  drawDraftTall,
  drawEndingTall,
  drawIntroTall,
  drawResultsTall,
  drawVerdictTall,
  endingHotsTall,
  resultsHotsTall,
} from './tallBetween';

const button = (
  ctx: CanvasRenderingContext2D,
  h: Hot,
  label: string,
  on: boolean
): void => {
  slab(ctx, h.x, h.y, h.w, h.h, on ? TEAL : INK, on);
  text(
    ctx,
    label,
    h.x + h.w / 2,
    h.y + h.h / 2 + 9,
    26,
    on ? INK : CREAM,
    'center',
    900
  );
};

function speech(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  x: number,
  time: number
): void {
  slab(ctx, 40 + x, 210, 720, 230);
  ctx.save();
  ctx.beginPath();
  ctx.rect(44 + x, 214, 190, 222);
  ctx.clip();
  portrait(
    ctx,
    scene.kind,
    rivalPalette(scene.kind, 2, scene.champion ?? null),
    138 + x,
    410,
    1.6,
    Math.PI * 0.3,
    time,
    false,
    scene.champion ? BOSSES[scene.champion].crest : null
  );
  ctx.restore();
  text(ctx, scene.speaker, 246 + x, 262, 30, '#8fe3d8', 'left', 900);
  scene.lines.forEach((line, i) => {
    paragraph(ctx, line, 246 + x, 312 + i * 58, 490, 27, CREAM, 'left');
  });
}

export function drawIntro(
  ctx: CanvasRenderingContext2D,
  plan: BoutPlan,
  age: number,
  time: number
): void {
  if (upright()) return drawIntroTall(ctx, plan, age, time);
  // Reduce motion: cards and titles arrive in place.
  const calm = getPlayerSettings().reducedMotion;
  const k = calm ? 1 : Math.min(1, age / 0.25);
  const slide = (1 - k) * (1 - k) * 500;
  ctx.fillStyle = `rgba(42, 18, 48, ${0.62 * k})`;
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, plan.title.toUpperCase(), 400 - slide, 96, 50);
  const arena = ARENAS[plan.arena];
  text(
    ctx,
    `${plan.subtitle}  |  ${arena.name}`,
    400 + slide,
    136,
    22,
    CREAM,
    'center',
    800
  );
  text(ctx, plan.call, 400 + slide, 180, 30, '#8fe3d8', 'center', 900);

  if (plan.scene) speech(ctx, plan.scene, slide, time);
  else {
    const all = [
      ...plan.rivals,
      ...plan.waves.flatMap(w => w.rivals),
      ...plan.reserve,
    ].slice(0, 7);
    const wide = Math.min(170, 750 / all.length);
    all.forEach((r, i) => {
      const x = 400 - (all.length * wide) / 2 + i * wide + wide / 2;
      const y = 396 + (1 - k) * 60;
      const champ = r.boss ?? null;
      slab(
        ctx,
        x - wide / 2 + 4,
        y - 184,
        wide - 8,
        226,
        champ ? '#3a1630' : INK
      );
      portrait(
        ctx,
        r.entrant.kind,
        rivalPalette(r.entrant.kind, r.entrant.variant, champ),
        x,
        y - 18,
        champ ? 1.45 : wide < 120 ? 1.1 : 1.3,
        Math.PI * 0.42,
        time,
        false,
        champ ? BOSSES[champ].crest : null
      );
      if (all.length <= 4) {
        text(ctx, r.entrant.name, x, y + 30, 24, CREAM, 'center', 900);
      }
    });
  }
  if (plan.subtitle !== 'Trial') {
    text(ctx, arena.warning, 400, 482, 21, '#ffc9b8', 'center', 700);
  }
  if (age > 0.4) {
    button(
      ctx,
      { id: 'go', x: 260, y: 512, w: 280, h: 56 },
      'TO THE SAND',
      true
    );
  }
}

export function drawVerdict(
  ctx: CanvasRenderingContext2D,
  won: boolean,
  age: number,
  line: string
): void {
  if (upright()) return drawVerdictTall(ctx, won, age, line);
  const k = getPlayerSettings().reducedMotion ? 1 : Math.min(1, age / 0.22);
  ctx.save();
  ctx.translate(400, 210);
  ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
  ctx.globalAlpha = k;
  slab(ctx, -360, -76, 720, 146, won ? '#1f5f5a' : '#5c1f33');
  headline(ctx, won ? 'VICTORY' : 'FELLED', 0, 4, 66, CREAM, INK);
  text(ctx, line, 0, 48, 25, CREAM, 'center', 800);
  ctx.restore();
  ctx.globalAlpha = 1;
}

const CARD_X = (i: number) => 14 + i * 262;

export const draftHots = (boons: Boon[]): Hot[] =>
  upright()
    ? draftHotsTall(boons)
    : boons.map((b, i) => ({
        id: b.id,
        x: CARD_X(i),
        y: 112,
        w: 248,
        h: 352,
      }));

export function drawDraft(
  ctx: CanvasRenderingContext2D,
  run: Run,
  boons: Boon[],
  focus: string,
  age: number
): void {
  if (upright()) return drawDraftTall(ctx, run, boons, focus, age);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.86)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, 'TAKE A BOON', 400, 56, 40);
  text(
    ctx,
    `Health ${Math.round(run.hp * 100)}%`,
    400,
    92,
    22,
    MUTED,
    'center',
    700
  );
  boons.forEach((boon, i) => {
    const x = CARD_X(i);
    const on = focus === boon.id;
    const rise = getPlayerSettings().reducedMotion
      ? 0
      : Math.max(0, 1 - (age - i * 0.07) / 0.2);
    const y = 112 + rise * rise * 240 - (on ? 6 : 0);
    const school = SCHOOLS[boon.school];
    slab(ctx, x, y, 248, 352, on ? '#5a2b55' : INK, on);
    ctx.fillStyle = school.color;
    ctx.fillRect(x + 3, y + 10, 242, 84);
    schoolIcon(ctx, boon.school, x + 124, y + 52, 30, CREAM);
    text(ctx, boon.name, x + 124, y + 128, 26, CREAM, 'center', 900);
    paragraph(ctx, boon.text, x + 124, y + 164, 228, 21, CREAM);
    const have = schoolCount(run.boons, boon.school);
    text(
      ctx,
      `${school.name} ${Math.min(3, have + 1)}/3`,
      x + 124,
      y + 310,
      22,
      school.color,
      'center',
      900
    );
    if (have + 1 === 3) {
      text(
        ctx,
        `Wakes ${school.oath.name}`,
        x + 124,
        y + 338,
        20,
        CREAM,
        'center',
        800
      );
    }
  });
  buildStrip(ctx, run.boons, 492);
}

function buildStrip(
  ctx: CanvasRenderingContext2D,
  owned: string[],
  y: number
): void {
  (Object.keys(SCHOOLS) as School[]).forEach((school, i) => {
    const x = 90 + i * 155;
    const n = schoolCount(owned, school);
    const s = SCHOOLS[school];
    slab(ctx, x - 66, y, 132, 84, n >= 3 ? '#5a2b55' : INK);
    schoolIcon(ctx, school, x - 42, y + 24, 12, s.color);
    text(ctx, s.name, x + 14, y + 32, 21, CREAM, 'center', 900);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < n ? s.color : '#5d4263';
      ctx.fillRect(x - 46 + k * 32, y + 52, 28, 12);
    }
  });
}

export const bracketHots = (): Hot[] =>
  upright() ? bracketHotsTall() : [{ id: 'go', x: 270, y: 524, w: 260, h: 56 }];

export function drawBracket(
  ctx: CanvasRenderingContext2D,
  run: Run,
  focus: string,
  colour: number
): void {
  if (upright()) return drawBracketTall(ctx, run, focus, colour);
  const bracket = run.bracket!;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.88)';
  ctx.fillRect(0, 0, 800, 600);
  const stage = Math.min(2, bracket.rounds.length - 1);
  headline(ctx, TOURNAMENT_ROUNDS[stage].toUpperCase(), 400, 52, 38);
  text(
    ctx,
    stage === 2
      ? `Best of three: ${run.series.won} - ${run.series.lost}`
      : 'One fall decides it',
    400,
    86,
    22,
    '#8fe3d8',
    'center',
    900
  );
  const cols = [14, 224, 434, 644];
  const widths = [190, 190, 190, 142];
  for (let col = 0; col < 4; col++) {
    const slots = 8 >> col;
    const round = bracket.rounds[col];
    for (let i = 0; i < slots; i++) {
      const span = 408 / slots;
      const y = 100 + span * i + span / 2 - 22;
      const x = cols[col];
      const w = widths[col];
      const who = round?.[i];
      const mine = who === 0;
      const out =
        who !== undefined &&
        !!bracket.rounds[col + 1] &&
        !bracket.rounds[col + 1].includes(who);
      if (col < 3) {
        const nextSpan = 408 / (slots / 2);
        const ny = 100 + nextSpan * Math.floor(i / 2) + nextSpan / 2;
        ctx.strokeStyle = bracket.rounds[col + 1]?.includes(who ?? -1)
          ? TEAL
          : '#6b4c70';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + w, y + 22);
        ctx.lineTo(x + w + 10, y + 22);
        ctx.lineTo(x + w + 10, ny);
        ctx.lineTo(cols[col + 1], ny);
        ctx.stroke();
      }
      slab(ctx, x, y, w, 44, mine ? '#7a2f5c' : INK, false, 7);
      if (who === undefined) {
        text(ctx, col === 3 ? 'Crown' : '?', x + w / 2, y + 30, 22, MUTED);
        continue;
      }
      const e = bracket.entrants[who];
      const colourSet = mine
        ? playerPalette(e.kind, colour)
        : rivalPalette(e.kind, e.variant, null);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3, y + 3, 40, 38);
      ctx.clip();
      portrait(ctx, e.kind, colourSet, x + 22, y + 72, 0.95, 1.1, 0, false);
      ctx.restore();
      ctx.globalAlpha = out ? 0.42 : 1;
      text(ctx, mine ? 'YOU' : e.name, x + 50, y + 30, 22, CREAM, 'left', 900);
      // Struck through, so a loss does not rest on fading alone.
      if (out) {
        ctx.fillStyle = CREAM;
        ctx.fillRect(x + 48, y + 22, w - 62, 3);
      }
      ctx.globalAlpha = 1;
    }
  }
  button(ctx, bracketHots()[0], 'FIGHT', focus === 'go');
}

export const endingHots = (): Hot[] =>
  upright() ? endingHotsTall() : [{ id: 'on', x: 240, y: 516, w: 320, h: 58 }];

export function drawEnding(
  ctx: CanvasRenderingContext2D,
  kind: KindId,
  colour: number,
  age: number,
  time: number,
  focus: string
): void {
  if (upright()) {
    return drawEndingTall(ctx, kind, colour, age, time, focus);
  }
  const ending = PATHS[kind].ending;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.9)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, ending.title, 400, 74, 52);
  slab(ctx, 250, 96, 300, 250, '#e8cf9c');
  ctx.save();
  ctx.beginPath();
  ctx.rect(253, 99, 294, 244);
  ctx.clip();
  ctx.fillStyle = '#c4704a';
  ctx.fillRect(253, 99, 294, 90);
  ctx.beginPath();
  ctx.arc(400, 190, 74, Math.PI, 0);
  ctx.fillStyle = '#fff4d8';
  ctx.fill();
  portrait(
    ctx,
    kind,
    playerPalette(kind, colour),
    400,
    312,
    1.9,
    Math.PI * 0.4,
    time,
    true
  );
  ctx.restore();
  ending.lines.forEach((line, i) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, (age - 0.4 - i * 0.7) / 0.5));
    text(ctx, line, 400, 408 + i * 38, 28, CREAM, 'center', 800);
  });
  ctx.globalAlpha = 1;
  text(ctx, KITS[kind].name, 400, 370, 22, '#8fe3d8', 'center', 900);
  if (age > 1.5) {
    button(ctx, endingHots()[0], 'TAKE THE CROWN', focus === 'on');
  }
}

export interface Summary {
  headline: string;
  victory: boolean;
  stats: Array<[string, string]>;
  xpBefore: number;
  xpAfter: number;
  level: number;
  levelFrom: number;
  levelTo: number;
  next: string;
  unlocks: string[];
  /** A drill's result offers to run it again or move on. */
  trial: boolean;
}

export const resultsHots = (s: Summary): Hot[] =>
  upright() ? resultsHotsTall(s) : wideResultsHots(s);

const wideResultsHots = (s: Summary): Hot[] =>
  s.trial
    ? [
        { id: 'retry', x: 30, y: 516, w: 236, h: 58 },
        { id: 'next', x: 282, y: 516, w: 236, h: 58 },
        { id: 'done', x: 534, y: 516, w: 236, h: 58 },
      ]
    : [{ id: 'done', x: 240, y: 516, w: 320, h: 58 }];

export function drawResults(
  ctx: CanvasRenderingContext2D,
  s: Summary,
  focus: string,
  age: number,
  /** False once the run has ended: no button works, so none is drawn. */
  live = true
): void {
  if (upright()) return drawResultsTall(ctx, s, focus, age, live);
  ctx.fillStyle = 'rgba(42, 18, 48, 0.9)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, s.headline.toUpperCase(), 400, 70, 46);
  s.stats.forEach(([name, value], i) => {
    const wide = 760 / s.stats.length;
    const x = 20 + i * wide;
    slab(ctx, x + 6, 98, wide - 12, 108);
    text(ctx, value, x + wide / 2, 156, 40, CREAM, 'center', 900);
    text(ctx, name, x + wide / 2, 190, 21, MUTED, 'center', 800);
  });

  slab(ctx, 26, 228, 748, 82);
  const k = Math.min(1, Math.max(0, (age - 0.4) / 1.2));
  const xp = s.xpBefore + (s.xpAfter - s.xpBefore) * k;
  text(ctx, `Mastery ${s.level}`, 50, 264, 26, CREAM, 'left', 900);
  text(
    ctx,
    `+${Math.round(s.xpAfter - s.xpBefore)}`,
    750,
    264,
    24,
    '#8fe3d8',
    'right',
    900
  );
  meter(
    ctx,
    50,
    280,
    700,
    14,
    s.levelTo > s.levelFrom
      ? (xp - s.levelFrom) / (s.levelTo - s.levelFrom)
      : 1,
    TEAL
  );

  paragraph(ctx, s.next, 400, 350, 720, 24, CREAM);
  s.unlocks.slice(0, 2).forEach((u, i) => {
    const y = 402 + i * 50;
    slab(ctx, 110, y, 580, 40, '#7a2f5c');
    text(ctx, u, 400, y + 28, 22, CREAM, 'center', 900);
  });

  const labels: Record<string, string> = s.trial
    ? { retry: 'AGAIN', next: 'NEXT', done: 'LEAVE' }
    : { done: 'LEAVE THE SAND' };
  for (const h of live ? resultsHots(s) : []) {
    button(ctx, h, labels[h.id], focus === h.id);
  }
}

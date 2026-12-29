// Everything between bouts: the call to the sand, the verdict, the boon
// draft, the bracket and the final reckoning.

import {
  boonById,
  schoolCount,
  SCHOOLS,
  type Boon,
  type School,
} from '../content/boons';
import { BOSSES } from '../content/bosses';
import { ARENAS } from '../content/arenas';
import { KITS } from '../content/fighters';
import { PERSONAS } from '../content/rivals';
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
import { CREAM, INK } from '../render/view';
import {
  GAUNTLET_LENGTH,
  TOURNAMENT_ROUNDS,
  type BoutPlan,
  type Run,
} from '../sim/run';
import type { Hot } from './menu';
import { portrait } from './portrait';

export function drawIntro(
  ctx: CanvasRenderingContext2D,
  plan: BoutPlan,
  age: number,
  time: number
): void {
  const k = Math.min(1, age / 0.25);
  const slide = (1 - k) * (1 - k) * 500;
  ctx.fillStyle = `rgba(42, 18, 48, ${0.5 * k})`;
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, plan.title.toUpperCase(), 400 - slide, 120, 42);
  const arena = ARENAS[plan.arena];
  slab(ctx, 180 + slide, 136, 440, 52);
  text(
    ctx,
    `${plan.subtitle}  |  ${arena.name}`,
    400 + slide,
    158,
    15,
    CREAM,
    'center',
    800
  );
  text(ctx, arena.warning, 400 + slide, 178, 13, '#ffc9b8');

  const all = [...plan.rivals, ...plan.reserve].slice(0, 8);
  const wide = Math.min(128, 760 / all.length);
  all.forEach((r, i) => {
    const x = 400 - (all.length * wide) / 2 + i * wide + wide / 2;
    const y = 410 + (1 - k) * 60;
    const champ = !!r.boss;
    slab(ctx, x - wide / 2 + 4, y - 130, wide - 8, 190, champ ? '#3a1630' : INK);
    portrait(
      ctx,
      r.entrant.kind,
      rivalPalette(r.entrant.kind, r.entrant.variant, champ),
      x,
      y,
      champ ? 1.45 : 1.15,
      Math.PI * 0.42,
      time,
      false,
      r.boss ?? null
    );
    text(ctx, r.entrant.name, x, y + 26, 14, CREAM, 'center', 900);
    if (wide >= 90) {
      text(
        ctx,
        champ ? 'CHAMPION' : PERSONAS[r.entrant.persona].name,
        x,
        y + 45,
        13,
        champ ? '#ff9aa2' : '#8fe3d8',
        'center',
        800
      );
    }
  });
  if (all.length === 1) {
    const r = all[0];
    text(
      ctx,
      r.boss
        ? BOSSES[r.boss].title
        : `${KITS[r.entrant.kind].style}: ${PERSONAS[r.entrant.persona].line}`,
      400,
      500,
      15,
      CREAM
    );
  }
  if (age > 0.4) {
    slab(ctx, 290, 532, 220, 40, TEAL);
    text(ctx, 'TO THE SAND', 400, 558, 17, INK, 'center', 900);
  }
}

export function drawVerdict(
  ctx: CanvasRenderingContext2D,
  won: boolean,
  age: number,
  line: string
): void {
  const k = Math.min(1, age / 0.22);
  ctx.save();
  ctx.translate(400, 190);
  ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
  ctx.globalAlpha = k;
  slab(ctx, -230, -62, 460, 108, won ? '#1f5f5a' : '#5c1f33');
  headline(ctx, won ? 'VICTORY' : 'FELLED', 0, 8, 56, CREAM, INK);
  text(ctx, line, 0, 34, 15, CREAM, 'center', 800);
  ctx.restore();
  ctx.globalAlpha = 1;
}

const CARD_X = (i: number) => 38 + i * 248;

export const draftHots = (boons: Boon[]): Hot[] =>
  boons.map((b, i) => ({ id: b.id, x: CARD_X(i), y: 142, w: 228, h: 282 }));

export function drawDraft(
  ctx: CanvasRenderingContext2D,
  run: Run,
  boons: Boon[],
  focus: string,
  age: number
): void {
  ctx.fillStyle = 'rgba(42, 18, 48, 0.82)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, 'THE CROWD OFFERS A BOON', 400, 70, 34);
  text(
    ctx,
    `Take one. It lasts the whole run.  Health ${Math.round(run.hp * 100)}%`,
    400,
    104,
    15,
    MUTED
  );
  boons.forEach((boon, i) => {
    const x = CARD_X(i);
    const on = focus === boon.id;
    const rise = Math.max(0, 1 - (age - i * 0.07) / 0.2);
    const y = 142 + rise * rise * 240 - (on ? 6 : 0);
    const school = SCHOOLS[boon.school];
    slab(ctx, x, y, 228, 282, on ? '#5a2b55' : INK, on);
    ctx.fillStyle = school.color;
    ctx.fillRect(x + 3, y + 10, 222, 96);
    ctx.fillStyle = 'rgba(255,244,216,0.22)';
    for (let r = 0; r < 12; r++) {
      const a = (r / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + 114, y + 58);
      ctx.lineTo(
        x + 114 + Math.cos(a) * 46,
        y + 58 + Math.sin(a) * 46
      );
      ctx.lineTo(
        x + 114 + Math.cos(a + 0.22) * 46,
        y + 58 + Math.sin(a + 0.22) * 46
      );
      ctx.fill();
    }
    schoolIcon(ctx, boon.school, x + 114, y + 58, 28, CREAM);
    text(ctx, boon.name, x + 114, y + 142, 20, CREAM, 'center', 900);
    paragraph(ctx, boon.text, x + 114, y + 170, 196, 15, CREAM);
    const have = schoolCount(run.boons, boon.school);
    text(
      ctx,
      `${school.name} ${Math.min(3, have + 1)} of 3`,
      x + 114,
      y + 232,
      14,
      school.color,
      'center',
      900
    );
    paragraph(
      ctx,
      have + 1 === 3
        ? `Wakes ${school.oath.name}: ${school.oath.text}`
        : have >= 3
          ? `${school.oath.name} is awake`
          : `3 wakes ${school.oath.name}`,
      x + 114,
      y + 251,
      206,
      13,
      have + 1 === 3 ? CREAM : MUTED
    );
  });
  buildStrip(ctx, run.boons, 488);
}

function buildStrip(
  ctx: CanvasRenderingContext2D,
  owned: string[],
  y: number
): void {
  text(ctx, 'YOUR BUILD', 400, y - 14, 13, MUTED, 'center', 900);
  (Object.keys(SCHOOLS) as School[]).forEach((school, i) => {
    const x = 90 + i * 155;
    const n = schoolCount(owned, school);
    const s = SCHOOLS[school];
    slab(ctx, x - 62, y, 124, 62, n >= 3 ? '#5a2b55' : INK);
    schoolIcon(ctx, school, x - 40, y + 22, 11, s.color);
    text(ctx, s.name, x + 10, y + 27, 15, CREAM, 'center', 900);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < n ? s.color : '#5d4263';
      ctx.fillRect(x - 46 + k * 32, y + 42, 28, 8);
    }
  });
  const names = owned.map(id => boonById(id)?.name).filter(Boolean);
  if (names.length) {
    paragraph(ctx, names.join('  |  '), 400, y + 86, 740, 13, MUTED);
  }
}

export const bracketHots = (): Hot[] => [
  { id: 'go', x: 290, y: 524, w: 220, h: 46 },
];

export function drawBracket(
  ctx: CanvasRenderingContext2D,
  run: Run,
  focus: string,
  colour: number
): void {
  const bracket = run.bracket!;
  ctx.fillStyle = 'rgba(42, 18, 48, 0.84)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, 'THE BRACKET', 400, 58, 36);
  const stage = Math.min(2, bracket.rounds.length - 1);
  text(
    ctx,
    TOURNAMENT_ROUNDS[stage] +
      (stage === 2 ? `  |  ${run.series.won} - ${run.series.lost}` : ''),
    400,
    86,
    16,
    '#8fe3d8',
    'center',
    900
  );
  const cols = [24, 246, 468, 646];
  const widths = [190, 190, 150, 130];
  for (let col = 0; col < 4; col++) {
    const slots = 8 >> col;
    const round = bracket.rounds[col];
    for (let i = 0; i < slots; i++) {
      const span = 400 / slots;
      const y = 108 + span * i + span / 2 - 19;
      const x = cols[col];
      const w = widths[col];
      const who = round?.[i];
      const mine = who === 0;
      const out =
        who !== undefined &&
        !!bracket.rounds[col + 1] &&
        !bracket.rounds[col + 1].includes(who);
      if (col < 3) {
        const nextSpan = 400 / (slots / 2);
        const ny = 108 + nextSpan * Math.floor(i / 2) + nextSpan / 2;
        ctx.strokeStyle = bracket.rounds[col + 1]?.includes(who ?? -1)
          ? TEAL
          : '#6b4c70';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + w, y + 19);
        ctx.lineTo(x + w + 16, y + 19);
        ctx.lineTo(x + w + 16, ny);
        ctx.lineTo(cols[col + 1], ny);
        ctx.stroke();
      }
      slab(ctx, x, y, w, 38, mine ? '#7a2f5c' : INK, false, 7);
      if (who === undefined) {
        text(ctx, col === 3 ? 'Champion' : '?', x + w / 2, y + 25, 14, MUTED);
        continue;
      }
      const e = bracket.entrants[who];
      const colourSet = mine
        ? playerPalette(e.kind, colour)
        : rivalPalette(e.kind, e.variant, false);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3, y + 3, 34, 32);
      ctx.clip();
      portrait(ctx, e.kind, colourSet, x + 19, y + 64, 0.85, 1.1, 0, false);
      ctx.restore();
      ctx.globalAlpha = out ? 0.45 : 1;
      text(
        ctx,
        mine ? 'YOU' : e.name,
        x + 44,
        y + 17,
        14,
        CREAM,
        'left',
        900
      );
      text(
        ctx,
        mine ? KITS[e.kind].name.split(' ')[0] : PERSONAS[e.persona].name,
        x + 44,
        y + 32,
        13,
        MUTED,
        'left',
        600
      );
      ctx.globalAlpha = 1;
    }
  }
  slab(ctx, 290, 524, 220, 46, focus === 'go' ? TEAL : INK, focus === 'go');
  text(ctx, 'FIGHT', 400, 554, 20, focus === 'go' ? INK : CREAM, 'center', 900);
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
}

export const resultsHots = (): Hot[] => [
  { id: 'done', x: 280, y: 524, w: 240, h: 48 },
];

export function drawResults(
  ctx: CanvasRenderingContext2D,
  s: Summary,
  focus: string,
  age: number
): void {
  ctx.fillStyle = 'rgba(42, 18, 48, 0.86)';
  ctx.fillRect(0, 0, 800, 600);
  headline(ctx, s.headline.toUpperCase(), 400, 78, 40);
  s.stats.forEach(([name, value], i) => {
    const x = 70 + (i % 3) * 222;
    const y = 112 + Math.floor(i / 3) * 92;
    slab(ctx, x, y, 214, 76);
    text(ctx, value, x + 107, y + 42, 30, CREAM, 'center', 900);
    text(ctx, name, x + 107, y + 64, 13, MUTED, 'center', 800);
  });

  slab(ctx, 70, 306, 658, 92);
  const k = Math.min(1, Math.max(0, (age - 0.4) / 1.2));
  const xp = s.xpBefore + (s.xpAfter - s.xpBefore) * k;
  text(ctx, `Mastery ${s.level}`, 90, 338, 18, CREAM, 'left', 900);
  text(
    ctx,
    `+${Math.round(s.xpAfter - s.xpBefore)} mastery`,
    708,
    338,
    15,
    '#8fe3d8',
    'right',
    900
  );
  meter(
    ctx,
    90,
    354,
    618,
    12,
    s.levelTo > s.levelFrom
      ? (xp - s.levelFrom) / (s.levelTo - s.levelFrom)
      : 1,
    TEAL
  );
  text(ctx, s.next, 90, 386, 13, MUTED, 'left', 700);

  s.unlocks.slice(0, 3).forEach((u, i) => {
    const y = 414 + i * 34;
    slab(ctx, 180, y, 440, 28, '#7a2f5c');
    text(ctx, u, 400, y + 19, 14, CREAM, 'center', 900);
  });

  slab(ctx, 280, 524, 240, 48, focus === 'done' ? TEAL : INK, focus === 'done');
  text(
    ctx,
    'LEAVE THE SAND',
    400,
    555,
    18,
    focus === 'done' ? INK : CREAM,
    'center',
    900
  );
}

export const gauntletLine = (round: number): string =>
  `${Math.max(0, GAUNTLET_LENGTH - round)} bouts stand between you and the Sun-Crowned`;

// ===== src/games/runner/systems/HudTall.ts =====
//
// The HUD on an upright phone. The canvas is 800 wide and up to 1650 tall, and
// a 320 px phone shows it at 0.4, so nothing here is lettered under 28 units
// (11 CSS px) and nothing to tap is under 110 units (44 px).
//
// The road keeps the size it has everywhere else, so the height the phone adds
// is sky. The readouts sit in it: two panels across the top, the boss under
// them, and the cards that speak to the player between those and the runner.

import { blink } from '@/games/shared/fx/comfort';
import { powerUpStyle } from '../entities/PowerUp';
import type { BossHudState, HudRenderer, HudState } from './HudRenderer';
import { UI, displayFont, monoFont, sansFont } from './hudType';

type Ctx = CanvasRenderingContext2D;

/** The smallest letter this layout draws. */
export const TALL_TYPE = 28;
/** The menu's buttons. */
export const TALL_BUTTON = { width: 680, height: 132, gap: 24 };

const EDGE = 12;
const COLUMN = 384;
const RIGHT = 800 - EDGE;
const SECOND = RIGHT - COLUMN;
/** Under the two top panels. */
const ROW_TWO = 134;

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Top of the cards that speak to the player: under the readouts, over the run. */
export function cardTop(hud: HudRenderer): number {
  return Math.max(330, Math.round(hud.view.ground * 0.4));
}

// ================================================================ the run ==

export function playing(
  hud: HudRenderer,
  ctx: Ctx,
  s: HudState,
  showEventStrip: boolean
): void {
  track(hud, ctx, s);
  scorePanel(hud, ctx, s);
  runPanel(hud, ctx, s);

  let y = ROW_TWO;
  if (s.boss) y = bossBlock(hud, ctx, s.boss, y);
  else if (s.bossIn !== null) y = bossWarning(hud, ctx, s.bossIn, y);
  if (showEventStrip) eventStrip(hud, ctx, s, y);
  rightColumn(hud, ctx, s, y);
  stageChip(hud, ctx, s);

  const top = cardTop(hud);
  if (s.stageBanner > 0) stageBanner(hud, ctx, s, top);
  if (s.hint) hint(hud, ctx, s, top);
  if (s.lesson) lesson(hud, ctx, s.lesson.now, top + 156);
}

/** How far through the stage the run is, along the very top. */
function track(hud: HudRenderer, ctx: Ctx, s: HudState): void {
  const h = 6;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fillRect(0, 0, hud.width, h);
  if (s.boss) {
    ctx.globalAlpha = blink(0.55 + Math.abs(Math.sin(hud.time * 6)) * 0.45);
    ctx.fillStyle = UI.bad;
    ctx.fillRect(0, 0, hud.width, h);
    ctx.globalAlpha = 1;
    return;
  }
  const t = clamp01(s.stageProgress);
  ctx.fillStyle = s.accent;
  ctx.fillRect(0, 0, hud.width * t, h);
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.8;
  ctx.fillRect(Math.max(0, hud.width * t - 4), 0, 4, h);
  ctx.globalAlpha = 1;
}

function scorePanel(hud: HudRenderer, ctx: Ctx, s: HudState): void {
  const x = EDGE;
  const y = 14;
  hud.panel(ctx, x, y, COLUMN, 112);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.ink;
  if (s.practice) {
    ctx.font = displayFont(42);
    ctx.fillText('PRACTICE', x + 18, y + 54);
    ctx.fillStyle = UI.inkMuted;
    ctx.font = sansFont(TALL_TYPE, 600);
    ctx.fillText('Nothing counts yet.', x + 18, y + 96);
    return;
  }
  ctx.font = displayFont(50);
  ctx.fillText(String(s.score).padStart(5, '0'), x + 18, y + 56);

  ctx.save();
  ctx.translate(x + 32, y + 92);
  ctx.scale(2.2, 2.2);
  hud.renderLives(ctx, 0, 0, s);
  ctx.restore();

  const coins = String(s.coins);
  ctx.textAlign = 'right';
  ctx.fillStyle = UI.coin;
  ctx.font = monoFont(32, 700);
  ctx.fillText(coins, x + COLUMN - 16, y + 100);
  hud.coinGlyph(ctx, x + COLUMN - 34 - ctx.measureText(coins).width, y + 89, 12);
}

function runPanel(hud: HudRenderer, ctx: Ctx, s: HudState): void {
  const y = 14;
  hud.panel(ctx, SECOND, y, COLUMN, 112);
  ctx.textAlign = 'right';
  ctx.fillStyle = UI.ink;
  ctx.font = monoFont(46, 700);
  ctx.fillText(`${Math.floor(s.distance)}m`, RIGHT - 16, y + 56);
  const heat = clamp01((s.speed - 1) / 2.1);
  ctx.fillStyle = hud.mix(UI.inkMuted, UI.warn, heat);
  ctx.font = monoFont(TALL_TYPE, 700);
  ctx.fillText(`${s.speed.toFixed(1)}x SPEED`, RIGHT - 16, y + 98);
}

/** The boss across the full width: its name, what to do, and its health. */
function bossBlock(hud: HudRenderer, ctx: Ctx, boss: BossHudState, y: number): number {
  const x = EDGE;
  const w = 800 - EDGE * 2;
  const raging = boss.phase === 'rage';
  hud.panel(ctx, x, y, w, 100, 10, 0.82);

  const [text, color]: [string, string] = boss.exposed
    ? ['STRIKE NOW', UI.good]
    : boss.phase === 'intro'
      ? ['INCOMING', UI.warn]
      : raging
        ? ['ENRAGED', UI.bad]
        : ['DODGE, THEN STOMP', UI.ink];
  ctx.textAlign = 'right';
  ctx.font = displayFont(TALL_TYPE);
  const said = ctx.measureText(text).width;
  ctx.globalAlpha = boss.exposed
    ? blink(0.6 + Math.abs(Math.sin(hud.time * 10)) * 0.4)
    : 1;
  ctx.fillStyle = color;
  ctx.fillText(text, x + w - 18, y + 40);
  ctx.globalAlpha = 1;

  // The name gives way to the instruction when both will not fit.
  ctx.textAlign = 'left';
  ctx.font = displayFont(30);
  const name = boss.name.toUpperCase();
  ctx.fillStyle = boss.glowColor;
  if (ctx.measureText(name).width + said + 60 <= w) {
    ctx.fillText(name, x + 18, y + 40);
  } else {
    ctx.fillText(`BOSS ${boss.number}`, x + 18, y + 40);
  }

  const bx = x + 18;
  const by = y + 56;
  const bw = w - 36;
  const bh = 28;
  ctx.fillStyle = 'rgba(6, 7, 10, 0.85)';
  ctx.fillRect(bx - 3, by - 3, bw + 6, bh + 6);
  ctx.fillStyle = raging ? '#dc2626' : boss.primaryColor;
  ctx.fillRect(bx, by, bw * clamp01(boss.health / boss.maxHealth), bh);
  if (boss.maxHealth <= 30) {
    ctx.fillStyle = 'rgba(6, 7, 10, 0.6)';
    for (let i = 1; i < boss.maxHealth; i++) {
      ctx.fillRect(bx + (bw / boss.maxHealth) * i - 1, by, 2, bh);
    }
  }
  ctx.strokeStyle = raging ? UI.bad : boss.glowColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);
  return y + 108;
}

function bossWarning(hud: HudRenderer, ctx: Ctx, metres: number, y: number): number {
  const cx = hud.width / 2;
  const label = `BOSS IN ${Math.max(0, Math.floor(metres))}M`;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = displayFont(32);
  const w = ctx.measureText(label).width + 56;
  ctx.globalAlpha = blink(0.65 + Math.abs(Math.sin(hud.time * 6)) * 0.35);
  ctx.fillStyle = 'rgba(120, 20, 20, 0.9)';
  ctx.fillRect(cx - w / 2, y, w, 56);
  ctx.fillStyle = UI.bad;
  ctx.fillRect(cx - w / 2, y, w, 3);
  ctx.fillRect(cx - w / 2, y + 53, w, 3);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(label, cx, y + 40);
  ctx.restore();
  return y + 64;
}

/** Left column: the event meter, the event itself, and the near-miss chain. */
function eventStrip(hud: HudRenderer, ctx: Ctx, s: HudState, y: number): void {
  const x = EDGE;
  const inner = COLUMN - 36;
  if (s.activeEvent !== 'none') {
    const shower = s.activeEvent === 'coin-shower';
    hud.panel(ctx, x, y, COLUMN, 74, 8);
    ctx.textAlign = 'left';
    ctx.fillStyle = shower ? UI.coin : UI.brandBright;
    ctx.font = displayFont(30);
    ctx.fillText(shower ? 'COIN SHOWER' : 'SPEED ZONE', x + 18, y + 42);
    ctx.fillRect(x + 18, y + 54, inner * clamp01(s.eventTimeLeft / s.eventDuration), 8);
    return;
  }
  const near = s.grazeStreak > 1;
  hud.panel(ctx, x, y, COLUMN, near ? 68 : 26, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(x + 18, y + 9, inner, 8);
  ctx.fillStyle = UI.brandBright;
  ctx.fillRect(x + 18, y + 9, inner * clamp01(s.eventMeter / s.eventThreshold), 8);
  if (near) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = monoFont(TALL_TYPE, 700);
    ctx.fillText(`NEAR MISS x${s.grazeStreak}`, x + 18, y + 54);
  }
}

/** Right column: the combo, then whatever power-ups are running. */
function rightColumn(hud: HudRenderer, ctx: Ctx, s: HudState, top: number): void {
  const x = SECOND;
  let y = top;
  if (s.combo > 1) {
    const paying = s.comboMultiplier > 1;
    const h = paying ? 94 : 60;
    hud.panel(ctx, x, y, COLUMN, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.inkMuted;
    ctx.font = sansFont(TALL_TYPE, 700);
    ctx.fillText('COMBO', x + 18, y + 42);
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.warn;
    ctx.font = displayFont(40);
    ctx.fillText(`${s.combo}x`, RIGHT - 16, y + 45);
    if (paying) {
      ctx.textAlign = 'left';
      ctx.fillStyle = UI.coin;
      ctx.font = monoFont(TALL_TYPE, 700);
      ctx.fillText(`COINS x${s.comboMultiplier}`, x + 18, y + 80);
    }
    const t = clamp01(s.comboTimeLeft / s.comboTimeLimit);
    ctx.fillStyle = t < 0.3 ? UI.bad : UI.warn;
    ctx.fillRect(x + 1, y + h - 6, (COLUMN - 2) * t, 5);
    y += h + 8;
  }

  for (const p of s.powerUps) {
    const style = powerUpStyle(p.type);
    hud.panel(ctx, x, y, COLUMN, 52, 6);
    ctx.textAlign = 'left';
    ctx.fillStyle = style.core;
    ctx.font = sansFont(TALL_TYPE, 700);
    ctx.fillText(style.label, x + 18, y + 37);
    ctx.textAlign = 'right';
    ctx.fillStyle =
      p.duration < 2 && blink(Math.sin(hud.time * 12), -1) < 0 ? UI.bad : UI.ink;
    ctx.font = monoFont(TALL_TYPE, 700);
    ctx.fillText(`${Math.ceil(p.duration)}s`, RIGHT - 16, y + 37);
    ctx.fillStyle = style.core;
    ctx.fillRect(x + 1, y + 47, (COLUMN - 2) * clamp01(p.duration / p.maxDuration), 4);
    y += 60;
  }
}

/** Which stage this is and what it is called, in the earth under the road. */
function stageChip(hud: HudRenderer, ctx: Ctx, s: HudState): void {
  const number = `STAGE ${s.stageNumber}`;
  const name = s.stageName.toUpperCase();
  const y = hud.view.height - 60;
  ctx.font = sansFont(TALL_TYPE, 700);
  const numberW = ctx.measureText(number).width;
  const w = numberW + ctx.measureText(name).width + 52;
  hud.panel(ctx, RIGHT - w, y, w, 46, 8, 0.6);
  ctx.textAlign = 'left';
  ctx.fillStyle = s.accent;
  ctx.fillText(number, RIGHT - w + 16, y + 33);
  ctx.fillStyle = UI.inkMuted;
  ctx.fillText(name, RIGHT - w + 36 + numberW, y + 33);
}

function stageBanner(hud: HudRenderer, ctx: Ctx, s: HudState, y: number): void {
  const cx = hud.width / 2;
  const name = s.stageName.toUpperCase();
  ctx.save();
  ctx.globalAlpha = s.stageBanner;
  ctx.textAlign = 'center';
  ctx.font = displayFont(56);
  const w = Math.min(776, Math.max(380, ctx.measureText(name).width + 80));
  hud.panel(ctx, cx - w / 2, y, w, 140, 12, 0.8);
  ctx.fillStyle = UI.ink;
  ctx.font = sansFont(30, 700);
  ctx.fillText(`STAGE ${s.stageNumber}`, cx, y + 46);
  ctx.fillStyle = s.accent;
  ctx.font = displayFont(56);
  ctx.fillText(name, cx, y + 108);
  ctx.globalAlpha = s.stageBanner * 0.6;
  ctx.fillRect(cx - 120 * s.stageBanner, y + 124, 240 * s.stageBanner, 4);
  ctx.restore();
}

/** The first time a stage feature turns up: what it is for, said once. */
function hint(hud: HudRenderer, ctx: Ctx, s: HudState, y: number): void {
  if (!s.hint) return;
  const cx = hud.width / 2;
  const x = EDGE;
  const w = 800 - EDGE * 2;
  ctx.save();
  ctx.globalAlpha = s.hint.alpha;
  ctx.font = sansFont(TALL_TYPE, 600);
  const lines = wrap(ctx, hud.touchWords(s.hint.body), w - 40);
  hud.panel(ctx, x, y, w, 76 + lines.length * 38, 10, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = s.accent;
  ctx.font = displayFont(34);
  ctx.fillText(s.hint.title, cx, y + 48);
  ctx.fillStyle = UI.ink;
  ctx.font = sansFont(TALL_TYPE, 600);
  lines.forEach((line, i) => ctx.fillText(line, cx, y + 92 + i * 38));
  ctx.restore();
}

/** The first jump, said once, big, over the runner and the crate. */
function lesson(hud: HudRenderer, ctx: Ctx, now: boolean, y: number): void {
  const title = now ? 'JUMP!' : hud.touch ? 'TAP TO JUMP' : 'PRESS SPACE TO JUMP';
  const body = 'Hold to jump higher';
  const cx = hud.width / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = displayFont(44);
  let w = ctx.measureText(title).width;
  ctx.font = sansFont(30, 600);
  w = Math.max(w, ctx.measureText(body).width, 360) + 64;
  const h = 124;
  hud.panel(ctx, cx - w / 2, y, w, h, 12, 0.88);
  if (now) {
    ctx.strokeStyle = UI.warn;
    ctx.lineWidth = 4;
    hud.roundRectPath(ctx, cx - w / 2, y, w, h, 12);
    ctx.stroke();
  }
  ctx.fillStyle = now ? UI.warn : UI.ink;
  ctx.font = displayFont(44);
  ctx.fillText(title, cx, y + 56);
  ctx.fillStyle = UI.inkMuted;
  ctx.font = sansFont(30, 600);
  ctx.fillText(body, cx, y + 102);
  ctx.restore();
}

/** Breaks a sentence where it stops fitting. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ========================================================== full screens ==

function menuTop(hud: HudRenderer): number {
  return Math.max(50, Math.min(420, Math.round((hud.view.height - 700) / 2)));
}

/** Where the two menu buttons are, for taps. */
export function menuRects(
  hud: HudRenderer
): { id: 'play' | 'tutorial'; x: number; y: number; w: number; h: number }[] {
  const { width, height, gap } = TALL_BUTTON;
  const top = menuTop(hud) + 280;
  return (['play', 'tutorial'] as const).map((id, i) => ({
    id,
    x: hud.width / 2 - width / 2,
    y: top + i * (height + gap),
    w: width,
    h: height,
  }));
}

export function menu(
  hud: HudRenderer,
  ctx: Ctx,
  selection: 'play' | 'tutorial',
  best: number | null
): void {
  ctx.save();
  hud.scrim(ctx, 0.74);
  const cx = hud.width / 2;
  const top = menuTop(hud);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = UI.ink;
  ctx.font = displayFont(92);
  ctx.fillText('ENDLESS', cx, top + 90);
  ctx.fillStyle = UI.brandBright;
  ctx.fillText('RUNNER', cx, top + 186);
  ctx.fillStyle = UI.inkMuted;
  ctx.font = sansFont(30, 600);
  ctx.fillText('Five stages. Five bosses.', cx, top + 240);

  const rects = menuRects(hud);
  for (const r of rects) {
    const active = selection === r.id;
    if (active) {
      ctx.fillStyle = UI.brand;
      hud.roundRectPath(ctx, r.x, r.y, r.w, r.h, 14);
      ctx.fill();
    } else {
      hud.panel(ctx, r.x, r.y, r.w, r.h, 14, 0.9);
    }
    ctx.fillStyle = active ? '#FFFFFF' : UI.ink;
    ctx.font = displayFont(44);
    ctx.fillText(r.id === 'play' ? 'START RUN' : 'HOW TO PLAY', cx, r.y + 62);
    ctx.fillStyle = active ? '#FFFFFF' : UI.inkMuted;
    ctx.font = sansFont(30, 600);
    ctx.fillText(
      r.id === 'play' ? 'Jump straight in' : 'Learn the three moves',
      cx,
      r.y + 106
    );
  }

  const last = rects[rects.length - 1];
  if (best !== null && best > 0) {
    ctx.fillStyle = UI.coin;
    ctx.font = monoFont(34, 700);
    ctx.fillText(`BEST ${best}`, cx, last.y + last.h + 62);
  }
  ctx.fillStyle = UI.inkMuted;
  ctx.font = sansFont(30, 600);
  ctx.fillText(
    hud.touch ? 'Tap a button to begin' : 'UP / DOWN, then SPACE',
    cx,
    hud.view.height - 40
  );
  ctx.restore();
}

export function tutorial(
  hud: HudRenderer,
  ctx: Ctx,
  step: number,
  done: number,
  needed: number,
  current: { title: string; unit: string },
  lines: string[]
): void {
  const x = 24;
  const w = 800 - x * 2;
  const y = cardTop(hud);
  ctx.save();
  hud.panel(ctx, x, y, w, 196, 12, 0.93);
  ctx.textAlign = 'left';
  ctx.fillStyle = step >= 3 ? UI.good : UI.brandBright;
  ctx.font = displayFont(40);
  ctx.fillText(current.title, x + 28, y + 60);
  ctx.fillStyle = UI.ink;
  ctx.font = sansFont(32, 600);
  lines.forEach((line, i) => ctx.fillText(line, x + 28, y + 116 + i * 44));
  if (current.unit) {
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.good;
    ctx.font = monoFont(34, 700);
    ctx.fillText(`${done} / ${needed}`, x + w - 28, y + 60);
  }
  ctx.restore();
}

export function bossVictory(
  hud: HudRenderer,
  ctx: Ctx,
  bossesDefeated: number,
  bonusCoins: number,
  nextStage: string,
  accent: string,
  left: number
): void {
  ctx.save();
  hud.scrim(ctx, 0.82);
  const cx = hud.width / 2;
  const top = Math.max(60, Math.round((hud.view.height - 640) / 2));
  ctx.textAlign = 'center';
  ctx.fillStyle = UI.good;
  ctx.font = sansFont(32, 700);
  ctx.fillText('BOSS DOWN', cx, top + 40);
  ctx.fillStyle = UI.ink;
  ctx.font = displayFont(72);
  ctx.fillText('STAGE CLEAR', cx, top + 128);

  const tiles: [string, string, string][] = [
    ['BOSSES BEATEN', String(bossesDefeated), UI.ink],
    ['BONUS COINS', `+${bonusCoins}`, UI.coin],
  ];
  tiles.forEach(([label, value, color], i) => {
    const x = 20 + i * 388;
    hud.panel(ctx, x, top + 170, 372, 144, 12);
    ctx.fillStyle = UI.inkMuted;
    ctx.font = sansFont(TALL_TYPE, 700);
    ctx.fillText(label, x + 186, top + 218);
    ctx.fillStyle = color;
    ctx.font = displayFont(56);
    ctx.fillText(value, x + 186, top + 286);
  });

  ctx.fillStyle = UI.inkMuted;
  ctx.font = sansFont(TALL_TYPE, 700);
  ctx.fillText('NEXT STAGE', cx, top + 378);
  ctx.fillStyle = accent;
  ctx.font = displayFont(48);
  ctx.fillText(nextStage.toUpperCase(), cx, top + 438);
  ctx.fillRect(cx - 200, top + 466, 400 * clamp01(left), 8);
  ctx.restore();
}

export function recap(
  hud: HudRenderer,
  ctx: Ctx,
  stats: { label: string; value: string; highlight?: boolean }[],
  score: number,
  grade: { letter: string; color: string; caption: string },
  isNewBest: boolean
): void {
  ctx.save();
  hud.scrim(ctx, 0.9);
  const cx = hud.width / 2;
  const rows = Math.ceil(stats.length / 2);
  const block = 244 + rows * 114;
  const top = Math.max(0, Math.round((hud.view.height - 90 - block) * 0.4));
  ctx.textAlign = 'center';
  ctx.fillStyle = UI.bad;
  ctx.font = sansFont(32, 700);
  ctx.fillText('RUN OVER', cx, top + 52);

  // The score and the grade share a line; a long score pushes left, not into it.
  const gx = cx + 250;
  ctx.fillStyle = UI.ink;
  ctx.font = displayFont(96);
  const scoreText = String(score);
  const half = ctx.measureText(scoreText).width / 2;
  ctx.fillText(scoreText, Math.min(cx - 80, gx - 84 - half), top + 158);
  ctx.beginPath();
  ctx.arc(gx, top + 124, 60, 0, Math.PI * 2);
  ctx.strokeStyle = grade.color;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = grade.color;
  ctx.font = displayFont(60);
  ctx.fillText(grade.letter, gx, top + 146);
  ctx.fillStyle = isNewBest ? UI.coin : UI.inkMuted;
  ctx.font = sansFont(30, 700);
  ctx.fillText(isNewBest ? 'NEW SESSION BEST' : grade.caption, cx, top + 216);

  stats.forEach((stat, i) => {
    const x = 20 + (i % 2) * 388;
    const y = top + 244 + Math.floor(i / 2) * 114;
    hud.panel(ctx, x, y, 372, 104, 10);
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.inkMuted;
    ctx.font = sansFont(TALL_TYPE, 700);
    ctx.fillText(stat.label, x + 18, y + 40);
    ctx.textAlign = 'right';
    ctx.fillStyle = stat.highlight ? UI.coin : UI.ink;
    ctx.font = monoFont(38, 700);
    ctx.fillText(stat.value, x + 354, y + 88);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = UI.ink;
  ctx.font = sansFont(34, 700);
  ctx.fillText(
    hud.touch ? 'Tap to continue' : 'Press SPACE to continue',
    cx,
    hud.view.height - 44
  );
  ctx.restore();
}

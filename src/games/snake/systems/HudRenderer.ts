// ===== src/games/snake/systems/HudRenderer.ts =====
//
// Every pixel of Snake's chrome. The platform's type (Orbitron numerals,
// Inter prose, JetBrains Mono values) and its two semantic colours (amber
// is currency, red is a problem) are shared with the arcade; everything
// else is Mosslight's own: a field-notebook strip across the top, eggs for
// lives, a feast ring for the combo, a ladder of scales for pace, seed-pod
// capsules for power-ups, and swallowtail ribbons for announcements.
//
// Layout, in bands (see constants.ts): the top 64px holds SCORE / BEST /
// coins on the left, LENGTH and PACE in the middle, FEAST and LIVES on the
// right. The bottom 44px holds the power-up pods on the left and one line
// of guidance on the right. The board between them is never drawn over,
// except by in-board cards and ribbons.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import {
  UI,
  coinGlyph,
  displayFont,
  ease,
  monoFont,
  roundRectPath,
  sansFont,
  trackedWidth,
  tracked,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import {
  BOARD_W,
  BOARD_X,
  BOARD_Y,
  BOTTOM_BAND_Y,
  CANVAS_W,
  EXPIRY_WARNING,
  PAL,
  READY_AUTO_START,
} from '../constants';
import { getPlayerSettings } from '@/lib/playerSettings';
import { drawEgg, drawPowerUpIcon } from '../entities/icons';
import { drawApple } from '../entities/Food';
import { POWERUP_CONFIGS, SnakePowerUpType } from '../entities/PowerUp';
import { TALL_HUD, type Tall } from './Layout';
import { PACE_TIERS } from './Pace';

export interface HudPowerUp {
  type: SnakePowerUpType;
  left: number;
  max: number;
}

export interface HudState {
  score: number;
  best: number;
  /** Arcade coins the run has earned. */
  coins: number;
  length: number;
  paceTier: number;
  paceProgress: number;
  /** 0..1, just after a pace tier was crossed. */
  paceFlash: number;
  applesToNext: number | null;
  combo: number;
  comboMultiplier: number;
  /** 0..1 of the feast timer left. */
  comboLeft: number;
  /** 0..1, just after a feast milestone. */
  comboFlash: number;
  lives: number;
  maxLives: number;
  /** Seconds since the last life was lost (the egg splits over 0.6s). */
  lostAge: number;
  powerUps: HudPowerUp[];
  state: string;
  /** Seconds spent in the current state. */
  stateTime: number;
  time: number;
  /** Phone-sized screen: type of 20px and up. */
  compact?: boolean;
  /** Prompts say swipe and tap, never keys. */
  touch?: boolean;
  /** Seconds until a replay starts itself; null when it waits to be asked. */
  countdown?: number | null;
  /** The upright layout, or null for the 4:3 one. */
  tall?: Tall | null;
}

const RIGHT = BOARD_X + BOARD_W;

// ------------------------------------------------------------ top band ----

export function drawTopHud(ctx: CanvasRenderingContext2D, s: HudState): void {
  if (s.tall) {
    drawTopHudTall(ctx, s);
    return;
  }
  if (s.compact) {
    drawTopHudCompact(ctx, s);
    return;
  }
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // SCORE, drawn in fixed digit cells so it never jitters as it ticks.
  label(ctx, 'SCORE', BOARD_X, 20);
  ctx.font = displayFont(25, 800);
  ctx.fillStyle = PAL.bone;
  digits(ctx, String(Math.floor(s.score)), BOARD_X, 51, 18);

  // BEST and coins earned this run.
  const bx = 170;
  label(ctx, 'BEST', bx, 20);
  ctx.font = monoFont(13, 700);
  ctx.fillStyle = s.score > s.best && s.best > 0 ? PAL.sprout : PAL.sage;
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.max(s.best, 0)), bx, 36);
  coinGlyph(ctx, bx + 5, 48, 5);
  ctx.font = monoFont(12, 700);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(String(s.coins), bx + 14, 52);

  // LENGTH.
  const lx = 282;
  label(ctx, 'LENGTH', lx, 20);
  ctx.font = displayFont(22, 800);
  ctx.fillStyle = PAL.bone;
  digits(ctx, String(s.length), lx, 50, 16);

  // PACE: a ladder of scales, the tier name, and progress to the next.
  const px = 362;
  label(ctx, 'PACE', px, 20);
  for (let i = 0; i < PACE_TIERS.length; i++) {
    const on = i <= s.paceTier;
    const pop = i === s.paceTier ? s.paceFlash : 0;
    scale(ctx, px + 6 + i * 14, 36, on, pop);
  }
  ctx.font = sansFont(12, 800);
  ctx.fillStyle = s.paceFlash > 0 ? mixFlash(s.paceFlash) : PAL.bone;
  ctx.textAlign = 'left';
  ctx.fillText(
    PACE_TIERS[s.paceTier].name,
    px + PACE_TIERS.length * 14 + 6,
    41
  );
  rail(ctx, px, 49, 166, s.paceProgress, PAL.tide);

  // FEAST: a ring that drains between bites.
  const fx = 590;
  const fy = 36;
  const live = s.combo > 1;
  ctx.lineWidth = 3;
  ctx.strokeStyle = withAlpha(PAL.sage, 0.18);
  ctx.beginPath();
  ctx.arc(fx, fy, 16, 0, Math.PI * 2);
  ctx.stroke();
  if (live) {
    ctx.strokeStyle = PAL.sprout;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(fx, fy, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.comboLeft);
    ctx.stroke();
  }
  if (s.comboFlash > 0) {
    ctx.strokeStyle = withAlpha(PAL.sprout, s.comboFlash);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx, fy, 16 + (1 - s.comboFlash) * 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.font = displayFont(13, 800);
  ctx.fillStyle = live ? PAL.bone : withAlpha(PAL.sage, 0.75);
  ctx.fillText(live ? String(s.combo) : '-', fx, fy + 5);
  label(ctx, 'FEAST', fx + 26, 20);
  ctx.textAlign = 'left';
  ctx.font = monoFont(15, 800);
  ctx.fillStyle = live ? PAL.sprout : withAlpha(PAL.sage, 0.75);
  ctx.fillText(`x${formatMult(live ? s.comboMultiplier : 1)}`, fx + 26, 44);

  // LIVES, as eggs. The one just lost splits open; the last one wobbles.
  label(ctx, 'LIVES', RIGHT, 20, 'right');
  for (let i = 0; i < s.maxLives; i++) {
    const cx = RIGHT - 8 - (s.maxLives - 1 - i) * 21;
    const alive = i < s.lives;
    const crack = i === s.lives ? Math.min(1, s.lostAge / 0.6) : 1;
    const wobble =
      alive && s.lives === 1 ? Math.sin(idleTime(s.time) * 9) * 0.16 : 0;
    drawEgg(ctx, cx, 38, 20, alive, crack, wobble);
  }
  ctx.restore();
}

// --------------------------------------------------------- bottom band ----

export function drawBottomBand(
  ctx: CanvasRenderingContext2D,
  s: HudState
): void {
  if (s.tall) {
    drawFootTall(ctx, s, s.tall);
    return;
  }
  const cy = BOTTOM_BAND_Y + 22;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  if (s.state === 'ready') {
    if (s.compact) drawCompactHint(ctx, cy, s);
    else drawControlHints(ctx, BOARD_X, cy, s);
    ctx.restore();
    return;
  }

  let x = BOARD_X;
  const crowded = s.powerUps.length > 3;
  for (const p of s.powerUps) {
    if (s.compact) {
      drawPodCompact(ctx, x, cy - 17, p, s.time, crowded);
      x += crowded ? 104 : 190;
    } else {
      drawPod(ctx, x, cy - 14, p, s.time);
      x += 136;
    }
  }

  // One line of guidance on the right.
  const hint = guidance(s);
  if (x < RIGHT - (s.compact ? 250 : 190)) {
    ctx.font = sansFont(s.compact ? 20 : 12, s.compact ? 700 : 600);
    ctx.textAlign = 'right';
    ctx.fillStyle = s.state === 'dying' ? UI.bad : PAL.sage;
    ctx.fillText(hint, RIGHT, cy + (s.compact ? 7 : 4));
    if (s.state === 'playing' && s.applesToNext !== null && hint) {
      const w = ctx.measureText(hint).width;
      drawApple(ctx, RIGHT - w - 12, cy, 6);
    }
  }
  ctx.restore();
}

function drawPod(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: HudPowerUp,
  time: number
): void {
  const cfg = POWERUP_CONFIGS[p.type];
  const w = 128;
  const h = 28;
  const expiring = p.left <= EXPIRY_WARNING;
  const beat = expiring ? blink(Math.floor(time * 5) % 2 === 0 ? 1 : 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = beat;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = withAlpha(cfg.color, 0.13);
  ctx.fill();
  ctx.strokeStyle = withAlpha(cfg.color, expiring ? 0.85 : 0.45);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = PAL.frameDark;
  ctx.beginPath();
  ctx.arc(x + 14, y + h / 2, 10, 0, Math.PI * 2);
  ctx.fill();
  drawPowerUpIcon(ctx, p.type, x + 14, y + h / 2, 8, cfg.color);

  ctx.textAlign = 'left';
  ctx.font = sansFont(11, 800);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(cfg.label, x + 30, y + 13);
  ctx.font = sansFont(9, 600);
  ctx.fillStyle = PAL.sage;
  ctx.fillText(cfg.hint, x + 30, y + 23);
  ctx.textAlign = 'right';
  ctx.font = monoFont(11, 700);
  ctx.fillStyle = expiring ? PAL.bone : PAL.sage;
  ctx.fillText(p.left.toFixed(1), x + w - 10, y + 17);

  // The drain rail rides the capsule's lower lip.
  const k = Math.max(0, Math.min(1, p.left / p.max));
  ctx.fillStyle = cfg.color;
  ctx.fillRect(x + 30, y + h - 3, (w - 44) * k, 2);
  ctx.restore();
}

function drawControlHints(
  ctx: CanvasRenderingContext2D,
  x: number,
  cy: number,
  s: HudState
): void {
  const arrows: Array<'up' | 'left' | 'down' | 'right'> = [
    'left',
    'up',
    'down',
    'right',
  ];
  let cx = x;
  for (const a of arrows) {
    keycap(ctx, cx, cy - 11, 22, 22, () => arrowGlyph(ctx, cx + 11, cy, a));
    cx += 26;
  }
  ctx.font = sansFont(11, 600);
  ctx.fillStyle = PAL.sage;
  ctx.textAlign = 'left';
  ctx.fillText('or', cx + 4, cy + 4);
  cx += 22;
  for (const k of ['W', 'A', 'S', 'D']) {
    keycap(ctx, cx, cy - 11, 22, 22, () => {
      ctx.font = monoFont(11, 800);
      ctx.fillStyle = PAL.bone;
      ctx.textAlign = 'center';
      ctx.fillText(k, cx + 11, cy + 4);
    });
    cx += 26;
  }
  ctx.font = sansFont(11, 600);
  ctx.fillStyle = PAL.sage;
  ctx.textAlign = 'left';
  ctx.fillText('or', cx + 4, cy + 4);
  cx += 26;
  swipeGlyph(ctx, cx + 10, cy);
  ctx.font = sansFont(12, 700);
  ctx.fillStyle = PAL.bone;
  ctx.fillText('swipe', cx + 28, cy + 4);

  ctx.textAlign = 'right';
  ctx.font = sansFont(12, 600);
  ctx.fillStyle = PAL.sage;
  ctx.fillText(openingLine(s), RIGHT, s.countdown ? cy - 1 : cy + 4);
  if (s.countdown) {
    rail(
      ctx,
      RIGHT - 150,
      cy + 7,
      150,
      s.stateTime / READY_AUTO_START,
      PAL.tide
    );
  }
}

/** The one line of guidance once a run is under way. */
function guidance(s: HudState): string {
  if (s.state === 'respawn') {
    return s.touch ? 'Swipe to slither out' : 'Turn to slither out';
  }
  if (s.state === 'dying') return 'No eggs left';
  if (s.state === 'ended') return `Shed at length ${s.length}`;
  if (s.applesToNext !== null && s.paceTier < PACE_TIERS.length - 1) {
    const next = PACE_TIERS[s.paceTier + 1].name;
    const n = s.applesToNext;
    return `${n} apple${n === 1 ? '' : 's'} to ${next}`;
  }
  return 'Top pace';
}

/** What starts the run, in the words for this screen. */
function openingLine(s: HudState): string {
  if (s.countdown) {
    return `${s.touch ? 'Swipe' : 'Turn'} now, or it starts in ${s.countdown}`;
  }
  return `Your first ${s.touch ? 'swipe' : 'turn'} starts the run`;
}

// ------------------------------------------------------ in-board cards ----

/**
 * The READY card, pinned to a specimen label: what to press, what to do.
 * `appear` 0..1 rises it in; `alpha` fades it out once the run starts.
 */
export function drawReadyCard(
  ctx: CanvasRenderingContext2D,
  appear: number,
  alpha: number,
  progress: number,
  screen: {
    compact?: boolean;
    touch?: boolean;
    countdown?: number | null;
    tall?: Tall | null;
  } = {}
): void {
  if (alpha <= 0) return;
  if (screen.tall) {
    drawReadyCardTall(ctx, appear, alpha, progress, screen, screen.tall);
    return;
  }
  const big = screen.compact === true;
  const w = big ? 560 : 404;
  const h = big ? 206 : 142;
  const cx = BOARD_X + BOARD_W / 2;
  const rise = (1 - ease.outBack(appear)) * 18;
  const x = cx - w / 2;
  // The taller phone card sits higher, clear of the hatchling it is about.
  const y = BOARD_Y + (big ? 6 : 58) + rise;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * Math.min(1, appear * 2)));
  roundRectPath(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(3, 20, 21, 0.92)';
  ctx.fill();
  ctx.strokeStyle = withAlpha(PAL.bone, 0.2);
  ctx.lineWidth = 1;
  ctx.stroke();
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 8);
  ctx.strokeStyle = withAlpha(PAL.sprout, 0.16);
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  label(
    ctx,
    'A NEW HATCHLING',
    cx,
    y + (big ? 40 : 28),
    'center',
    PAL.sprout,
    big ? 20 : 9
  );
  ctx.font = displayFont(big ? 46 : 28, 800);
  ctx.fillStyle = PAL.bone;
  ctx.textAlign = 'center';
  const titleY = y + (big ? 94 : 62);
  ctx.fillText('READY', cx, titleY);
  const tw = ctx.measureText('READY').width;
  const gap = big ? 34 : 22;
  drawApple(ctx, cx - tw / 2 - gap, titleY - (big ? 17 : 11), big ? 14 : 9);
  drawEgg(
    ctx,
    cx + tw / 2 + gap,
    titleY - (big ? 17 : 22),
    big ? 30 : 20,
    true
  );

  const how = screen.touch
    ? 'Swipe to slither. Tap to start.'
    : 'Press an arrow or WASD to slither.';
  ctx.font = sansFont(big ? 26 : 14, 600);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(how, cx, y + (big ? 138 : 90));
  ctx.font = sansFont(big ? 22 : 13, 500);
  ctx.fillStyle = PAL.sage;
  if (screen.countdown) {
    ctx.fillStyle = PAL.sprout;
    ctx.fillText(
      `Or it starts by itself in ${screen.countdown}`,
      cx,
      y + (big ? 170 : 110)
    );
    rail(ctx, x + 28, y + h - 18, w - 56, progress, withAlpha(PAL.tide, 0.8));
  } else {
    ctx.fillText("Eat, grow, don't bite yourself.", cx, y + (big ? 170 : 110));
  }
  ctx.restore();
}

export interface Ribbon {
  eyebrow: string;
  title: string;
  accent: string;
  age: number;
  life: number;
}

/** A swallowtail ribbon that unfurls from its middle, holds, and fades. */
export function drawRibbon(
  ctx: CanvasRenderingContext2D,
  r: Ribbon,
  compact = false,
  tall: Tall | null = null
): void {
  if (r.age < 0 || r.age >= r.life) return;
  const titleSize = tall ? 40 : compact ? 32 : 20;
  const eyebrowSize = tall ? 28 : compact ? 20 : 10;
  const cx = BOARD_X + BOARD_W / 2;
  const cy = tall ? tall.board.y + 140 : BOARD_Y + 74;
  // It arrives at nearly its full width with its words already on it, and
  // only settles the last tenth: a banner is never an empty box.
  const open = getPlayerSettings().reducedMotion
    ? 1
    : ease.outBack(Math.min(1, r.age / 0.3));
  const fade = Math.min(1, (r.life - r.age) / 0.3);
  ctx.save();
  ctx.font = displayFont(titleSize, 800);
  const tw = ctx.measureText(r.title).width;
  ctx.font = sansFont(eyebrowSize, 800);
  const ew = trackedWidth(ctx, r.eyebrow, 1.6);
  const half = ((Math.max(tw, ew) + 70) / 2) * (0.9 + 0.1 * open);
  const hh = tall ? 54 : compact ? 42 : 26;
  const notch = 14;
  ctx.globalAlpha = fade;
  ctx.beginPath();
  ctx.moveTo(cx - half - notch, cy - hh);
  ctx.lineTo(cx + half + notch, cy - hh);
  ctx.lineTo(cx + half + 2, cy);
  ctx.lineTo(cx + half + notch, cy + hh);
  ctx.lineTo(cx - half - notch, cy + hh);
  ctx.lineTo(cx - half - 2, cy);
  ctx.closePath();
  ctx.fillStyle = 'rgba(3, 22, 21, 0.93)';
  ctx.fill();
  ctx.fillStyle = r.accent;
  ctx.fillRect(cx - half, cy - hh, half * 2, 2);
  ctx.fillRect(cx - half, cy + hh - 2, half * 2, 2);

  ctx.textBaseline = 'alphabetic';
  label(
    ctx,
    r.eyebrow,
    cx,
    cy - (tall ? 14 : compact ? 10 : 6),
    'center',
    r.accent,
    eyebrowSize
  );
  ctx.font = displayFont(titleSize, 800);
  ctx.fillStyle = PAL.bone;
  ctx.textAlign = 'center';
  ctx.fillText(r.title, cx, cy + (tall ? 36 : compact ? 28 : 17));
  ctx.restore();
}

// ------------------------------------------------------- phone layout ----
//
// The same field notebook at a size that survives a 390px-wide screen.

function drawTopHudCompact(ctx: CanvasRenderingContext2D, s: HudState): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const tag = (text: string, x: number, align: 'left' | 'right' = 'left') =>
    label(ctx, text, x, 17, align, PAL.sage, 14);

  tag('SCORE', BOARD_X);
  ctx.font = displayFont(30, 800);
  ctx.fillStyle = PAL.bone;
  digits(ctx, String(Math.floor(s.score)), BOARD_X, 53, 22);

  tag('BEST', 170);
  ctx.textAlign = 'left';
  ctx.font = monoFont(20, 700);
  ctx.fillStyle = s.score > s.best && s.best > 0 ? PAL.sprout : PAL.sage;
  ctx.fillText(String(Math.max(s.best, 0)), 170, 38);
  coinGlyph(ctx, 177, 52, 7);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(String(s.coins), 189, 59);

  tag('LENGTH', 270);
  ctx.font = displayFont(28, 800);
  digits(ctx, String(s.length), 270, 52, 21);

  const px = 362;
  tag('PACE', px);
  for (let i = 0; i < PACE_TIERS.length; i++) {
    const pop = i === s.paceTier ? s.paceFlash : 0;
    scale(ctx, px + 5 + i * 12, 39, i <= s.paceTier, pop);
  }
  ctx.font = sansFont(20, 800);
  ctx.fillStyle = s.paceFlash > 0 ? mixFlash(s.paceFlash) : PAL.bone;
  ctx.textAlign = 'left';
  ctx.fillText(PACE_TIERS[s.paceTier].name, px + 64, 46);
  rail(ctx, px, 56, 190, s.paceProgress, PAL.tide);

  const fx = 594;
  const live = s.combo > 1;
  // Named like its neighbours: a bare ring says nothing.
  tag('FEAST', fx - 19);
  ctx.lineWidth = 4;
  ctx.strokeStyle = withAlpha(PAL.sage, 0.18);
  ctx.beginPath();
  ctx.arc(fx, 38, 19, 0, Math.PI * 2);
  ctx.stroke();
  if (live) {
    ctx.strokeStyle = s.comboFlash > 0 ? PAL.bone : PAL.sprout;
    ctx.beginPath();
    ctx.arc(fx, 38, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.comboLeft);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.font = displayFont(18, 800);
  ctx.fillStyle = live ? PAL.bone : withAlpha(PAL.sage, 0.75);
  ctx.fillText(live ? String(s.combo) : '-', fx, 45);
  ctx.textAlign = 'left';
  ctx.font = monoFont(20, 800);
  ctx.fillStyle = live ? PAL.sprout : withAlpha(PAL.sage, 0.75);
  ctx.fillText(`x${formatMult(live ? s.comboMultiplier : 1)}`, fx + 25, 45);

  tag('LIVES', RIGHT, 'right');
  for (let i = 0; i < s.maxLives; i++) {
    const cx = RIGHT - 11 - (s.maxLives - 1 - i) * 26;
    const alive = i < s.lives;
    const crack = i === s.lives ? Math.min(1, s.lostAge / 0.6) : 1;
    const wobble =
      alive && s.lives === 1 ? Math.sin(idleTime(s.time) * 9) * 0.16 : 0;
    drawEgg(ctx, cx, 41, 26, alive, crack, wobble);
  }
  ctx.restore();
}

/** The bottom band on the READY card: what a finger (or key) does. */
function drawCompactHint(
  ctx: CanvasRenderingContext2D,
  cy: number,
  s: HudState
): void {
  ctx.textAlign = 'center';
  ctx.font = sansFont(22, 700);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(openingLine(s), BOARD_X + BOARD_W / 2, cy + 5);
  if (s.countdown) {
    rail(
      ctx,
      BOARD_X + BOARD_W / 2 - 100,
      cy + 15,
      200,
      s.stateTime / READY_AUTO_START,
      PAL.tide
    );
  }
}

/** A power-up pod: name and seconds, or just the icon and seconds. */
function drawPodCompact(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: HudPowerUp,
  time: number,
  narrow: boolean
): void {
  const cfg = POWERUP_CONFIGS[p.type];
  const w = narrow ? 98 : 182;
  const h = 34;
  const expiring = p.left <= EXPIRY_WARNING;
  ctx.save();
  const dim = expiring && Math.floor(time * 5) % 2 !== 0;
  ctx.globalAlpha = blink(dim ? 0.45 : 1);
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = withAlpha(cfg.color, 0.16);
  ctx.fill();
  ctx.strokeStyle = withAlpha(cfg.color, 0.7);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawPowerUpIcon(ctx, p.type, x + 18, y + h / 2, 11, cfg.color);
  ctx.textAlign = 'left';
  ctx.font = sansFont(20, 800);
  ctx.fillStyle = PAL.bone;
  if (!narrow) ctx.fillText(cfg.label, x + 34, y + 24);
  ctx.textAlign = 'right';
  ctx.font = monoFont(20, 700);
  ctx.fillText(String(Math.ceil(p.left)), x + w - 12, y + 24);
  ctx.fillStyle = cfg.color;
  ctx.fillRect(
    x + 34,
    y + h - 4,
    (w - 48) * Math.max(0, Math.min(1, p.left / p.max)),
    3
  );
  ctx.restore();
}

// ------------------------------------------------------ upright layout ----
//
// The canvas is shown at 0.4 to 0.49 of its size on an upright phone, so type
// starts at 28. Two rows above the board; pods, guidance and room for a thumb
// below it.

const EDGE = 24;

function drawTopHudTall(ctx: CanvasRenderingContext2D, s: HudState): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const tag = (text: string, x: number, align: 'left' | 'right' = 'left') =>
    label(ctx, text, x, 34, align, PAL.sage, 28);

  tag('SCORE', EDGE);
  ctx.font = displayFont(44, 800);
  ctx.fillStyle = PAL.bone;
  digits(ctx, String(Math.floor(s.score)), EDGE, 80, 33);

  tag('BEST', 232);
  ctx.textAlign = 'left';
  ctx.font = monoFont(36, 700);
  ctx.fillStyle = s.score > s.best && s.best > 0 ? PAL.sprout : PAL.sage;
  ctx.fillText(String(Math.max(s.best, 0)), 232, 78);

  tag('COINS', 388);
  coinGlyph(ctx, 400, 66, 12);
  ctx.font = monoFont(36, 700);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(String(s.coins), 420, 78);

  tag('LIVES', CANVAS_W - EDGE, 'right');
  for (let i = 0; i < s.maxLives; i++) {
    const cx = CANVAS_W - EDGE - 17 - (s.maxLives - 1 - i) * 42;
    const alive = i < s.lives;
    const crack = i === s.lives ? Math.min(1, s.lostAge / 0.6) : 1;
    const wobble =
      alive && s.lives === 1 ? Math.sin(idleTime(s.time) * 9) * 0.16 : 0;
    drawEgg(ctx, cx, 68, 42, alive, crack, wobble);
  }

  // Second row: length, pace and the feast ring.
  label(ctx, 'LENGTH', EDGE, 122, 'left', PAL.sage, 28);
  ctx.font = displayFont(40, 800);
  ctx.fillStyle = PAL.bone;
  digits(ctx, String(s.length), EDGE, 166, 31);

  const px = 200;
  label(ctx, 'PACE', px, 122, 'left', PAL.sage, 28);
  for (let i = 0; i < PACE_TIERS.length; i++) {
    const pop = i === s.paceTier ? s.paceFlash : 0;
    ctx.save();
    ctx.translate(px + 10 + i * 24, 147);
    ctx.scale(1.8, 1.8);
    scale(ctx, 0, 0, i <= s.paceTier, pop);
    ctx.restore();
  }
  ctx.font = sansFont(30, 800);
  ctx.fillStyle = s.paceFlash > 0 ? mixFlash(s.paceFlash) : PAL.bone;
  ctx.textAlign = 'left';
  ctx.fillText(
    PACE_TIERS[s.paceTier].name,
    px + PACE_TIERS.length * 24 + 8,
    158
  );
  rail(ctx, px, 172, 290, s.paceProgress, PAL.tide);

  const fx = 650;
  const fy = 140;
  const live = s.combo > 1;
  label(ctx, 'FEAST', fx - 52, fy + 10, 'right', PAL.sage, 28);
  ctx.lineWidth = 7;
  ctx.strokeStyle = withAlpha(PAL.sage, 0.18);
  ctx.beginPath();
  ctx.arc(fx, fy, 38, 0, Math.PI * 2);
  ctx.stroke();
  if (live) {
    ctx.strokeStyle = s.comboFlash > 0 ? PAL.bone : PAL.sprout;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(fx, fy, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.comboLeft);
    ctx.stroke();
  }
  if (s.comboFlash > 0) {
    ctx.strokeStyle = withAlpha(PAL.sprout, s.comboFlash);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(fx, fy, 38 + (1 - s.comboFlash) * 18, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.font = displayFont(34, 800);
  ctx.fillStyle = live ? PAL.bone : withAlpha(PAL.sage, 0.75);
  ctx.fillText(live ? String(s.combo) : '-', fx, fy + 12);
  ctx.textAlign = 'right';
  ctx.font = monoFont(32, 800);
  ctx.fillStyle = live ? PAL.sprout : withAlpha(PAL.sage, 0.75);
  ctx.fillText(
    `x${formatMult(live ? s.comboMultiplier : 1)}`,
    CANVAS_W - EDGE,
    fy + 12
  );
  ctx.restore();
}

function drawFootTall(
  ctx: CanvasRenderingContext2D,
  s: HudState,
  tall: Tall
): void {
  const top = tall.footY;
  const room = tall.height - top;
  const mid = CANVAS_W / 2;
  const cy = top + Math.min(40, room / 2);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  if (s.state === 'ready') {
    ctx.textAlign = 'center';
    ctx.font = sansFont(32, 700);
    ctx.fillStyle = PAL.bone;
    ctx.fillText(openingLine(s), mid, cy + 11);
    if (s.countdown) {
      rail(
        ctx,
        mid - 160,
        cy + 24,
        320,
        s.stateTime / READY_AUTO_START,
        PAL.tide
      );
    }
  } else {
    let x = EDGE;
    const narrow = s.powerUps.length > 1;
    for (const p of s.powerUps) {
      drawPodTall(ctx, x, cy - 26, p, s.time, narrow);
      x += narrow ? 134 : 260;
    }
    const hint = guidance(s);
    ctx.font = sansFont(30, 700);
    const w = ctx.measureText(hint).width;
    const right = CANVAS_W - EDGE;
    if (x + w + 48 < right) {
      ctx.textAlign = 'right';
      ctx.fillStyle = s.state === 'dying' ? UI.bad : PAL.sage;
      ctx.fillText(hint, right, cy + 10);
      if (s.state === 'playing' && s.applesToNext !== null) {
        drawApple(ctx, right - w - 20, cy, 11);
      }
    }
  }

  // Where a thumb can swipe without covering the board.
  if (room >= 116) {
    const y = top + Math.min(room - 24, 128);
    ctx.save();
    ctx.translate(mid - 140, y);
    ctx.scale(1.6, 1.6);
    ctx.globalAlpha = 0.6;
    swipeGlyph(ctx, 0, 0);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = sansFont(28, 600);
    ctx.fillStyle = PAL.sage;
    ctx.fillText('swipe anywhere', mid + 14, y + 10);
  }
  ctx.restore();
}

/** A power-up pod: its name and seconds, or the icon and seconds. */
function drawPodTall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: HudPowerUp,
  time: number,
  narrow: boolean
): void {
  const cfg = POWERUP_CONFIGS[p.type];
  const w = narrow ? 124 : 250;
  const h = 52;
  const expiring = p.left <= EXPIRY_WARNING;
  ctx.save();
  const dim = expiring && Math.floor(time * 5) % 2 !== 0;
  ctx.globalAlpha = blink(dim ? 0.45 : 1);
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = withAlpha(cfg.color, 0.16);
  ctx.fill();
  ctx.strokeStyle = withAlpha(cfg.color, 0.7);
  ctx.lineWidth = 2;
  ctx.stroke();
  drawPowerUpIcon(ctx, p.type, x + 28, y + h / 2, 17, cfg.color);
  ctx.textAlign = 'left';
  ctx.font = sansFont(28, 800);
  ctx.fillStyle = PAL.bone;
  if (!narrow) ctx.fillText(cfg.label, x + 54, y + 36);
  ctx.textAlign = 'right';
  ctx.font = monoFont(30, 700);
  ctx.fillText(String(Math.ceil(p.left)), x + w - 18, y + 36);
  ctx.fillStyle = cfg.color;
  const k = Math.max(0, Math.min(1, p.left / p.max));
  ctx.fillRect(x + 50, y + h - 6, (w - 72) * k, 4);
  ctx.restore();
}

/** The READY card on the upright board, below the hatchling it is about. */
function drawReadyCardTall(
  ctx: CanvasRenderingContext2D,
  appear: number,
  alpha: number,
  progress: number,
  screen: { touch?: boolean; countdown?: number | null },
  tall: Tall
): void {
  const w = 660;
  const h = 270;
  const cx = CANVAS_W / 2;
  const x = cx - w / 2;
  const rise = (1 - ease.outBack(appear)) * 24;
  const y =
    Math.min(tall.board.y + tall.board.h * 0.62, tall.height - h - 100) + rise;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * Math.min(1, appear * 2)));
  roundRectPath(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(3, 20, 21, 0.93)';
  ctx.fill();
  ctx.strokeStyle = withAlpha(PAL.bone, 0.2);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  label(ctx, 'A NEW HATCHLING', cx, y + 52, 'center', PAL.sprout, 28);
  ctx.font = displayFont(60, 800);
  ctx.fillStyle = PAL.bone;
  ctx.textAlign = 'center';
  ctx.fillText('READY', cx, y + 124);
  const tw = ctx.measureText('READY').width;
  drawApple(ctx, cx - tw / 2 - 44, y + 102, 18);
  drawEgg(ctx, cx + tw / 2 + 44, y + 102, 40, true);

  ctx.font = sansFont(34, 600);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(
    screen.touch
      ? 'Swipe to slither. Tap to start.'
      : 'Press an arrow or WASD to slither.',
    cx,
    y + 182
  );
  ctx.font = sansFont(30, 500);
  if (screen.countdown) {
    ctx.fillStyle = PAL.sprout;
    ctx.fillText(`Or it starts by itself in ${screen.countdown}`, cx, y + 230);
    rail(ctx, x + 36, y + h - 20, w - 72, progress, withAlpha(PAL.tide, 0.8));
  } else {
    ctx.fillStyle = PAL.sage;
    ctx.fillText("Eat, grow, don't bite yourself.", cx, y + 230);
  }
  ctx.restore();
}

/**
 * The end of a run, upright. The shell shrinks this picture to fit the
 * results, so the small readouts go and one card says how far the run got,
 * at 42 units and up.
 */
export function drawTallEnd(
  ctx: CanvasRenderingContext2D,
  tall: Tall,
  s: HudState
): void {
  const w = 600;
  const h = 300;
  const x = (CANVAS_W - w) / 2;
  const y = Math.round(tall.height / 2 - h / 2);
  const mid = CANVAS_W / 2;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(3, 22, 21, 0.93)';
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.fillStyle = PAL.sage;
  ctx.fillRect(x + 24, y, w - 48, 4);
  label(ctx, 'SHED AT', mid, y + 76, 'center', PAL.sage, 42);
  ctx.textAlign = 'center';
  ctx.font = displayFont(84, 800);
  ctx.fillStyle = PAL.bone;
  ctx.fillText(`LENGTH ${s.length}`, mid, y + 176);
  ctx.font = sansFont(42, 700);
  ctx.fillStyle = PAL.sage;
  ctx.fillText(`Pace: ${PACE_TIERS[s.paceTier].name}`, mid, y + 252);
  ctx.restore();
}

/** The band behind the upright readouts. */
export function drawTallBands(ctx: CanvasRenderingContext2D, tall: Tall): void {
  ctx.save();
  const top = ctx.createLinearGradient(0, 0, 0, TALL_HUD);
  top.addColorStop(0, PAL.bandEdge);
  top.addColorStop(1, PAL.band);
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, CANVAS_W, TALL_HUD);
  ctx.fillStyle = PAL.band;
  ctx.fillRect(0, tall.footY, CANVAS_W, tall.height - tall.footY);
  ctx.fillStyle = 'rgba(157, 188, 171, 0.16)';
  ctx.fillRect(0, TALL_HUD - 1, CANVAS_W, 1);
  ctx.fillRect(0, tall.footY, CANVAS_W, 1);
  ctx.restore();
}

// ------------------------------------------------------------ helpers ----

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: 'left' | 'right' | 'center' = 'left',
  color: string = PAL.sage,
  size = 10
): void {
  ctx.save();
  ctx.font = sansFont(size, 800);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  const w = trackedWidth(ctx, text, 1.6);
  const sx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  tracked(ctx, text, sx, y, 1.6);
  ctx.restore();
}

/** Digits in fixed-width cells, so a ticking number never shifts. */
function digits(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  cell: number
): void {
  ctx.textAlign = 'center';
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x + cell * i + cell / 2, y);
  }
}

function rail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  t: number,
  color: string
): void {
  const k = Math.max(0, Math.min(1, t));
  ctx.save();
  ctx.fillStyle = withAlpha(PAL.sage, 0.14);
  ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * k, 2);
  ctx.restore();
}

/** One snake scale: a keeled diamond, filled when the tier is reached. */
function scale(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  on: boolean,
  pop: number
): void {
  const s = 1 + pop * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(5, 0);
  ctx.lineTo(0, 6.5);
  ctx.lineTo(-5, 0);
  ctx.closePath();
  if (on) {
    ctx.fillStyle = pop > 0 ? '#e6fffb' : PAL.tide;
    ctx.fill();
    // The keel: a darker ridge down the middle of the scale.
    ctx.strokeStyle = withAlpha(PAL.case, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 4);
    ctx.stroke();
  } else {
    ctx.strokeStyle = withAlpha(PAL.sage, 0.35);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function keycap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  inner: () => void
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 5);
  ctx.fillStyle = PAL.frameDark;
  ctx.fill();
  ctx.strokeStyle = withAlpha(PAL.bone, 0.22);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = withAlpha(PAL.bone, 0.08);
  ctx.fillRect(x + 3, y + h - 3, w - 6, 1);
  inner();
  ctx.restore();
}

function arrowGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: 'up' | 'down' | 'left' | 'right'
): void {
  const a = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[
    dir
  ];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a);
  ctx.fillStyle = PAL.bone;
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3, -5);
  ctx.lineTo(-3, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A fingertip with a motion trail: "swipe". */
function swipeGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
): void {
  ctx.save();
  ctx.strokeStyle = withAlpha(PAL.bone, 0.45);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy);
  ctx.lineTo(cx + 2, cy);
  ctx.stroke();
  ctx.fillStyle = PAL.bone;
  ctx.beginPath();
  ctx.arc(cx + 7, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function formatMult(m: number): string {
  return Number.isInteger(m) ? `${m}` : m.toFixed(1);
}

function mixFlash(k: number): string {
  return k > 0.5 ? '#e6fffb' : PAL.tide;
}

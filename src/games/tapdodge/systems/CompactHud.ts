// The same signage for a phone, where the canvas is shown at about half
// size: fewer words, each 20 logical px or more. Same plates, same places.

import {
  UI,
  displayFont,
  monoFont,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import { POWERUP_CONFIG } from '../entities/PowerUp';
import type { HudState, Popup } from './HudRenderer';
import {
  beamPicture,
  chevron,
  chevronPair,
  icon,
  plate,
  wedgePath,
} from './icons';
import { DECK_Y, GANTRY_H, VIEW_H, VIEW_W } from './layout';
import { RUSH_HOT, SHIP } from './palette';
import { TALL_DECK, TALL_GANTRY } from './upright';

const BAND = '#05070f';
const PLATE_Y = 5;
const PLATE_H = 48;

function rail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  t: number,
  color: string
): void {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fillRect(x, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, t)), 4);
}

export function renderCompactBands(
  ctx: CanvasRenderingContext2D,
  s: HudState
): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = BAND;
  ctx.fillRect(0, 0, VIEW_W, GANTRY_H);
  ctx.fillRect(0, DECK_Y, VIEW_W, VIEW_H - DECK_Y);
  ctx.fillStyle = s.accent;
  ctx.fillRect(0, GANTRY_H - 2, VIEW_W, 2);
  ctx.fillRect(0, DECK_Y, VIEW_W, 2);

  score(ctx, s);
  zone(ctx, s);
  fever(ctx, s);
  deck(ctx, s);
  ctx.restore();
}

function score(ctx: CanvasRenderingContext2D, s: HudState): void {
  plate(ctx, 8, PLATE_Y, 226, PLATE_H, { strip: s.accent });
  ctx.textAlign = 'center';
  ctx.font = displayFont(30, 800);
  // Past the old best the number turns the zone's colour.
  ctx.fillStyle = s.score > s.best && s.best > 0 ? s.accent : UI.ink;
  ctx.fillText(String(Math.max(0, Math.floor(s.score))), 121, PLATE_Y + 36);
}

function zone(ctx: CanvasRenderingContext2D, s: HudState): void {
  const w = 300;
  const x = (VIEW_W - w) / 2;
  const rush = s.rushPhase === 'active';
  const warn = s.rushPhase === 'warning';
  const tone = rush || warn ? RUSH_HOT : s.accent;
  plate(ctx, x, PLATE_Y, w, PLATE_H, { strip: tone });

  let text = s.zoneName;
  let color = s.accent;
  let progress = s.zoneProgress;
  if (rush) {
    text = `RUSH ${Math.max(0, s.rushTimer).toFixed(1)}s`;
    color = RUSH_HOT;
    progress = s.rushTimer / s.rushLength;
  } else if (warn) {
    text = 'RUSH COMING';
    color = !s.flashes || Math.floor(s.time * 6) % 2 === 0 ? RUSH_HOT : UI.ink;
    progress = 0;
  }
  ctx.textAlign = 'center';
  ctx.font = sansFont(22, 800);
  ctx.fillStyle = color;
  ctx.fillText(text, x + w / 2, PLATE_Y + 30);
  rail(ctx, x + 16, PLATE_Y + 39, w - 32, progress, tone);
}

function fever(ctx: CanvasRenderingContext2D, s: HudState): void {
  const w = 226;
  const x = VIEW_W - 8 - w;
  plate(ctx, x, PLATE_Y, w, PLATE_H, {
    strip: s.feverColor,
    border:
      s.flashes && s.feverFlash > 0
        ? `rgba(255, 255, 255, ${(0.2 + s.feverFlash).toFixed(3)})`
        : undefined,
  });
  // A live chain takes the fever's name: it is the thing to keep alive.
  ctx.textAlign = 'left';
  ctx.font = sansFont(20, 800);
  ctx.fillStyle = s.chain > 0 ? UI.ink : s.feverColor;
  ctx.fillText(
    s.chain > 0 ? `CHAIN x${s.chain}` : s.feverName,
    x + 12,
    PLATE_Y + 31
  );
  ctx.textAlign = 'right';
  ctx.font = displayFont(22, 800);
  ctx.fillStyle = s.feverColor;
  ctx.fillText(`x${s.feverMult.toFixed(1)}`, x + w - 12, PLATE_Y + 32);
  rail(ctx, x + 12, PLATE_Y + 39, w - 24, s.feverProgress, s.feverColor);
}

function deck(ctx: CanvasRenderingContext2D, s: HudState): void {
  const y = DECK_Y + 5;
  let x = 8;
  for (const p of s.powerUps.slice(0, 4)) {
    const style = POWERUP_CONFIG[p.type];
    const w = 156;
    plate(ctx, x, y, w, 36, { cut: 6, strip: null });
    icon(ctx, style.icon, x + 19, y + 18, 22, style.color);
    ctx.textAlign = 'left';
    ctx.font = sansFont(20, 800);
    ctx.fillStyle = UI.ink;
    ctx.fillText(style.label, x + 38, y + 23);
    rail(ctx, x + 38, y + 28, w - 48, p.left / p.max, style.color);
    x += w + 6;
  }

  for (let i = 0; i < s.maxLives; i++) {
    const cx = VIEW_W - 100 + i * 36;
    const cy = DECK_Y + 23;
    const alive = i < s.lives;
    const last = alive && s.lives === 1;
    ctx.save();
    wedgePath(ctx, cx, cy, 26, 28);
    if (alive) {
      ctx.globalAlpha =
        last && s.flashes ? 0.55 + 0.45 * Math.abs(Math.sin(s.time * 6)) : 1;
      ctx.fillStyle = last ? UI.bad : SHIP.hull;
      ctx.fill();
    } else {
      ctx.strokeStyle = UI.lineStrong;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Upright: the gantry is two rows (score and fever over the zone sign) and
 * the deck is at the foot, with every word 28 or more.
 */
export function renderTallBands(
  ctx: CanvasRenderingContext2D,
  s: HudState,
  height: number
): void {
  const deckY = height - TALL_DECK;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = BAND;
  ctx.fillRect(0, 0, VIEW_W, TALL_GANTRY);
  ctx.fillRect(0, deckY, VIEW_W, TALL_DECK);
  ctx.fillStyle = s.accent;
  ctx.fillRect(0, TALL_GANTRY - 3, VIEW_W, 3);
  ctx.fillRect(0, deckY, VIEW_W, 3);

  plate(ctx, 8, 8, 300, 64, { strip: s.accent });
  ctx.textAlign = 'center';
  ctx.font = displayFont(44, 800);
  ctx.fillStyle = s.score > s.best && s.best > 0 ? s.accent : UI.ink;
  ctx.fillText(String(Math.max(0, Math.floor(s.score))), 158, 57);

  const fx = VIEW_W - 308;
  plate(ctx, fx, 8, 300, 64, {
    strip: s.feverColor,
    border:
      s.flashes && s.feverFlash > 0
        ? `rgba(255, 255, 255, ${(0.2 + s.feverFlash).toFixed(3)})`
        : undefined,
  });
  ctx.textAlign = 'left';
  ctx.font = sansFont(30, 800);
  ctx.fillStyle = s.chain > 0 ? UI.ink : s.feverColor;
  const words = s.chain > 0 ? `CHAIN x${s.chain}` : s.feverName;
  ctx.fillText(words, fx + 14, 49, 196);
  ctx.textAlign = 'right';
  ctx.font = displayFont(30, 800);
  ctx.fillStyle = s.feverColor;
  ctx.fillText(`x${s.feverMult.toFixed(1)}`, fx + 286, 50);
  rail(ctx, fx + 14, 61, 272, s.feverProgress, s.feverColor);

  const rush = s.rushPhase === 'active';
  const warn = s.rushPhase === 'warning';
  const tone = rush || warn ? RUSH_HOT : s.accent;
  plate(ctx, 8, 80, VIEW_W - 16, 62, { strip: tone });
  let text = `ZONE ${s.zone + 1}  ${s.zoneName}`;
  let color = s.accent;
  let progress = s.zoneProgress;
  if (rush) {
    text = `RUSH ${Math.max(0, s.rushTimer).toFixed(1)}s`;
    color = RUSH_HOT;
    progress = s.rushTimer / s.rushLength;
  } else if (warn) {
    text = 'RUSH COMING';
    color = !s.flashes || Math.floor(s.time * 6) % 2 === 0 ? RUSH_HOT : UI.ink;
    progress = 0;
  }
  ctx.textAlign = 'center';
  ctx.font = sansFont(30, 800);
  ctx.fillStyle = color;
  ctx.fillText(text, VIEW_W / 2, 120, VIEW_W - 60);
  rail(ctx, 24, 132, VIEW_W - 48, progress, tone);

  let x = 8;
  for (const p of s.powerUps.slice(0, 4)) {
    const style = POWERUP_CONFIG[p.type];
    const w = 159;
    plate(ctx, x, deckY + 12, w, 60, { cut: 7, strip: null });
    icon(ctx, style.icon, x + 18, deckY + 38, 24, style.color);
    ctx.textAlign = 'left';
    ctx.font = sansFont(28, 800);
    ctx.fillStyle = UI.ink;
    ctx.fillText(style.label, x + 32, deckY + 48, w - 34);
    rail(ctx, x + 12, deckY + 60, w - 24, p.left / p.max, style.color);
    x += w + 2;
  }
  for (let i = 0; i < s.maxLives; i++) {
    const cx = VIEW_W - 126 + i * 46;
    const alive = i < s.lives;
    const last = alive && s.lives === 1;
    ctx.save();
    wedgePath(ctx, cx, deckY + 43, 36, 40);
    if (alive) {
      ctx.globalAlpha =
        last && s.flashes ? 0.55 + 0.45 * Math.abs(Math.sin(s.time * 6)) : 1;
      ctx.fillStyle = last ? UI.bad : SHIP.hull;
      ctx.fill();
    } else {
      ctx.strokeStyle = UI.lineStrong;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function renderCompactPopups(
  ctx: CanvasRenderingContext2D,
  popups: Popup[],
  size = 24
): void {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(5, 7, 15, 0.9)';
  for (const p of popups) {
    const k = p.life / p.max;
    const y = p.y - (1 - k) * 34;
    ctx.globalAlpha = Math.min(1, k / 0.4);
    ctx.font = sansFont(size - 2, 800);
    const lw = p.label ? ctx.measureText(`${p.label} `).width : 0;
    ctx.font = monoFont(size, 800);
    const vw = ctx.measureText(p.value).width;
    const total = lw + vw;
    const x = Math.max(8, Math.min(VIEW_W - 8 - total, p.x - total / 2));
    if (p.label) {
      ctx.font = sansFont(size - 2, 800);
      ctx.strokeText(p.label, x, y);
      ctx.fillStyle = p.value ? UI.ink : p.color;
      ctx.fillText(p.label, x, y);
    }
    ctx.font = monoFont(size, 800);
    ctx.strokeText(p.value, x + lw, y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.value, x + lw, y);
  }
  ctx.restore();
}

/** `t` 0..1 through the READY beat. */
export function renderCompactReady(
  ctx: CanvasRenderingContext2D,
  accent: string,
  t: number,
  touch: boolean
): void {
  const w = 620;
  const h = 366;
  const x = (VIEW_W - w) / 2;
  const y = 104;
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 8);
  plate(ctx, x, y, w, h, {
    strip: accent,
    cut: 12,
    fill: 'rgba(6, 9, 18, 0.95)',
  });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = displayFont(40, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText('TAP DODGE', VIEW_W / 2, y + 58);
  ctx.fillStyle = UI.line;
  ctx.fillRect(x + 28, y + 78, w - 56, 1);

  const rows = [
    {
      title: 'HOP',
      how: touch ? 'Tap a side, or drag' : 'Left / Right, or A D',
    },
    {
      title: 'JUMP',
      how: touch ? 'Swipe up over LOW' : 'Up or W over LOW',
    },
    {
      title: 'DUCK',
      how: touch ? 'Swipe down under HIGH' : 'Down or S under HIGH',
    },
  ];
  rows.forEach((row, i) => {
    const ry = y + 126 + i * 62;
    ctx.strokeStyle = accent;
    if (i === 0) {
      chevron(ctx, x + 44, ry - 9, 24, 'left', 4);
      chevron(ctx, x + 72, ry - 9, 24, 'right', 4);
    } else {
      chevronPair(ctx, x + 58, ry - 9, 24, i === 1 ? 'up' : 'down', 4);
    }
    ctx.textAlign = 'left';
    ctx.font = sansFont(28, 800);
    ctx.fillStyle = UI.ink;
    ctx.fillText(row.title, x + 102, ry);
    ctx.font = sansFont(24, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(row.how, x + 204, ry);
    // What the word means, drawn: the beam itself at the end of its row.
    if (i > 0) beamPicture(ctx, x + w - 100, ry - 29, 76, i === 1 ? 'low' : 'high');
  });

  rail(ctx, x + 28, y + h - 62, w - 56, 1 - t, accent);
  ctx.textAlign = 'center';
  ctx.font = sansFont(28, 800);
  ctx.fillStyle = UI.ink;
  ctx.fillText(
    touch ? 'TAP TO START' : 'PRESS A KEY TO START',
    VIEW_W / 2,
    y + h - 20
  );
  ctx.restore();
}

// Who is bowling and what they just did, during a rival's frame.

import { getPlayerSettings } from '@/lib/playerSettings';
import type { Rival } from '../content/rivals';
import { heading, plate, text, INK, INK_DIM } from '../ui/paint';
import type { Ctx } from './camera';
import { drawPortrait, type Mood } from './portrait';

export interface RivalNote {
  title: string;
  quote: string;
  mood: Mood;
  /** Seconds since the ball came to rest. */
  age: number;
}

export interface RivalTurnView {
  rival: Rival;
  /** 0..9. */
  frame: number;
  note: RivalNote | null;
  touch: boolean;
}

/**
 * The card and the skip plate stay out of the lane's way; the banner only comes
 * up once the ball has landed.
 */
export function drawRivalTurn(ctx: Ctx, { rival, frame, note, touch }: RivalTurnView): void {
  plate(ctx, 8, 214, 132, 196, 'rgba(36,17,9,0.92)', '#e8a93c', 14);
  drawPortrait(ctx, rival.portrait, 74, 344, 112, note?.mood ?? 'calm');
  text(ctx, rival.nickname, 74, 364, 16, INK, 'center', 122);
  text(ctx, `Frame ${frame + 1}`, 74, 390, 20, INK_DIM, 'center', 122);

  if (note) {
    const pop = Math.min(1, note.age / 0.14);
    plate(ctx, 160, 476, 440, note.quote ? 110 : 86, 'rgba(36,17,9,0.95)', '#e8a93c', 20);
    text(ctx, `${rival.nickname} bowls`, 380, 498, 20, INK_DIM, 'center', 420);
    heading(ctx, note.title, 380, 533, getPlayerSettings().reducedMotion ? 38 : 30 + pop * 8, note.mood === 'happy' ? '#ffd27a' : INK, 'center', 420);
    if (note.quote) text(ctx, `"${note.quote}"`, 380, 567, 20, INK, 'center', 420);
  }

  plate(ctx, 616, 528, 176, 56, 'rgba(36,17,9,0.95)', '#e8a93c', 16);
  text(ctx, touch ? 'Tap to skip' : 'Space to skip', 704, 557, 22, INK, 'center', 160);
}

/** The same, for an upright phone: their card fills the deck under the lane. */
export function drawTallRivalTurn(ctx: Ctx, { rival, frame, note, touch }: RivalTurnView, deck: number, height: number): void {
  ctx.fillStyle = 'rgba(30,14,7,0.96)';
  ctx.fillRect(0, deck, 800, height - deck);
  ctx.fillStyle = '#e8a93c';
  ctx.fillRect(0, deck, 800, 4);
  plate(ctx, 16, deck + 22, 200, 290, 'rgba(36,17,9,0.92)', '#e8a93c', 20);
  drawPortrait(ctx, rival.portrait, 116, deck + 222, 180, note?.mood ?? 'calm');
  text(ctx, rival.short, 116, deck + 256, 30, INK, 'center', 184);
  text(ctx, `Frame ${frame + 1}`, 116, deck + 292, 28, INK_DIM, 'center', 184);

  text(ctx, `${rival.nickname} bowls`, 508, deck + 56, 32, INK_DIM, 'center', 540);
  if (note) {
    const pop = Math.min(1, note.age / 0.14);
    heading(ctx, note.title, 508, deck + 134, getPlayerSettings().reducedMotion ? 64 : 48 + pop * 16, note.mood === 'happy' ? '#ffd27a' : INK, 'center', 540);
    if (note.quote) text(ctx, `"${note.quote}"`, 508, deck + 214, 30, INK, 'center', 548);
  }

  plate(ctx, 480, deck + 262, 300, 84, 'rgba(36,17,9,0.95)', '#e8a93c', 22);
  text(ctx, touch ? 'Tap to skip' : 'Space to skip', 630, deck + 305, 32, INK, 'center', 280);
}

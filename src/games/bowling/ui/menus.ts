// The front of house: title, ladder, trick board, ball rack and score cards.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BALLS, BALL_ORDER } from '../content/balls';
import { RIVALS, type Rival } from '../content/rivals';
import { TRICKS } from '../content/tricks';
import { VENUES } from '../content/venues';
import { PATTERNS } from '../logic/oil';
import { pinSpot } from '../logic/physics';
import { ballNeeds, totalStars, tricksCleared, type BowlSave } from '../logic/save';
import { paintBall } from '../render/ball';
import type { Ctx } from '../render/camera';
import { drawPortrait } from '../render/portrait';
import type { Button } from './buttons';
import { arrow, button, heading, INK, INK_DIM, plate, star, stripes, text, wrap } from './paint';

const BURST = ['#f4b63b', '#ee7b25', '#d2442c', '#8a2f22'];
const byId = (buttons: readonly Button[], id: string): Button => buttons.find(b => b.id === id)!;

export function backdrop(ctx: Ctx, time: number, cx = 400, cy = 180, colors: readonly string[] = BURST, height = 600): void {
  ctx.fillStyle = '#2a140c';
  ctx.fillRect(0, 0, 800, height);
  const spin = time * 0.05;
  for (let i = 0; i < 28; i++) {
    const a = spin + (i / 28) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#3a1d10' : '#44210f';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const far = Math.max(900, height * 1.2);
    ctx.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
    ctx.lineTo(cx + Math.cos(a + 0.224) * far, cy + Math.sin(a + 0.224) * far);
    ctx.closePath();
    ctx.fill();
  }
  stripes(ctx, 0, 0, 800, colors, 4);
  stripes(ctx, 0, height - 16, 800, [...colors].reverse(), 4);
}

export interface TitleView {
  time: number;
  focus: string;
  buttons: Button[];
  save: BowlSave;
  lane: string;
  touch: boolean;
}

export function drawTitle(ctx: Ctx, view: TitleView): void {
  const { time, focus, buttons, save } = view;
  backdrop(ctx, time, 400, 134);
  // Sunburst crest.
  for (let i = 0; i < 18; i++) {
    const a = Math.PI + (i / 17) * Math.PI;
    ctx.strokeStyle = BURST[i % 3];
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(400 + Math.cos(a) * 118, 156 + Math.sin(a) * 92);
    ctx.lineTo(400 + Math.cos(a) * 208, 156 + Math.sin(a) * 128);
    ctx.stroke();
  }
  plate(ctx, 116, 92, 568, 132, '#7a2416', INK, 40);
  heading(ctx, 'RETRO STRIKE', 400, 148, 56, INK, 'center', 530);
  stripes(ctx, 180, 186, 440, BURST.slice(0, 3), 6);
  text(ctx, save.bestGame ? `Best game ${save.bestGame}` : 'Ten frames. Six rivals. One crown.', 400, 248, 21, INK_DIM);

  // A ball and pins on either side, gently alive.
  paintBall(ctx, save.ball, 112, 440 + Math.sin(time * 1.6) * 5, 66, time * 1.1, [0.9, 0.3, 0.3]);
  for (const [dx, dy, lean] of [[0, 0, -0.05], [46, 14, 0.07], [-44, 16, -0.09]] as const) {
    bigPin(ctx, 690 + dx, 500 + dy, 1, lean + Math.sin(time * 1.3 + dx) * 0.012);
  }

  button(ctx, byId(buttons, 'quick'), 'QUICK GAME', focus === 'quick', 24);
  button(ctx, byId(buttons, 'league'), 'LEAGUE', focus === 'league', 24);
  button(ctx, byId(buttons, 'tricks'), 'TRICK SHOTS', focus === 'tricks', 24);
  button(ctx, byId(buttons, 'rack'), 'BALL RACK', focus === 'rack', 24);
  for (const [id, dir] of [['lane-', -1], ['lane+', 1]] as const) {
    const b = buttons.find(x => x.id === id);
    if (!b) continue;
    plate(ctx, b.x, b.y, b.w, b.h);
    arrow(ctx, b.x + b.w / 2, b.y + b.h / 2, dir);
  }
  const note: Record<string, string> = {
    quick: `Lane: ${view.lane}`,
    league: save.beaten >= RIVALS.length ? 'Champion' : `Rung ${save.beaten + 1} of ${RIVALS.length}`,
    tricks: `${totalStars(save)} of ${TRICKS.length * 3} stars`,
    rack: `Rolling the ${BALLS[save.ball].name}`,
  };
  text(ctx, note[focus.startsWith('lane') ? 'quick' : focus] ?? '', 400, 565, 20, INK);
}

/** A standing pin drawn face-on for menus, `s` = 1 is 110px tall. */
export function bigPin(ctx: Ctx, x: number, y: number, s: number, lean: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbf4e4';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.bezierCurveTo(-24, -26, -22, -48, -8, -68);
  ctx.bezierCurveTo(-4, -76, -7, -82, -9, -92);
  ctx.bezierCurveTo(-11, -116, 11, -116, 9, -92);
  ctx.bezierCurveTo(7, -82, 4, -76, 8, -68);
  ctx.bezierCurveTo(22, -48, 24, -26, 10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d0342c';
  ctx.fillRect(-7, -82, 14, 5);
  ctx.fillRect(-7, -73, 14, 5);
  ctx.restore();
}

export function drawLadder(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave): void {
  backdrop(ctx, time, 400, 40);
  heading(ctx, 'THE LEAGUE', 400, 46, 36);
  RIVALS.forEach((rival, i) => {
    const b = byId(buttons, `rival${i}`);
    const venue = VENUES[rival.venue];
    const locked = Boolean(b.disabled);
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : focus === b.id ? '#6e2a18' : '#3d1f12', focus === b.id ? INK : venue.trim, 14);
    if (focus === b.id) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.fillStyle = locked ? '#1b100c' : venue.wall;
    ctx.beginPath();
    ctx.roundRect(b.x + 9, b.y + 9, 108, 112, 10);
    ctx.fill();
    drawPortrait(ctx, rival.portrait, b.x + 63, b.y + 121, 104, i < save.beaten ? 'sad' : 'calm');
    if (locked) {
      ctx.fillStyle = 'rgba(15,8,5,0.86)';
      ctx.beginPath();
      ctx.roundRect(b.x + 9, b.y + 9, 108, 112, 10);
      ctx.fill();
      heading(ctx, '?', b.x + 63, b.y + 66, 46, '#8d7a68');
    }
    const x = b.x + 128;
    heading(ctx, locked ? `RUNG ${i + 1}` : rival.nickname.toUpperCase(), x, b.y + 28, 19, locked ? '#a5907c' : INK, 'left', 226);
    text(ctx, locked ? `Beat ${RIVALS[i - 1].nickname} first` : rival.name, x, b.y + 56, 19, INK_DIM, 'left', 226);
    if (!locked) {
      text(ctx, `${PATTERNS[rival.pattern].name} oil`, x, b.y + 82, 17, INK_DIM, 'left', 226);
      if (i < save.beaten) {
        star(ctx, x + 10, b.y + 108, 11, '#f4e3b0');
        text(ctx, `Beaten, best ${save.bestByRival[i]}`, x + 28, b.y + 108, 17, INK, 'left', 196);
      } else {
        text(ctx, 'Waiting for you', x, b.y + 108, 17, '#ffb45e', 'left', 226);
      }
    }
  });
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back');
}

export function drawIntro(ctx: Ctx, time: number, focus: string, buttons: Button[], rival: Rival, save: BowlSave, rung: number): void {
  const venue = VENUES[rival.venue];
  backdrop(ctx, time, 190, 320, venue.stripes);
  heading(ctx, rival.nickname.toUpperCase(), 400, 60, 40, INK, 'center', 740);
  text(ctx, `${rival.name}. ${rival.style}.`, 400, 100, 21, INK_DIM, 'center', 740);
  plate(ctx, 60, 132, 270, 300, venue.wall, venue.trim, 18);
  drawPortrait(ctx, rival.portrait, 195, 428 + Math.sin(time * 1.8) * 2, 270, 'calm');
  plate(ctx, 362, 132, 378, 140, '#f6e6c4', '#7a2416', 22);
  wrap(ctx, `"${rival.intro}"`, 551, 172, 340, 23, '#3a170c', 32);
  plate(ctx, 362, 290, 378, 142);
  const pattern = PATTERNS[rival.pattern];
  heading(ctx, venue.name, 551, 320, 20, INK, 'center', 350);
  text(ctx, `${pattern.name} oil, ${pattern.feet} feet`, 551, 352, 19, INK_DIM, 'center', 350);
  text(ctx, pattern.tip, 551, 380, 19, INK, 'center', 356);
  text(ctx, rung < save.beaten ? `Your best here: ${save.bestByRival[rung]}` : 'Win by one pin to move up', 551, 410, 18, '#ffb45e', 'center', 350);
  if (rival.reward && rung >= save.beaten) text(ctx, `Prize: their ${BALLS[rival.reward].name} ball`, 400, 466, 21, INK);
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back');
  button(ctx, byId(buttons, 'play'), 'BOWL', focus === 'play', 28);
}

export function diagram(ctx: Ctx, cx: number, cy: number, pins: readonly number[]): void {
  for (let n = 1; n <= 10; n++) {
    const spot = pinSpot(n);
    ctx.fillStyle = pins.includes(n) ? '#fff7e6' : 'rgba(255,240,215,0.14)';
    ctx.beginPath();
    ctx.arc(cx + spot.x * 1.45, cy - (spot.z - 735.6) * 1.45, pins.includes(n) ? 6.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTricks(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave, runStars: number): void {
  backdrop(ctx, time, 400, 40);
  heading(ctx, 'TRICK SHOTS', 400, 44, 34);
  text(ctx, `${totalStars(save)} of ${TRICKS.length * 3} stars`, 778, 44, 19, INK_DIM, 'right');
  text(ctx, `${tricksCleared(save)} of ${TRICKS.length} cleared`, 22, 44, 19, INK_DIM, 'left');
  TRICKS.forEach((trick, i) => {
    const b = byId(buttons, `trick${i}`);
    const locked = Boolean(b.disabled);
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : focus === b.id ? '#6e2a18' : '#3d1f12', focus === b.id ? INK : '#c98a35', 12);
    if (focus === b.id) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.globalAlpha = locked ? 0.3 : 1;
    diagram(ctx, b.x + b.w / 2, b.y + 44, trick.pins);
    if (trick.posts) {
      ctx.fillStyle = '#ff8a3d';
      for (let k = 0; k < trick.posts.length; k++) ctx.fillRect(b.x + b.w - 22 - k * 12, b.y + 62, 8, 18);
    }
    ctx.globalAlpha = 1;
    text(ctx, locked ? `${i + 1}. Locked` : `${i + 1}. ${trick.name}`, b.x + b.w / 2, b.y + 92, 17, locked ? '#a5907c' : INK, 'center', b.w - 12);
    for (let s = 0; s < 3; s++) star(ctx, b.x + b.w / 2 - 26 + s * 26, b.y + 114, 10, s < save.trickStars[i] ? '#fff0b3' : 'rgba(255,240,215,0.18)');
  });
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back');
  const finish = buttons.find(b => b.id === 'finish');
  if (finish) button(ctx, finish, 'CASH OUT', focus === 'finish', 20);
  if (finish) text(ctx, `${runStars} new star${runStars === 1 ? '' : 's'} this visit`, 400, 552, 20, INK);
}

export function drawRack(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave): void {
  backdrop(ctx, time, 400, 40);
  heading(ctx, 'BALL RACK', 400, 44, 34);
  BALL_ORDER.forEach(id => {
    const b = byId(buttons, id);
    const spec = BALLS[id];
    const locked = Boolean(b.disabled);
    const chosen = save.ball === id;
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : chosen ? '#6e2a18' : '#3d1f12', chosen ? '#fff0b3' : '#c98a35', 14);
    if (focus === id) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    const cx = b.x + b.w / 2;
    ctx.globalAlpha = locked ? 0.35 : 1;
    paintBall(ctx, id, cx, b.y + 52, 40, focus === id ? time * 2.4 : 0.6, [0.8, 0.5, 0.33]);
    ctx.globalAlpha = 1;
    text(ctx, spec.name, cx, b.y + 108, 19, INK, 'center', b.w - 12);
    if (locked) {
      const need = ballNeeds(id);
      text(ctx, need >= RIVALS.length ? 'Win the league' : `Beat ${RIVALS[need - 1].nickname}`, cx, b.y + 148, 17, '#ffb45e', 'center', b.w - 14);
      return;
    }
    const bars = [['Power', spec.bars.power], ['Hook', spec.bars.hook], ['Control', spec.bars.control]] as const;
    bars.forEach(([label, value], k) => {
      const y = b.y + 134 + k * 22;
      text(ctx, label, b.x + 14, y, 15, INK_DIM, 'left');
      for (let n = 0; n < 5; n++) {
        ctx.fillStyle = n < value ? '#ffb45e' : 'rgba(255,240,215,0.16)';
        ctx.fillRect(b.x + 80 + n * 18, y - 7, 14, 13);
      }
    });
    if (chosen) star(ctx, b.x + 18, b.y + 18, 11, '#fff0b3');
  });
  const spec = BALLS[focus as keyof typeof BALLS];
  if (spec) text(ctx, spec.blurb, 400, 502, 19, INK, 'center', 760);
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back');
}

export interface ResultView {
  time: number;
  focus: string;
  buttons: Button[];
  score: number;
  rival: Rival | null;
  rivalScore: number;
  stats: Array<[string, number]>;
  /** New unlocks and records, newest first. */
  news: string[];
  coins: number;
}

export function drawResult(ctx: Ctx, view: ResultView): void {
  const { rival, score, rivalScore, time } = view;
  const won = !rival || score > rivalScore;
  ctx.fillStyle = 'rgba(18,8,4,0.76)';
  ctx.fillRect(0, 108, 800, 492);
  plate(ctx, 110, 122, 580, 374, '#34180d', '#e8a93c', 24);
  stripes(ctx, 130, 136, 540, BURST, 4);
  const title = !rival ? (score === 300 ? 'PERFECT GAME' : score >= 200 ? 'ON FIRE' : 'GAME OVER') : score === rivalScore ? 'DEAD HEAT' : won ? 'YOU WIN' : 'BEATEN';
  heading(ctx, title, 400, 184, 44, won ? '#fff0b3' : INK, 'center', 540);
  if (rival) {
    // Left of centre, so the longest nickname clears the portrait.
    heading(ctx, String(score), 270, 252, 62);
    heading(ctx, String(rivalScore), 460, 252, 62, INK_DIM);
    text(ctx, 'You', 270, 298, 19, INK_DIM);
    text(ctx, rival.nickname, 460, 298, 19, INK_DIM, 'center', 200);
    drawPortrait(ctx, rival.portrait, 620, 320, 120, won ? 'sad' : 'happy');
    text(ctx, `"${won ? rival.lose : rival.win}"`, 400, 328, 19, INK, 'center', 420);
  } else {
    heading(ctx, String(score), 400, 260, 76);
  }
  view.stats.forEach(([label, value], i) => {
    const x = 190 + i * 140;
    heading(ctx, String(value), x, 372, 30);
    text(ctx, label, x, 402, 17, INK_DIM, 'center', 134);
  });
  view.news.slice(0, 2).forEach((line, i) => text(ctx, line, 400, 434 + i * 24, 19, '#ffd27a', 'center', 540));
  if (view.coins) text(ctx, `+${view.coins} coins`, 400, 481, 19, '#f0b429');
  if (won && view.news.length && !getPlayerSettings().reducedMotion) {
    // Down both sides of the panel, clear of the figures.
    for (let i = 0; i < 26; i++) {
      const x = (i % 2 ? 704 : 12) + ((i * 37) % 80);
      const y = 120 + ((time * (40 + (i % 5) * 9) + i * 61) % 370);
      ctx.fillStyle = BURST[i % 3];
      ctx.fillRect(x, y, 5, 9);
    }
  }
  // Gone once the run has ended: it no longer works.
  const next = view.buttons.find(b => b.id === 'continue');
  if (next) button(ctx, next, 'CONTINUE', view.focus === 'continue', 26);
}

export function drawTrickResult(ctx: Ctx, focus: string, buttons: Button[], name: string, stars: number, time: number): void {
  ctx.fillStyle = 'rgba(18,8,4,0.72)';
  ctx.fillRect(0, 108, 800, 492);
  plate(ctx, 100, 160, 600, 350, '#34180d', '#e8a93c', 24);
  heading(ctx, stars ? 'CLEARED' : 'NOT THIS TIME', 400, 214, 42, stars ? '#fff0b3' : INK, 'center', 560);
  text(ctx, name, 400, 258, 22, INK_DIM);
  for (let s = 0; s < 3; s++) {
    const pop = s < stars ? 1 + Math.sin(time * 3 + s) * 0.06 : 1;
    star(ctx, 300 + s * 100, 334, 42 * pop, s < stars ? '#fff0b3' : 'rgba(255,240,215,0.16)');
  }
  text(ctx, stars ? (stars === 3 ? 'First ball. Beautiful.' : 'Fewer balls earns more stars') : 'Try a different line or ball', 400, 396, 19, INK);
  button(ctx, byId(buttons, 'retry'), 'RETRY', focus === 'retry');
  button(ctx, byId(buttons, 'list'), 'ALL SHOTS', focus === 'list', 18);
  button(ctx, byId(buttons, 'next'), 'NEXT', focus === 'next');
}

// The front of house on an upright phone: the same screens with the same
// buttons, stacked for a narrow picture and lettered at 28 units or more (11 CSS
// px at 320 px wide). The run's last picture is shrunk further by the shell, so
// the result cards are lettered at 42.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BALLS, BALL_ORDER } from '../content/balls';
import { RIVALS, type Rival } from '../content/rivals';
import { TRICKS } from '../content/tricks';
import { VENUES } from '../content/venues';
import { PATTERNS } from '../logic/oil';
import { ballNeeds, totalStars, tricksCleared, type BowlSave } from '../logic/save';
import { paintBall } from '../render/ball';
import type { Ctx } from '../render/camera';
import { drawPortrait } from '../render/portrait';
import type { Button } from './buttons';
import { rungHeight, titleTop, trickHeight, rackHeight } from './layout';
import { backdrop, bigPin, diagram, type ResultView, type TitleView } from './menus';
import { arrow, button, heading, INK, INK_DIM, plate, star, stripes, text, wrap } from './paint';

const BURST = ['#f4b63b', '#ee7b25', '#d2442c', '#8a2f22'];
const byId = (buttons: readonly Button[], id: string): Button => buttons.find(b => b.id === id)!;
const ring = (ctx: Ctx, focused: boolean): void => {
  if (!focused) return;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
};

export function drawTallTitle(ctx: Ctx, view: TitleView, h: number): void {
  const { time, focus, buttons, save } = view;
  const crest = 180;
  backdrop(ctx, time, 400, crest, BURST, h);
  for (let i = 0; i < 18; i++) {
    const a = Math.PI + (i / 17) * Math.PI;
    ctx.strokeStyle = BURST[i % 3];
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(400 + Math.cos(a) * 170, crest + 20 + Math.sin(a) * 120);
    ctx.lineTo(400 + Math.cos(a) * 330, crest + 20 + Math.sin(a) * 166);
    ctx.stroke();
  }
  plate(ctx, 24, 110, 752, 184, '#7a2416', INK, 56);
  heading(ctx, 'RETRO STRIKE', 400, 188, 88, INK, 'center', 716);
  stripes(ctx, 110, 246, 580, BURST.slice(0, 3), 9);
  text(ctx, save.bestGame ? `Best game ${save.bestGame}` : 'Ten frames. Six rivals. One crown.', 400, 332, 32, INK_DIM);

  // The ball and a few pins fill whatever is left above the buttons.
  const top = titleTop(h);
  const room = top - 370;
  if (room > 100) {
    const scale = Math.min(1.9, room / 190);
    const floor = 370 + room / 2 + 62 * scale;
    paintBall(ctx, save.ball, 236, floor - 68 * scale + Math.sin(time * 1.6) * 5, 66 * scale, time * 1.1, [0.9, 0.3, 0.3]);
    for (const [dx, dy, lean] of [[0, -8, -0.05], [54, 6, 0.07], [-52, 8, -0.09]] as const) {
      bigPin(ctx, 560 + dx * scale, floor + dy * scale, scale, lean + Math.sin(time * 1.3 + dx) * 0.012);
    }
  }

  button(ctx, byId(buttons, 'quick'), 'QUICK GAME', focus === 'quick', 46);
  button(ctx, byId(buttons, 'league'), 'LEAGUE', focus === 'league', 46);
  button(ctx, byId(buttons, 'tricks'), 'TRICK SHOTS', focus === 'tricks', 46);
  button(ctx, byId(buttons, 'rack'), 'BALL RACK', focus === 'rack', 46);
  for (const [id, dir] of [['lane-', -1], ['lane+', 1]] as const) {
    const b = buttons.find(x => x.id === id);
    if (!b) continue;
    plate(ctx, b.x, b.y, b.w, b.h, '#7a2a17');
    arrow(ctx, b.x + b.w / 2, b.y + b.h / 2, dir, 26);
  }
  const note: Record<string, string> = {
    quick: `Lane: ${view.lane}`,
    league: save.beaten >= RIVALS.length ? 'Champion' : `Rung ${save.beaten + 1} of ${RIVALS.length}`,
    tricks: `${totalStars(save)} of ${TRICKS.length * 3} stars`,
    rack: `Rolling the ${BALLS[save.ball].name}`,
  };
  text(ctx, note[focus.startsWith('lane') ? 'quick' : focus] ?? '', 400, top + 590, 34, INK, 'center', 760);
}

export function drawTallLadder(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave, h: number): void {
  backdrop(ctx, time, 400, 40, BURST, h);
  heading(ctx, 'THE LEAGUE', 400, 56, 52);
  const tall = rungHeight(h);
  RIVALS.forEach((rival, i) => {
    const b = byId(buttons, `rival${i}`);
    const venue = VENUES[rival.venue];
    const locked = Boolean(b.disabled);
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : focus === b.id ? '#6e2a18' : '#3d1f12', focus === b.id ? INK : venue.trim, 18);
    ring(ctx, focus === b.id);
    const face = tall - 20;
    ctx.fillStyle = locked ? '#1b100c' : venue.wall;
    ctx.beginPath();
    ctx.roundRect(b.x + 10, b.y + 10, face, face, 14);
    ctx.fill();
    if (locked) {
      heading(ctx, '?', b.x + 10 + face / 2, b.y + tall / 2, 60, '#8d7a68');
    } else {
      drawPortrait(ctx, rival.portrait, b.x + 10 + face / 2, b.y + 10 + face, face * 0.98, i < save.beaten ? 'sad' : 'calm');
    }
    const x = b.x + face + 28;
    const wide = b.w - face - 40;
    const line = tall / 3.2;
    const y = b.y + tall / 2;
    heading(ctx, locked ? `RUNG ${i + 1}` : rival.nickname.toUpperCase(), x, y - line, 36, locked ? '#a5907c' : INK, 'left', wide);
    text(ctx, locked ? `Beat ${RIVALS[i - 1].nickname} first` : `${rival.name}, ${PATTERNS[rival.pattern].name} oil`, x, y + 2, 28, INK_DIM, 'left', wide);
    if (locked) return;
    if (i < save.beaten) {
      star(ctx, x + 14, y + line, 16, '#f4e3b0');
      text(ctx, `Beaten, best ${save.bestByRival[i]}`, x + 40, y + line, 30, INK, 'left', wide - 40);
    } else {
      text(ctx, 'Waiting for you', x, y + line, 30, '#ffb45e', 'left', wide);
    }
  });
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back', 42);
}

export function drawTallIntro(ctx: Ctx, time: number, focus: string, buttons: Button[], rival: Rival, save: BowlSave, rung: number, h: number): void {
  const venue = VENUES[rival.venue];
  backdrop(ctx, time, 400, h * 0.3, venue.stripes, h);
  heading(ctx, rival.nickname.toUpperCase(), 400, 74, 68, INK, 'center', 770);
  text(ctx, `${rival.name}. ${rival.style}.`, 400, 136, 30, INK_DIM, 'center', 776);
  // The face takes what the words and buttons leave.
  const face = Math.max(260, Math.min(520, h - 900));
  plate(ctx, 400 - face / 2, 170, face, face, venue.wall, venue.trim, 24);
  drawPortrait(ctx, rival.portrait, 400, 170 + face - 6 + Math.sin(time * 1.8) * 2, face * 0.94, 'calm');
  let y = 170 + face + 24;
  plate(ctx, 24, y, 752, 190, '#f6e6c4', '#7a2416', 30);
  wrap(ctx, `"${rival.intro}"`, 400, y + 52, 712, 34, '#3a170c', 44);
  y += 208;
  const pattern = PATTERNS[rival.pattern];
  plate(ctx, 24, y, 752, 226);
  heading(ctx, venue.name, 400, y + 38, 36, INK, 'center', 720);
  text(ctx, `${pattern.name} oil, ${pattern.feet} feet`, 400, y + 84, 30, INK_DIM, 'center', 720);
  text(ctx, pattern.tip, 400, y + 122, 28, INK, 'center', 724);
  text(ctx, rung < save.beaten ? `Your best here: ${save.bestByRival[rung]}` : 'Win by one pin to move up', 400, y + 162, 30, '#ffb45e', 'center', 720);
  if (rival.reward && rung >= save.beaten) text(ctx, `Prize: their ${BALLS[rival.reward].name} ball`, 400, y + 200, 28, INK, 'center', 720);
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back', 46);
  button(ctx, byId(buttons, 'play'), 'BOWL', focus === 'play', 54);
}

export function drawTallTricks(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave, runStars: number, h: number): void {
  backdrop(ctx, time, 400, 40, BURST, h);
  heading(ctx, 'TRICK SHOTS', 400, 44, 48);
  text(ctx, `${tricksCleared(save)} of ${TRICKS.length} cleared`, 14, 92, 30, INK_DIM, 'left');
  text(ctx, `${totalStars(save)} of ${TRICKS.length * 3} stars`, 786, 92, 30, INK_DIM, 'right');
  const tall = trickHeight(h);
  TRICKS.forEach((trick, i) => {
    const b = byId(buttons, `trick${i}`);
    const locked = Boolean(b.disabled);
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : focus === b.id ? '#6e2a18' : '#3d1f12', focus === b.id ? INK : '#c98a35', 16);
    ring(ctx, focus === b.id);
    const cx = b.x + b.w / 2;
    const art = Math.max(0.9, Math.min(1.35, (tall - 92) / 78));
    ctx.save();
    ctx.globalAlpha = locked ? 0.3 : 1;
    ctx.translate(cx, b.y + 16 + 36 * art);
    ctx.scale(art, art);
    diagram(ctx, 0, 14, trick.pins);
    if (trick.posts) {
      ctx.fillStyle = '#ff8a3d';
      for (let k = 0; k < trick.posts.length; k++) ctx.fillRect(b.w / 2 / art - 20 - k * 14, 8, 10, 22);
    }
    ctx.restore();
    text(ctx, locked ? `${i + 1}. Locked` : `${i + 1}. ${trick.name}`, cx, b.y + tall - 62, 28, locked ? '#a5907c' : INK, 'center', b.w - 12);
    for (let s = 0; s < 3; s++) star(ctx, cx - 42 + s * 42, b.y + tall - 24, 17, s < save.trickStars[i] ? '#fff0b3' : 'rgba(255,240,215,0.18)');
  });
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back', 42);
  const finish = buttons.find(b => b.id === 'finish');
  if (finish) {
    button(ctx, finish, 'CASH OUT', focus === 'finish', 42);
    text(ctx, `${runStars} new star${runStars === 1 ? '' : 's'} this visit`, 400, h - 168, 30, INK);
  }
}

export function drawTallRack(ctx: Ctx, time: number, focus: string, buttons: Button[], save: BowlSave, h: number): void {
  backdrop(ctx, time, 400, 40, BURST, h);
  heading(ctx, 'BALL RACK', 400, 52, 52);
  const tall = rackHeight(h);
  BALL_ORDER.forEach(id => {
    const b = byId(buttons, id);
    const spec = BALLS[id];
    const locked = Boolean(b.disabled);
    const chosen = save.ball === id;
    plate(ctx, b.x, b.y, b.w, b.h, locked ? '#2b1c16' : chosen ? '#6e2a18' : '#3d1f12', chosen ? '#fff0b3' : '#c98a35', 18);
    ring(ctx, focus === id);
    ctx.globalAlpha = locked ? 0.35 : 1;
    paintBall(ctx, id, b.x + 72, b.y + tall / 2, Math.min(58, tall / 2 - 40), focus === id ? time * 2.4 : 0.6, [0.8, 0.5, 0.33]);
    ctx.globalAlpha = 1;
    const x = b.x + 140;
    const wide = b.w - 148;
    text(ctx, spec.name, x, b.y + 34, 30, INK, 'left', wide);
    if (chosen) star(ctx, b.x + 26, b.y + 28, 16, '#fff0b3');
    if (locked) {
      const need = ballNeeds(id);
      wrap(ctx, need >= RIVALS.length ? 'Win the league' : `Beat ${RIVALS[need - 1].nickname}`, x + wide / 2, b.y + tall / 2 + 8, wide, 28, '#ffb45e', 34);
      return;
    }
    const step = Math.min(44, (tall - 66) / 3);
    const bars = [['Power', spec.bars.power], ['Hook', spec.bars.hook], ['Aim', spec.bars.control]] as const;
    bars.forEach(([label, value], k) => {
      const y = b.y + 72 + k * step;
      text(ctx, label, x, y + 2, 28, INK_DIM, 'left', 88);
      for (let n = 0; n < 5; n++) {
        ctx.fillStyle = n < value ? '#ffb45e' : 'rgba(255,240,215,0.16)';
        ctx.fillRect(x + 96 + n * 27, y - 11, 22, 22);
      }
    });
  });
  const spec = BALLS[focus as keyof typeof BALLS];
  if (spec) wrap(ctx, spec.blurb, 400, h - 200, 760, 30, INK, 38);
  button(ctx, byId(buttons, 'back'), 'BACK', focus === 'back', 42);
}

/** Lettered at 42 or more: this is also the picture left when the run ends. */
export function drawTallResult(ctx: Ctx, view: ResultView, h: number): void {
  const { rival, score, rivalScore, time } = view;
  const won = !rival || score > rivalScore;
  ctx.fillStyle = 'rgba(18,8,4,0.86)';
  ctx.fillRect(0, 0, 800, h);
  const news = Math.min(2, view.news.length);
  const tall = (rival ? 900 : 660) + news * 54;
  const top = Math.max(12, (h - 190 - tall) / 2);
  plate(ctx, 14, top, 772, tall, '#34180d', '#e8a93c', 34);
  stripes(ctx, 44, top + 20, 712, BURST, 6);
  const title = !rival ? (score === 300 ? 'PERFECT GAME' : score >= 200 ? 'ON FIRE' : 'GAME OVER') : score === rivalScore ? 'DEAD HEAT' : won ? 'YOU WIN' : 'BEATEN';
  heading(ctx, title, 400, top + 108, 82, won ? '#fff0b3' : INK, 'center', 720);
  let y = top + 180;
  if (rival) {
    heading(ctx, String(score), 210, y + 60, 130, INK, 'center', 330);
    heading(ctx, String(rivalScore), 590, y + 60, 130, INK_DIM, 'center', 330);
    text(ctx, 'You', 210, y + 152, 44, INK_DIM);
    text(ctx, rival.nickname, 590, y + 152, 42, INK_DIM, 'center', 360);
    y += 190;
    drawPortrait(ctx, rival.portrait, 400, y + 170, 180, won ? 'sad' : 'happy');
    y = wrap(ctx, `"${won ? rival.lose : rival.win}"`, 400, y + 212, 712, 42, INK, 52);
    y += 4;
  } else {
    heading(ctx, String(score), 400, y + 90, 180);
    y += 220;
  }
  view.stats.forEach(([label, value], i) => {
    const x = i % 2 ? 590 : 210;
    const row = y + Math.floor(i / 2) * 92;
    text(ctx, label, x - 12, row + 20, 42, INK_DIM, 'right', 240);
    heading(ctx, String(value), x + 12, row + 20, 58, INK, 'left', 130);
  });
  y += 196;
  view.news.slice(0, 2).forEach((line, i) => text(ctx, line, 400, y + i * 54, 42, '#ffd27a', 'center', 736));
  if (view.coins) text(ctx, `+${view.coins} coins`, 400, top + tall - 42, 46, '#f0b429');
  if (won && view.news.length && !getPlayerSettings().reducedMotion) {
    for (let i = 0; i < 30; i++) {
      const x = (i % 2 ? 750 : 6) + ((i * 17) % 40);
      const fall = top + ((time * (60 + (i % 5) * 14) + i * 83) % tall);
      ctx.fillStyle = BURST[i % 3];
      ctx.fillRect(x, fall, 7, 13);
    }
  }
  const next = view.buttons.find(b => b.id === 'continue');
  if (next) button(ctx, next, 'CONTINUE', view.focus === 'continue', 54);
}

export function drawTallTrickResult(ctx: Ctx, focus: string, buttons: Button[], name: string, stars: number, time: number, h: number): void {
  ctx.fillStyle = 'rgba(18,8,4,0.86)';
  ctx.fillRect(0, 0, 800, h);
  const top = Math.max(16, (h - 466 - 520) / 2);
  plate(ctx, 20, top, 760, 500, '#34180d', '#e8a93c', 34);
  heading(ctx, stars ? 'CLEARED' : 'NOT THIS TIME', 400, top + 84, 72, stars ? '#fff0b3' : INK, 'center', 720);
  text(ctx, name, 400, top + 160, 44, INK_DIM, 'center', 720);
  for (let s = 0; s < 3; s++) {
    const pop = s < stars ? 1 + Math.sin(time * 3 + s) * 0.06 : 1;
    star(ctx, 190 + s * 210, top + 300, 86 * pop, s < stars ? '#fff0b3' : 'rgba(255,240,215,0.16)');
  }
  text(ctx, stars ? (stars === 3 ? 'First ball. Beautiful.' : 'Fewer balls, more stars') : 'Try another line or ball', 400, top + 436, 42, INK, 'center', 720);
  button(ctx, byId(buttons, 'retry'), 'RETRY', focus === 'retry', 48);
  button(ctx, byId(buttons, 'next'), 'NEXT', focus === 'next', 48);
  button(ctx, byId(buttons, 'list'), 'ALL SHOTS', focus === 'list', 48);
}

/** The picture left behind when a run is ended part way through. */
export function drawTallSummary(ctx: Ctx, title: string, big: string, lines: string[], h: number): void {
  backdrop(ctx, 0, 400, h * 0.3, BURST, h);
  const tall = 380 + lines.length * 76;
  const top = (h - tall) / 2;
  plate(ctx, 24, top, 752, tall, '#34180d', '#e8a93c', 34);
  heading(ctx, title, 400, top + 90, 76, INK, 'center', 712);
  heading(ctx, big, 400, top + 240, 170, '#fff0b3', 'center', 712);
  lines.forEach((line, i) => text(ctx, line, 400, top + 370 + i * 76, 52, INK_DIM, 'center', 712));
}

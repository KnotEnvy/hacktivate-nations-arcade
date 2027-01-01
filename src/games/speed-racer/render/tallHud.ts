// The dashboard of an upright phone: score and road in the sky, the car's state
// along the foot, and nothing under 28 units (11 css px on a 320px phone).

import { blink } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGES, type RivalId } from '../content/stages';
import type { Race } from '../sim/race';
import { CIVILIAN_LIMIT, MAX_HP, RIVALS, WEAPON_NAMES } from '../sim/tuning';
import { box, label, poly, stroke, WIDTH, type Ctx } from './canvas';
import { bar, carIcon, DRIFT_COLOURS, driftTierOf, EDGE, ENDINGS, PANEL, panel, personIcon, portrait, weaponIcon } from './hud';

/** The lowest line the dashboard takes at the top. */
export const dashTop = (race: Race): number => (race.rival || race.chopper ? 240 : 158);

const scaled = (g: Ctx, x: number, y: number, k: number, draw: () => void) => {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  draw();
  g.restore();
};

export function drawTallHud(g: Ctx, race: Race, time: number, h: number, brokenFor: number): void {
  const p = race.player;

  panel(g, 10, 10, 350, race.combo > 1 ? 148 : 108);
  label(g, 'SCORE', 24, 34, 28, '#9df3ff');
  label(g, race.score.toLocaleString('en-US'), 24, 82, 54, '#fff6dc');
  if (race.combo > 1) {
    label(g, `x${race.combo}`, 24, 130, 40, '#ffd35c');
    bar(g, 100, 125, 244, 12, race.comboLeft / 4, '#ffd35c');
  }

  panel(g, 372, 10, 418, 138);
  label(g, `${race.stageIndex + 1}/${STAGES.length}  ${race.stage.name}`, 772, 40, 30, '#fff6dc', 'right');
  bar(g, 390, 66, 382, 12, race.progress, '#ff6fa8');
  const at = 390 + 382 * race.progress;
  poly(g, [at - 8, 55, at + 8, 55, at, 66], '#fff6dc');
  label(g, `${(race.stats.distance / 1000).toFixed(2)} km`, 772, 116, 34, '#9df3ff', 'right');
  if (race.lap > 1) label(g, `LAP ${race.lap}`, 390, 116, 30, '#ffd35c');

  const rival = race.rival;
  if (rival) {
    const info = RIVALS[rival.rival!];
    panel(g, 150, 166, 500, 74, info.colour);
    portrait(g, rival.rival!, 190, 203, 30);
    label(g, info.name, 234, 189, 30, info.colour);
    bar(g, 234, 212, 398, 14, rival.hp / rival.maxHp, '#ff5a6e');
  } else if (race.chopper) {
    panel(g, 190, 166, 420, 74, '#ff8a9a');
    label(g, 'BOMB CHOPPER', 400, 188, 30, '#ffd8de', 'center');
    bar(g, 214, 212, 372, 14, race.chopper.hp / 9, '#ff5a6e');
  }

  const y0 = h - 148;
  const low = p.hp <= 1;
  panel(g, 10, y0, 244, 138, low && blink(Math.sin(time * 9) > 0 ? 1 : 0) ? '#ff5a6e' : EDGE);
  label(g, 'CAR', 22, y0 + 28, 28, '#9df3ff');
  for (let i = 0; i < MAX_HP; i++) {
    const x = 120 + i * 44;
    const pip = (y: number) => [x, y, x + 36, y, x + 29, y + 22, x - 7, y + 22];
    poly(g, pip(y0 + 17), i < p.hp ? (low ? '#ff5a6e' : '#5ff0c0') : 'rgba(255,255,255,0.14)');
    // The plate just lost drops away.
    if (i === p.hp && brokenFor < 0.6 && !getPlayerSettings().reducedMotion) {
      g.globalAlpha = 1 - brokenFor / 0.6;
      poly(g, pip(y0 + 17 + brokenFor * brokenFor * 150), '#ff5a6e');
      g.globalAlpha = 1;
    }
  }
  label(g, 'LIVES', 22, y0 + 69, 28, '#9df3ff');
  for (let i = 0; i < race.lives; i++) scaled(g, 128 + i * 27, y0 + 68, 1.35, () => carIcon(g, 0, 0, '#fff6dc'));
  label(g, 'CIVIL', 22, y0 + 110, 28, '#9df3ff');
  for (let i = 0; i < CIVILIAN_LIMIT; i++) {
    scaled(g, 130 + i * 42, y0 + 111, 1.5, () => personIcon(g, 0, 0, i < race.civiliansThisLife));
  }

  panel(g, 546, y0, 244, 138);
  label(g, String(Math.round(p.speed)), 690, y0 + 40, 60, p.boosting ? '#ffd35c' : '#fff6dc', 'right');
  label(g, 'km/h', 700, y0 + 48, 28, '#9df3ff');
  if (race.weapon) {
    weaponIcon(g, race.weapon, 574, y0 + 104, 20);
    label(g, WEAPON_NAMES[race.weapon], 602, y0 + 92, 28, '#fff6dc');
    for (let i = 0; i < race.ammo; i++) box(g, 602 + i * 26, y0 + 112, 18, 14, 3, '#ffd35c');
  } else {
    label(g, 'GUNS ONLY', 560, y0 + 91, 28, '#fff6dc');
    label(g, 'find the truck', 560, y0 + 120, 28, '#b9b0e0');
  }

  const ready = p.nitro >= 0.3 || p.boosting;
  panel(g, 262, h - 58, 276, 48, ready ? '#ffd35c' : EDGE);
  label(g, 'NITRO', 274, h - 33, 28, ready ? '#ffd35c' : '#9df3ff');
  bar(g, 370, h - 43, 154, 18, p.nitro, p.boosting ? '#ffffff' : ready ? '#ffb13c' : '#8d86c8');
  stroke(g, [370 + 154 * 0.3, h - 46, 370 + 154 * 0.3, h - 22], '#fff6dc', 3);

  if (p.drifting) {
    const tier = driftTierOf(p.charge);
    label(g, tier ? `DRIFT ${'I'.repeat(tier)}` : 'DRIFT', 400, h - 90, 38, DRIFT_COLOURS[tier], 'center');
  }
}

/** Splits a sentence into lines of about `most` letters, never inside a word. */
export function wrap(text: string, most: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + word.length + 1 <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Under the top panels and above where the road starts, even on the shortest phone. */
export function tallBanner(g: Ctx, title: string, line: string, colour: string, t: number, life: number, top: number, face?: RivalId): void {
  const appear = Math.min(1, t * 5, (life - t) * 3);
  if (appear <= 0) return;
  g.save();
  g.globalAlpha = appear;
  const y = top + 4 - (getPlayerSettings().reducedMotion ? 0 : (1 - appear) * 18);
  const wide = 700;
  const left = (WIDTH - wide) / 2;
  box(g, left, y, wide, 100, 18, PANEL);
  box(g, left, y, wide, 5, 2, colour);
  box(g, left, y + 95, wide, 5, 2, colour);
  if (face) portrait(g, face, left + 58, y + 50, 40);
  const x = face ? 450 : 400;
  label(g, title, x, y + 35, 44, colour, 'center');
  label(g, line, x, y + 74, 28, '#fff6dc', 'center');
  g.restore();
}

export function tallHint(g: Ctx, text: string, keys: string, alpha: number, top: number): void {
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  box(g, 80, top + 4, 640, 96, 18, PANEL);
  label(g, text, 400, top + 34, 34, '#fff6dc', 'center');
  label(g, keys, 400, top + 74, 30, '#ffd35c', 'center');
  g.restore();
}

/** A wrecked car, called out over the road while it comes to rest. */
export function wreckCall(g: Ctx, sinceCrash: number, livesLeft: number, y: number, tall: boolean): void {
  const calm = getPlayerSettings().reducedMotion;
  const grow = calm ? 1 : 1 + Math.max(0, 0.18 - sinceCrash) * 2.4;
  const k = (tall ? 1.4 : 1) * grow;
  g.save();
  g.globalAlpha = Math.min(1, sinceCrash * 8);
  label(g, 'WRECKED', 400, y, 72 * k, '#ff5a6e', 'center');
  const line = livesLeft <= 0 ? 'That was the last car' : livesLeft === 1 ? 'One car left' : `${livesLeft} cars left`;
  label(g, line, 400, y + 60 * (tall ? 1.4 : 1), tall ? 34 : 24, '#fff6dc', 'center');
  g.restore();
}

/** The end of a run, in lettering that survives being shrunk by the shell. */
export function tallRecap(g: Ctx, race: Race, h: number): void {
  const finished = race.phase === 'over';
  const [title, tip] = finished ? ENDINGS[race.wreckCause] : ['Run ended', 'The coast road will be waiting.'];
  g.fillStyle = 'rgba(14,6,34,0.7)';
  g.fillRect(0, 0, WIDTH, h);
  const s = race.stats;
  const cells: [string, string][] = [
    ['Distance', `${(s.distance / 1000).toFixed(2)} km`],
    ['Top speed', `${s.max_speed} km/h`],
    ['Takedowns', String(s.enemies_destroyed)],
    ['Best combo', `x${s.max_combo}`],
    ['Sections cleared', String(s.sections_cleared)],
    ['Rivals beaten', String(s.rivals_beaten)],
  ];
  const tips = wrap(tip, 30);
  const head = 120 + tips.length * 52;
  const tall = head + cells.length * 72 + 100;
  const top = Math.max(8, (h - tall) / 2);
  panel(g, 24, top, 752, tall, '#ff6fa8');
  label(g, title, 400, top + 66, title.length > 18 ? 56 : 68, '#ffd8de', 'center');
  tips.forEach((line, i) => label(g, line, 400, top + 140 + i * 52, 42, '#9df3ff', 'center'));
  cells.forEach(([name, value], i) => {
    const y = top + head + 24 + i * 72;
    box(g, 48, y - 32, 704, 64, 12, 'rgba(140,110,230,0.22)');
    label(g, name, 68, y, 42, '#c8c0f4');
    label(g, value, 732, y, 52, '#fff6dc', 'right');
  });
  label(g, `Reached ${race.stage.name}`, 400, top + tall - 48, 42, '#ffd35c', 'center');
}

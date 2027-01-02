// The dashboard lives in the four corners and along the bottom edge, so the road
// and whatever is coming down it stay clear.

import { blink } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGES, type RivalId } from '../content/stages';
import type { Race } from '../sim/race';
import { driftTier } from '../sim/player';
import { CIVILIAN_LIMIT, MAX_HP, RIVALS, WEAPON_NAMES } from '../sim/tuning';
import type { Cause, Weapon } from '../sim/types';
import { box, disc, label, poly, stroke, WIDTH, type Ctx } from './canvas';

export const PANEL = 'rgba(18,9,40,0.72)';
export const EDGE = 'rgba(122,240,255,0.55)';

/** The three turbo charges of a drift, by colour. */
export const DRIFT_COLOURS = ['#c9c2e0', '#5ff0ff', '#ffd35c', '#ff6fa8'];
export const driftTierOf = (charge: number): number => driftTier(charge);

export function panel(g: Ctx, x: number, y: number, w: number, h: number, edge = EDGE): void {
  box(g, x, y, w, h, 12, edge);
  box(g, x + 1.5, y + 1.5, w - 3, h - 3, 11, '#140a2c');
  box(g, x + 1.5, y + 1.5, w - 3, Math.min(28, (h - 3) * 0.42), 11, 'rgba(140,110,230,0.13)');
}

export function weaponIcon(g: Ctx, weapon: Weapon, x: number, y: number, s: number): void {
  if (weapon === 'missile') {
    poly(g, [x, y - s, x + s * 0.32, y - s * 0.45, x + s * 0.32, y + s * 0.5, x - s * 0.32, y + s * 0.5, x - s * 0.32, y - s * 0.45], '#eef0ff');
    for (const side of [-1, 1]) poly(g, [x + side * s * 0.3, y + s * 0.1, x + side * s * 0.75, y + s * 0.75, x + side * s * 0.3, y + s * 0.5], '#ff6a7a');
    poly(g, [x - s * 0.22, y + s * 0.55, x, y + s, x + s * 0.22, y + s * 0.55], '#ffd23f');
  } else if (weapon === 'oil') {
    g.fillStyle = '#b08cff';
    g.beginPath();
    g.moveTo(x, y - s);
    g.bezierCurveTo(x + s * 0.3, y - s * 0.4, x + s * 0.75, y, x + s * 0.7, y + s * 0.35);
    g.arc(x, y + s * 0.3, s * 0.7, 0, Math.PI);
    g.bezierCurveTo(x - s * 0.75, y, x - s * 0.3, y - s * 0.4, x, y - s);
    g.fill();
    disc(g, x - s * 0.25, y + s * 0.3, s * 0.16, '#ffffff');
  } else {
    disc(g, x - s * 0.45, y + s * 0.2, s * 0.5, '#d9d2f4');
    disc(g, x + s * 0.45, y + s * 0.2, s * 0.5, '#d9d2f4');
    disc(g, x, y - s * 0.2, s * 0.68, '#f2efff');
  }
}

export function carIcon(g: Ctx, x: number, y: number, fill: string): void {
  box(g, x - 9, y - 1, 18, 8, 3, fill);
  poly(g, [x - 6, y, x - 4, y - 7, x + 4, y - 7, x + 6, y], fill);
  box(g, x - 8, y + 5, 4, 4, 1, fill);
  box(g, x + 4, y + 5, 4, 4, 1, fill);
}

export function personIcon(g: Ctx, x: number, y: number, lost: boolean): void {
  const fill = lost ? '#ff5a6e' : '#d8f6ff';
  disc(g, x, y - 6, 4, fill);
  box(g, x - 5.5, y - 1, 11, 11, 4, fill);
  if (lost) {
    stroke(g, [x - 8, y - 10, x + 8, y + 10], '#140a2c', 5);
    stroke(g, [x - 8, y - 10, x + 8, y + 10], '#ffd8de', 2);
  }
}

/** A rival's helmet, the face they wear on the road. */
export function portrait(g: Ctx, id: RivalId, x: number, y: number, r: number): void {
  const colour = RIVALS[id].colour;
  disc(g, x, y, r, colour);
  disc(g, x, y, r * 0.86, '#1a0f36');
  g.save();
  g.translate(x, y);
  g.scale(r / 40, r / 40);
  disc(g, 0, 2, 25, colour, 27);
  if (id === 'vesper') {
    poly(g, [-25, -8, 0, -34, 6, -22, 30, -26, 20, -6], '#8dfff0');
    poly(g, [-21, -5, 21, -10, 19, 5, -19, 8], '#10202c');
    stroke(g, [-13, 2, -4, 0], '#ffffff', 3);
    stroke(g, [7, -2, 14, -4], '#ffffff', 3);
    stroke(g, [-8, 19, 0, 21, 11, 15], '#10202c', 3);
  } else if (id === 'brutus') {
    box(g, -28, -16, 56, 10, 4, '#3a2230');
    poly(g, [-20, -5, -3, 2, -3, 8, -19, 5], '#ffffff');
    poly(g, [20, -5, 3, 2, 3, 8, 19, 5], '#ffffff');
    disc(g, -8, 4, 2.5, '#1a0f36');
    disc(g, 8, 4, 2.5, '#1a0f36');
    box(g, -20, 14, 40, 16, 6, '#8a8298');
    for (const bx of [-12, -3, 6]) box(g, bx, 17, 6, 10, 2, '#3a2230');
  } else {
    for (const side of [-1, 1]) poly(g, [side * 14, -18, side * 34, -36, side * 26, -8], '#e2d2ff');
    poly(g, [-7, -22, 0, -38, 7, -22], '#e2d2ff');
    poly(g, [-23, -10, 0, 2, 23, -10, 18, 14, 0, 26, -18, 14], '#140a2c');
    poly(g, [-15, -1, -4, 4, -14, 7], '#f0e0ff');
    poly(g, [15, -1, 4, 4, 14, 7], '#f0e0ff');
  }
  g.restore();
}

export function bar(g: Ctx, x: number, y: number, w: number, h: number, value: number, fill: string): void {
  box(g, x, y, w, h, h / 2, 'rgba(255,255,255,0.16)');
  if (value > 0.01) box(g, x, y, Math.max(h, w * Math.min(1, value)), h, h / 2, fill);
}

export function drawHud(g: Ctx, race: Race, time: number, brokenFor = Infinity): void {
  const p = race.player;

  panel(g, 10, 10, 190, race.combo > 1 ? 92 : 62);
  label(g, 'SCORE', 22, 24, 13, '#9df3ff');
  label(g, race.score.toLocaleString('en-US'), 22, 49, 30, '#fff6dc');
  if (race.combo > 1) {
    label(g, `x${race.combo}`, 22, 81, 26, '#ffd35c');
    bar(g, 74, 78, 112, 7, race.comboLeft / 4, '#ffd35c');
  }

  panel(g, WIDTH - 236, 10, 226, 76);
  label(g, `${race.stageIndex + 1}/${STAGES.length}  ${race.stage.name}`, WIDTH - 22, 29, 18, '#fff6dc', 'right');
  bar(g, WIDTH - 222, 47, 200, 7, race.progress, '#ff6fa8');
  poly(g, [WIDTH - 222 + 200 * race.progress - 5, 40, WIDTH - 222 + 200 * race.progress + 5, 40, WIDTH - 222 + 200 * race.progress, 47], '#fff6dc');
  label(g, `${(race.stats.distance / 1000).toFixed(2)} km`, WIDTH - 22, 70, 17, '#9df3ff', 'right');
  if (race.lap > 1) label(g, `LAP ${race.lap}`, WIDTH - 222, 70, 17, '#ffd35c');

  const low = p.hp <= 1;
  panel(g, 10, 496, 176, 94, low && blink(Math.sin(time * 9) > 0 ? 1 : 0) ? '#ff5a6e' : EDGE);
  label(g, 'CAR', 22, 514, 13, '#9df3ff');
  for (let i = 0; i < MAX_HP; i++) {
    const x = 74 + i * 34;
    const full = i < p.hp;
    poly(g, [x, 507, x + 28, 507, x + 23, 521, x - 5, 521], full ? (low ? '#ff5a6e' : '#5ff0c0') : 'rgba(255,255,255,0.14)');
    // The plate just lost drops away.
    if (i === p.hp && brokenFor < 0.6 && !getPlayerSettings().reducedMotion) {
      const y = 507 + brokenFor * brokenFor * 110;
      g.globalAlpha = 1 - brokenFor / 0.6;
      poly(g, [x, y, x + 28, y, x + 23, y + 14, x - 5, y + 14], '#ff5a6e');
      g.globalAlpha = 1;
    }
  }
  label(g, 'LIVES', 22, 543, 13, '#9df3ff');
  for (let i = 0; i < race.lives; i++) carIcon(g, 84 + i * 22, 542, '#fff6dc');
  label(g, 'CIVIL', 22, 572, 13, '#9df3ff');
  for (let i = 0; i < CIVILIAN_LIMIT; i++) personIcon(g, 84 + i * 28, 572, i < race.civiliansThisLife);

  panel(g, WIDTH - 196, 496, 186, 94);
  label(g, String(Math.round(p.speed)), WIDTH - 70, 524, 40, p.boosting ? '#ffd35c' : '#fff6dc', 'right');
  label(g, 'km/h', WIDTH - 62, 530, 14, '#9df3ff');
  if (race.weapon) {
    weaponIcon(g, race.weapon, WIDTH - 172, 568, 13);
    label(g, WEAPON_NAMES[race.weapon], WIDTH - 152, 560, 15, '#fff6dc');
    for (let i = 0; i < race.ammo; i++) box(g, WIDTH - 152 + i * 15, 572, 10, 8, 2, '#ffd35c');
  } else {
    label(g, 'GUNS ONLY', WIDTH - 180, 560, 15, '#fff6dc');
    label(g, 'dock with the truck', WIDTH - 180, 577, 13, '#b9b0e0');
  }

  const ready = p.nitro >= 0.3 || p.boosting;
  panel(g, 282, 566, 236, 26, ready ? '#ffd35c' : EDGE);
  label(g, 'NITRO', 294, 579, 14, ready ? '#ffd35c' : '#9df3ff');
  bar(g, 352, 574, 154, 10, p.nitro, p.boosting ? '#ffffff' : ready ? '#ffb13c' : '#8d86c8');
  stroke(g, [352 + 154 * 0.3, 572, 352 + 154 * 0.3, 586], '#fff6dc', 2);

  if (p.drifting) {
    const tier = driftTierOf(p.charge);
    // Over the roof, clear of the sparks at the wheels.
    label(g, tier ? `DRIFT ${'I'.repeat(tier)}` : 'DRIFT', 400, 458, 22, DRIFT_COLOURS[tier], 'center');
  }

  const rival = race.rival;
  if (rival) {
    const info = RIVALS[rival.rival!];
    panel(g, 262, 10, 276, 58, info.colour);
    portrait(g, rival.rival!, 294, 39, 24);
    label(g, info.name, 328, 28, 20, info.colour);
    bar(g, 328, 45, 196, 11, rival.hp / rival.maxHp, '#ff5a6e');
  } else if (race.chopper) {
    panel(g, 290, 10, 220, 52, '#ff8a9a');
    label(g, 'BOMB CHOPPER', 400, 27, 18, '#ffd8de', 'center');
    bar(g, 306, 43, 188, 9, race.chopper.hp / 9, '#ff5a6e');
  }
}

/** A centred announcement under the top panels. `t` runs from 0 to `life`. */
export function banner(g: Ctx, title: string, line: string, colour: string, t: number, life: number, face?: RivalId): void {
  const appear = Math.min(1, t * 5, (life - t) * 3);
  if (appear <= 0) return;
  g.save();
  g.globalAlpha = appear;
  const y = getPlayerSettings().reducedMotion ? 130 : 130 - (1 - appear) * 18;
  const wide = 440;
  box(g, 400 - wide / 2, y - 36, wide, 78, 14, PANEL);
  box(g, 400 - wide / 2, y - 36, wide, 4, 2, colour);
  box(g, 400 - wide / 2, y + 38, wide, 4, 2, colour);
  const x = face ? 436 : 400;
  if (face) portrait(g, face, 224, y + 3, 32);
  label(g, title, x, y - 9, 32, colour, 'center');
  label(g, line, x, y + 22, 20, '#fff6dc', 'center');
  g.restore();
}

export function hint(g: Ctx, text: string, keys: string, alpha: number): void {
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  // High in the sky, clear of the road and whatever is coming down it.
  box(g, 212, 82, 376, 60, 14, PANEL);
  label(g, text, 400, 102, 22, '#fff6dc', 'center');
  label(g, keys, 400, 127, 18, '#ffd35c', 'center');
  g.restore();
}

export const ENDINGS: Record<Cause, [string, string]> = {
  ram: ['Rammed off the road', 'Shoot rammers early, or brake when they flash.'],
  bullet: ['Shot to pieces', 'Red fire flies straight. Change lane.'],
  bomb: ['Caught by a bomb', 'Leave the ring before it closes.'],
  barrier: ['Into the barrier', 'Brake or drift before a tight bend.'],
  mine: ['Struck a mine', 'Mines can be shot from a distance.'],
  civilians: ['Three civilians lost', 'Hold fire around plain cars.'],
};

/** Kept to the upper part of the screen: the run summary covers the rest. */
export function recap(g: Ctx, race: Race): void {
  const finished = race.phase === 'over';
  const [title, tip] = finished ? ENDINGS[race.wreckCause] : ['Run ended', 'The coast road will be waiting.'];
  g.fillStyle = 'rgba(14,6,34,0.55)';
  g.fillRect(0, 0, WIDTH, 600);
  panel(g, 110, 14, 580, 304, '#ff6fa8');
  label(g, title, 400, 46, 32, '#ffd8de', 'center');
  label(g, tip, 400, 78, 18, '#9df3ff', 'center');
  const s = race.stats;
  const cells: [string, string][] = [
    ['Distance', `${(s.distance / 1000).toFixed(2)} km`],
    ['Top speed', `${s.max_speed} km/h`],
    ['Takedowns', String(s.enemies_destroyed)],
    ['Best combo', `x${s.max_combo}`],
    ['Sections cleared', String(s.sections_cleared)],
    ['Rivals beaten', String(s.rivals_beaten)],
  ];
  cells.forEach(([name, value], i) => {
    const x = 136 + (i % 2) * 272;
    const y = 98 + Math.floor(i / 2) * 60;
    box(g, x, y, 256, 53, 10, 'rgba(140,110,230,0.22)');
    label(g, name, x + 14, y + 15, 14, '#c8c0f4');
    label(g, value, x + 242, y + 34, 26, '#fff6dc', 'right');
  });
  label(g, `Reached ${race.stage.name}`, 400, 296, 19, '#ffd35c', 'center');
}

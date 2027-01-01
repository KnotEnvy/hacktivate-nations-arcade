// Readouts in the monitor's own lettering, drawn sharp over the tube.
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW } from '../data/constants';
import { UPGRADES } from '../data/upgrades';
import { mixFor, threatFor, type Extra } from '../data/threat';
import { CYCLE, loopOf, waveDef } from '../data/waves';
import { WARN_AT } from '../sim/camper';
import { warpCooldown } from '../sim/ship';
import type { World } from '../sim/world';
import type { Beam, Point } from './beam';
import { ICONS } from './icons';
import { layoutFor, type Layout } from './layout';
import { INK } from './palette';
import { SHIP_LINES } from './scene';
import { textWidth } from './vectorFont';

const FIRST_ELITE_WAVE = CYCLE.length + 1;

/** One ship in the row of lives, filled so the row is never read as letters. */
function life(beam: Beam, x: number, y: number, size: number): void {
  const icon = SHIP_LINES.map(([px, py]): Point => [px * size, py * size]);
  beam.fill(icon, x, y, -Math.PI / 2, INK.ship, 0.75);
  beam.shape(icon, x, y, -Math.PI / 2, INK.ship, true, 1.2);
}

function lives(beam: Beam, count: number, x: number, y: number): void {
  const shown = Math.min(count, 5);
  for (let i = 0; i < shown; i++) life(beam, x + i * 22, y, 0.58);
  if (count > shown)
    beam.text(`+${count - shown}`, x + shown * 22, y, 16, INK.ship, 'left');
}

function gauge(
  beam: Beam,
  x: number,
  y: number,
  fill: number,
  color: string
): void {
  const points: Point[] = [
    [x, y],
    [x + 110, y],
    [x + 110, y + 10],
    [x, y + 10],
  ];
  beam.line(points, color, true, 1);
  for (let i = 0; i < Math.floor(fill * 12); i++) {
    beam.line(
      [
        [x + 6 + i * 9, y + 2],
        [x + 6 + i * 9, y + 8],
      ],
      color,
      false,
      2.4
    );
  }
}

const wide = layoutFor(VIEW.h);

/** The smallest letters an upright phone reads: 11 CSS px at 320 wide. */
export const TALL_TEXT = 28;

/** What the closing ring is asking for, or null. */
function order(w: World): string | null {
  // the closing ring says where; this says what to do about it
  const blink =
    !getPlayerSettings().flashes || Math.floor(w.waveClock * 4) % 2 === 0;
  if (w.jammed) return 'GUNS JAMMED';
  if (w.loitering >= WARN_AT && blink) {
    return w.spinning ? 'STOP SPINNING' : 'KEEP MOVING';
  }
  return null;
}

const powers = (w: World): Array<[string, number]> =>
  (
    [
      ['SHIELD', w.ship.shield],
      ['SPREAD', w.ship.spread],
      ['RAPID', w.ship.rapid],
    ] as Array<[string, number]>
  ).filter(([, left]) => left > 0);

/** The refits fitted so far, as their icons, centred on x. */
function refits(
  beam: Beam,
  w: World,
  x: number,
  y: number,
  scale: number,
  gap: number
): void {
  const fitted = UPGRADES.filter(u => w.upgrades[u.id] > 0);
  fitted.forEach((u, i) => {
    const at = x - ((fitted.length - 1) * gap) / 2 + i * gap;
    for (const run of ICONS[u.id]) {
      beam.shape(run, at, y, 0, INK.dim, false, 1, scale);
    }
  });
}

/** Upright: two rows over the field and two under it, in large letters. */
function drawTallHud(
  beam: Beam,
  w: World,
  layout: Layout,
  autoFire: boolean
): void {
  const p = w.ship;
  const { top, bottom, field } = layout;
  const first = top.y + (top.h - 96) / 2 + 22;
  const second = first + 52;

  beam.text(String(w.score), 16, first, 40, INK.text, 'left');
  beam.text(`SECTOR ${w.wave}`, layout.w - 16, first, 32, INK.text, 'right');

  const shown = Math.min(w.lives, 5);
  for (let i = 0; i < shown; i++) life(beam, 28 + i * 28, second, 0.74);
  let after = 28 + shown * 28;
  if (w.lives > shown) {
    const more = `+${w.lives - shown}`;
    beam.text(more, after, second, TALL_TEXT, INK.ship, 'left');
    after += textWidth(more, TALL_TEXT) + 12;
  }
  const title = waveDef(w.wave).title;
  beam.text(title, layout.w - 16, second, TALL_TEXT, INK.dim, 'right');

  if (w.combo > 1) {
    // between the ships and the sector's name, if it fits
    const chain = `CHAIN X${w.combo}`;
    const room = layout.w - 32 - textWidth(title, TALL_TEXT) - after;
    if (textWidth(chain, TALL_TEXT) <= room) {
      beam.text(chain, after + 8, second, TALL_TEXT, INK.power, 'left');
    } else {
      beam.text(`X${w.combo}`, after + 8, second, TALL_TEXT, INK.power, 'left');
    }
    beam.line(
      [
        [after + 8, second + 22],
        [after + 8 + 110 * Math.max(0, w.comboClock / 2), second + 22],
      ],
      INK.power,
      false,
      2.6
    );
  }

  const call = order(w);
  if (call) beam.text(call, layout.w / 2, field.y + 40, 34, INK.foe);

  // three timers may stack here, 30 apart, and must all stay on the canvas
  const row = bottom.y + Math.max(20, (bottom.h - 88) / 2 + 18);
  const ready = p.warpClock <= 0;
  const ink = ready ? INK.ship : INK.dim;
  beam.text(ready ? 'WARP READY' : 'WARP', 16, row, TALL_TEXT, ink, 'left');
  gauge(beam, 16, row + 30, 1 - p.warpClock / warpCooldown(w), ink);
  if (autoFire) {
    beam.text('AUTO-FIRE', 152, row + 36, TALL_TEXT, INK.dim, 'left');
  }
  powers(w).forEach(([name, left], i) => {
    const label = `${name} ${Math.ceil(left)}`;
    beam.text(label, layout.w - 16, row + i * 30, 26, INK.power, 'right');
  });
  // clear of the gauge's column and the timers'
  refits(beam, w, 480, row + 36, 0.42, 26);
}

/** 4:3: one row over the field, one under it, refits down the left margin. */
export function drawHud(
  beam: Beam,
  w: World,
  touch: boolean,
  autoFire = false,
  layout: Layout = wide
): void {
  if (layout.tall) return drawTallHud(beam, w, layout, autoFire);
  const p = w.ship;
  const { top, bottom, field } = layout;
  const up = top.y + top.h / 2;
  const down = bottom.y + bottom.h / 2;
  const size = touch ? 24 : 22;
  const score = String(w.score);

  beam.text(score, 16, up, size, INK.text, 'left');
  lives(beam, w.lives, 16 + textWidth(score, size) + 30, up);
  beam.text(`SECTOR ${w.wave}`, layout.w - 16, up, 18, INK.text, 'right');

  // the middle names the sector until there is a chain to count
  if (w.combo > 1) {
    const left = Math.max(0, w.comboClock / 2);
    beam.text(`CHAIN X${w.combo}`, 400, up - 3, 18, INK.power);
    beam.line(
      [
        [400 - 70 * left, up + 13],
        [400 + 70 * left, up + 13],
      ],
      INK.power,
      false,
      2
    );
  } else {
    beam.text(waveDef(w.wave).title, 400, up, 16, INK.dim);
  }

  const call = order(w);
  if (call) beam.text(call, 400, field.y + 28, 24, INK.foe);

  const ready = p.warpClock <= 0;
  const ink = ready ? INK.ship : INK.dim;
  beam.text(ready ? 'WARP READY' : 'WARP', 16, down, 16, ink, 'left');
  gauge(beam, 182, down - 5, 1 - p.warpClock / warpCooldown(w), ink);
  if (autoFire) beam.text('AUTO-FIRE', 306, down, 14, INK.dim, 'left');

  // power timers run in from the right, named and counting
  let right = layout.w - 16;
  for (const [name, left] of powers(w)) {
    const label = `${name} ${Math.ceil(left)}`;
    beam.text(label, right, down, 15, INK.power, 'right');
    right -= textWidth(label, 15) + 12;
  }

  UPGRADES.filter(u => w.upgrades[u.id] > 0).forEach((u, i) => {
    for (const run of ICONS[u.id]) {
      beam.shape(
        run,
        field.x / 2,
        field.y + 24 + i * 34,
        0,
        INK.dim,
        false,
        1,
        0.46
      );
    }
  });
}

const MIXED: Record<Extra, string> = {
  mines: 'MINES',
  saucers: 'SAUCERS',
  meteors: 'METEORS',
  well: 'A WELL',
};

/**
 * The sector's name while the field is still empty, and the verdict as it
 * closes. Nothing that can hurt is ever on screen behind the announcement.
 */
export function drawBanner(beam: Beam, w: World, layout: Layout = wide): void {
  const { tall, field } = layout;
  // a tall field takes the same lines, larger and further apart
  const down = (y: number) => (tall ? field.y + 70 + (y - 120) * 1.35 : y);
  const large = (size: number) =>
    tall ? Math.max(TALL_TEXT, Math.round(size * 1.2)) : size;

  if (w.phase === 'clear') {
    beam.text('SECTOR CLEAR', 400, down(226), large(36), INK.text);
    beam.text(`BONUS ${w.wave * 500}`, 400, down(272), large(22), INK.dim);
    return;
  }
  if (w.phase !== 'wave' || w.briefing <= 0) return;
  // The title says its piece, then lifts out of the way while the field is still empty
  const total = threatFor(w.wave).briefing;
  const leaving = Math.max(
    0,
    Math.min(1, (total - w.briefing - Math.min(1.4, total - 0.6)) / 0.4)
  );
  if (leaving >= 1) return;
  const lift = leaving * (tall ? 120 : 90);
  const def = waveDef(w.wave);
  const alpha = Math.min(1, w.briefing * 3) * (1 - leaving);
  const loop = loopOf(w.wave);
  const heading = loop
    ? `SECTOR ${w.wave} - LAP ${loop + 1}`
    : `SECTOR ${w.wave}`;
  beam.text(
    heading,
    400,
    down(120) - lift,
    large(22),
    INK.dim,
    'center',
    alpha
  );
  beam.text(
    def.title,
    400,
    down(166) - lift,
    large(40),
    INK.text,
    'center',
    alpha
  );
  beam.text(
    def.brief,
    400,
    down(210) - lift,
    large(22),
    INK.dim,
    'center',
    alpha
  );
  // a rule either side of the sector's number, drawn out with the title
  for (const side of [-1, 1]) {
    const from = 400 + side * (textWidth(heading, large(22)) / 2 + 24);
    beam.line(
      [
        [from, down(120) - lift],
        [from + side * 70, down(120) - lift],
      ],
      INK.dim,
      false,
      1.6,
      alpha
    );
  }
  const mixed = mixFor(def.kind, loop).map(e => MIXED[e]);
  if (mixed.length) {
    beam.text(
      `PLUS ${mixed.join(' AND ')}`,
      400,
      down(244) - lift,
      large(22),
      INK.foe,
      'center',
      alpha
    );
  }
  if (w.wave === FIRST_ELITE_WAVE) {
    beam.text(
      'ELITE ROCKS FROM HERE ON',
      400,
      tall ? field.y + field.h * 0.66 : 376,
      large(22),
      INK.foe,
      'center',
      alpha
    );
  }
}

export interface Learned {
  turned: boolean;
  thrust: boolean;
  fired: boolean;
  warped: boolean;
}

/** Seconds into the first sector after which hints not yet acted on give up. */
const HINT_SECONDS = 4.5;

/** Which lines are still worth saying. */
export function hintLines(
  touch: boolean,
  autoFire: boolean,
  learned: Learned
): string[] {
  const lines: string[] = [];
  if (!learned.turned || !learned.thrust) {
    lines.push(touch ? 'STICK TURNS AND THRUSTS' : 'ARROWS TURN AND THRUST.');
  }
  if (!learned.fired && !autoFire)
    lines.push(touch ? 'HOLD FIRE TO SHOOT' : 'SPACE FIRES.');
  if (!learned.thrust && !learned.warped)
    lines.push(
      touch ? 'NO BRAKES. WARP IF TRAPPED.' : 'NO BRAKES. SHIFT WARPS OUT.'
    );
  return lines;
}

/** Teaching by doing: quiet lines low down, above the readouts and clear of the ship. */
export function drawHints(
  beam: Beam,
  w: World,
  touch: boolean,
  autoFire: boolean,
  learned: Learned,
  layout: Layout = wide
): void {
  if (w.phase !== 'wave') return;
  const alpha = Math.min(1, (HINT_SECONDS - w.waveClock) * 2);
  if (alpha <= 0) return;
  const lines = hintLines(touch, autoFire, learned);
  const { tall, field } = layout;
  const foot = tall ? field.y + field.h - 64 : 486;
  const step = tall ? 44 : 38;
  lines.forEach((line, i) => {
    beam.text(
      line,
      400,
      foot - (lines.length - 1 - i) * step,
      tall ? TALL_TEXT : touch ? 22 : 19,
      INK.text,
      'center',
      alpha
    );
  });
}

// Readouts in the monitor's own lettering, drawn sharp over the tube.
import { VIEW } from '../data/constants';
import { UPGRADES } from '../data/upgrades';
import { mixFor, type Extra } from '../data/threat';
import { CYCLE, loopOf, waveDef } from '../data/waves';
import { WARN_AT } from '../sim/camper';
import { warpCooldown } from '../sim/ship';
import type { World } from '../sim/world';
import type { Beam, Point } from './beam';
import { ICONS } from './icons';
import { INK } from './palette';
import { SHIP_LINES } from './scene';

const FIRST_ELITE_WAVE = CYCLE.length + 1;

function lives(beam: Beam, count: number): void {
  const shown = Math.min(count, 6);
  for (let i = 0; i < shown; i++) {
    beam.shape(
      SHIP_LINES,
      26 + i * 24,
      66,
      -Math.PI / 2,
      INK.ship,
      true,
      1.4,
      0.62
    );
  }
  if (count > shown)
    beam.text(`+${count - shown}`, 26 + shown * 24, 66, 20, INK.ship, 'left');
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

export function drawHud(beam: Beam, w: World, touch: boolean): void {
  const p = w.ship;
  beam.text(String(w.score), 16, 28, touch ? 28 : 24, INK.text, 'left');
  lives(beam, w.lives);
  beam.text(`SECTOR ${w.wave}`, VIEW.w - 16, 28, 22, INK.text, 'right');
  beam.text(waveDef(w.wave).title, VIEW.w - 16, 58, 20, INK.dim, 'right');

  if (w.combo > 1) {
    beam.text(`CHAIN X${w.combo}`, 16, 100, 20, INK.power, 'left');
    beam.line(
      [
        [16, 116],
        [16 + 110 * Math.max(0, w.comboClock / 2), 116],
      ],
      INK.power,
      false,
      2
    );
  }

  // the closing ring says where; this says what to do about it
  const blink = Math.floor(w.waveClock * 4) % 2 === 0;
  if (w.jammed) {
    beam.text('GUNS JAMMED', 400, 32, 24, INK.foe);
  } else if (w.loitering >= WARN_AT && blink) {
    const order = w.spinning ? 'STOP SPINNING' : 'KEEP MOVING';
    beam.text(order, 400, 32, 24, INK.foe);
  }

  const ready = p.warpClock <= 0;
  beam.text(
    ready ? 'WARP READY' : 'WARP',
    16,
    VIEW.h - 40,
    20,
    ready ? INK.ship : INK.dim,
    'left'
  );
  gauge(
    beam,
    16,
    VIEW.h - 24,
    1 - p.warpClock / warpCooldown(w),
    ready ? INK.ship : INK.dim
  );

  // power timers stack up from the bottom right, named and counting
  const timers: Array<[string, number]> = [
    ['SHIELD', p.shield],
    ['SPREAD', p.spread],
    ['RAPID', p.rapid],
  ];
  let y = VIEW.h - 22;
  for (const [name, left] of timers) {
    if (left <= 0) continue;
    beam.text(
      `${name} ${Math.ceil(left)}`,
      VIEW.w - 16,
      y,
      20,
      INK.power,
      'right'
    );
    y -= 28;
  }

  // the refits fitted so far, as their icons
  const fitted = UPGRADES.filter(u => w.upgrades[u.id] > 0);
  fitted.forEach((u, i) => {
    const x = 400 - (fitted.length - 1) * 15 + i * 30;
    for (const run of ICONS[u.id]) {
      beam.shape(run, x, VIEW.h - 22, 0, INK.dim, false, 1, 0.42);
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
export function drawBanner(beam: Beam, w: World): void {
  if (w.phase === 'clear') {
    beam.text('SECTOR CLEAR', 400, 226, 36, INK.text);
    beam.text(`BONUS ${w.wave * 500}`, 400, 272, 22, INK.dim);
    return;
  }
  if (w.phase !== 'wave' || w.briefing <= 0) return;
  const def = waveDef(w.wave);
  const alpha = Math.min(1, w.briefing * 3);
  const loop = loopOf(w.wave);
  beam.text(
    loop ? `SECTOR ${w.wave} - LAP ${loop + 1}` : `SECTOR ${w.wave}`,
    400,
    120,
    22,
    INK.dim,
    'center',
    alpha
  );
  beam.text(def.title, 400, 166, 40, INK.text, 'center', alpha);
  beam.text(def.brief, 400, 210, 22, INK.dim, 'center', alpha);
  const mixed = mixFor(def.kind, loop).map(e => MIXED[e]);
  if (mixed.length) {
    beam.text(
      `PLUS ${mixed.join(' AND ')}`,
      400,
      244,
      22,
      INK.foe,
      'center',
      alpha
    );
  }
  if (w.wave === FIRST_ELITE_WAVE) {
    beam.text('ELITE ROCKS FROM HERE ON', 400, 376, 22, INK.foe);
  }
}

/** Teaching by doing: two quiet lines before the first field fades in. */
export function drawHint(beam: Beam, touch: boolean, alpha: number): void {
  if (alpha <= 0) return;
  const lines = touch
    ? ['STICK TURNS AND THRUSTS', 'NO BRAKES. WARP IF TRAPPED.']
    : ['ARROWS TURN AND THRUST. SPACE FIRES.', 'NO BRAKES. SHIFT WARPS OUT.'];
  lines.forEach((line, i) => {
    beam.text(
      line,
      400,
      406 + i * 42,
      touch ? 24 : 20,
      INK.text,
      'center',
      alpha
    );
  });
}

// Readouts in the monitor's own lettering, drawn sharp over the tube.
import { VIEW } from '../data/constants';
import { UPGRADES } from '../data/upgrades';
import { loopOf, waveDef } from '../data/waves';
import { warpCooldown } from '../sim/ship';
import type { World } from '../sim/world';
import type { Beam, Point } from './beam';
import { ICONS } from './icons';
import { INK } from './palette';
import { SHIP_LINES } from './scene';

const BANNER_SECONDS = 2.6;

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
    beam.text(`+${count - shown}`, 26 + shown * 24, 66, 14, INK.ship, 'left');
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
  beam.text(
    `SECTOR ${w.wave}`,
    VIEW.w - 16,
    28,
    touch ? 22 : 17,
    INK.text,
    'right'
  );
  beam.text(
    waveDef(w.wave).title,
    VIEW.w - 16,
    touch ? 58 : 52,
    touch ? 17 : 13,
    INK.dim,
    'right'
  );

  if (w.combo > 1) {
    beam.text(`CHAIN X${w.combo}`, 16, 98, 17, INK.power, 'left');
    beam.line(
      [
        [16, 112],
        [16 + 110 * Math.max(0, w.comboClock / 2), 112],
      ],
      INK.power,
      false,
      2
    );
  }

  const ready = p.warpClock <= 0;
  beam.text(
    ready ? 'WARP READY' : 'WARP',
    16,
    VIEW.h - 40,
    touch ? 19 : 14,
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
      16,
      INK.power,
      'right'
    );
    y -= 24;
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

/** The sector's name as it opens, and the verdict as it closes. */
export function drawBanner(beam: Beam, w: World): void {
  if (w.phase === 'clear') {
    beam.text('SECTOR CLEAR', 400, 226, 36, INK.text);
    beam.text(`BONUS ${w.wave * 500}`, 400, 272, 20, INK.dim);
    return;
  }
  if (w.phase !== 'wave' || w.waveClock > BANNER_SECONDS) return;
  const def = waveDef(w.wave);
  const alpha = Math.min(1, (BANNER_SECONDS - w.waveClock) * 2);
  const loop = loopOf(w.wave);
  beam.text(
    loop ? `SECTOR ${w.wave} - LAP ${loop + 1}` : `SECTOR ${w.wave}`,
    400,
    170,
    18,
    INK.dim,
    'center',
    alpha
  );
  beam.text(def.title, 400, 214, 38, INK.text, 'center', alpha);
  beam.text(def.brief, 400, 258, 19, INK.dim, 'center', alpha);
}

/** Teaching by doing: two quiet lines while the first field drifts in. */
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
      touch ? 24 : 18,
      INK.text,
      'center',
      alpha
    );
  });
}

// The refit screen between sectors and the last picture of a run.
import { VIEW } from '../data/constants';
import { UPGRADES } from '../data/upgrades';
import type { World } from '../sim/world';
import type { Rect } from '../ui/layout';
import { cardRects } from '../ui/layout';
import type { Beam, Point } from './beam';
import { ICONS } from './icons';
import { INK } from './palette';

function box(beam: Beam, r: Rect, color: string, width = 1.7): void {
  const cut = 14;
  const points: Point[] = [
    [r.x + cut, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h - cut],
    [r.x + r.w - cut, r.y + r.h],
    [r.x, r.y + r.h],
    [r.x, r.y + cut],
  ];
  beam.line(points, color, true, width);
}

export function drawRefit(
  beam: Beam,
  w: World,
  selected: number,
  ready: boolean,
  touch: boolean
): void {
  const ctx = beam.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(1, 6, 4, 0.95)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.restore();
  beam.text(`SECTOR ${w.wave} CLEAR`, 400, 92, 20, INK.dim);
  beam.text('CHOOSE A REFIT', 400, 134, 34, INK.text);

  cardRects.forEach((r, i) => {
    const def = UPGRADES.find(u => u.id === w.offers[i]);
    if (!def) return;
    const on = i === selected;
    const color = !ready ? INK.dim : on ? INK.ship : INK.rock;
    box(beam, r, color, on ? 2.6 : 1.4);
    if (on)
      box(beam, { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 12 }, color, 1);
    const cx = r.x + r.w / 2;
    for (const run of ICONS[def.id]) {
      beam.shape(run, cx, r.y + 68, 0, color, false);
    }
    const [first, second] = def.name.split(' ');
    if (second) {
      beam.text(first, cx, r.y + 134, 21, INK.text);
      beam.text(second, cx, r.y + 162, 21, INK.text);
    } else beam.text(first, cx, r.y + 148, 21, INK.text);
    beam.text(def.lines[0], cx, r.y + 204, 15, INK.dim);
    beam.text(def.lines[1], cx, r.y + 226, 15, INK.dim);
    if (def.max < 99) {
      const level = w.upgrades[def.id];
      for (let n = 0; n < def.max; n++) {
        const x = cx - (def.max - 1) * 11 + n * 22;
        beam.circle(x, r.y + 260, n < level ? 3 : 6, color, n < level ? 3 : 1);
      }
    }
    beam.text(String(i + 1), cx, r.y + r.h + 26, 18, color);
  });

  beam.text(
    touch ? 'TAP A CARD' : 'PRESS 1 2 3, OR ARROWS AND SPACE',
    400,
    548,
    touch ? 24 : 18,
    ready ? INK.text : INK.dim
  );
}

export function drawEnd(beam: Beam, w: World, aborted: boolean): void {
  beam.text(aborted ? 'RUN ENDED' : 'SIGNAL LOST', 400, 176, 40, INK.text);
  if (!aborted && w.cause) {
    beam.text(`LOST TO ${w.cause}`, 400, 232, 22, INK.foe);
  }
  const rows: Array<[string, string]> = [
    ['SECTOR REACHED', String(w.wave)],
    ['ROCKS BROKEN', String(w.totals.rocks)],
    ['SAUCERS DOWNED', String(w.totals.saucers)],
    ['BEST CHAIN', `X${w.maxCombo}`],
    ['REFITS FITTED', String(w.totals.upgrades)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 36;
    beam.text(label, 190, y, 20, INK.dim, 'left');
    beam.text(value, 610, y, 20, INK.text, 'right');
  });
  box(beam, { x: 130, y: 130, w: 540, h: 342 }, INK.rock, 1.2);
}

// The refit screen between sectors and the last picture of a run.
import { VIEW } from '../data/constants';
import { UPGRADES, type UpgradeDef } from '../data/upgrades';
import type { World } from '../sim/world';
import type { Rect } from '../ui/layout';
import { cardsFor } from '../ui/layout';
import type { Beam, Point } from './beam';
import { ICONS } from './icons';
import { layoutFor, type Layout } from './layout';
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

/** Joins a card's short lines into as few as fit `chars` letters each. */
export function wrapLines(lines: string[], chars: number): string[] {
  const out: string[] = [];
  for (const word of lines.join(' ').split(' ')) {
    const last = out[out.length - 1];
    if (last && last.length + word.length + 1 <= chars) {
      out[out.length - 1] = `${last} ${word}`;
    } else out.push(word);
  }
  return out;
}

/** An upright card: the drawing on the left, the words beside it. */
function wideCard(
  beam: Beam,
  w: World,
  r: Rect,
  def: UpgradeDef,
  color: string
): void {
  const cy = r.y + r.h / 2;
  for (const run of ICONS[def.id]) {
    beam.shape(run, r.x + 100, cy, 0, color, false, 2.4, 1.6);
  }
  const x = r.x + 196;
  const lines = wrapLines(def.lines, Math.floor((r.x + r.w - 20 - x) / 28));
  const top = cy - (lines.length * 38) / 2 - 8;
  beam.text(def.name, x, top, 36, INK.text, 'left');
  lines.forEach((line, n) => {
    beam.text(line, x, top + 46 + n * 38, 28, INK.dim, 'left');
  });
  if (def.max < 99) {
    const level = w.upgrades[def.id];
    for (let n = 0; n < def.max; n++) {
      const px = r.x + r.w - 30 - (def.max - 1 - n) * 24;
      beam.circle(px, r.y + 24, n < level ? 3 : 7, color, n < level ? 3 : 1.4);
    }
  }
}

export function drawRefit(
  beam: Beam,
  w: World,
  selected: number,
  ready: boolean,
  touch: boolean,
  layout: Layout = layoutFor(VIEW.h)
): void {
  const ctx = beam.ctx;
  const { tall, h } = layout;
  const cards = cardsFor(h);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(1, 6, 4, 0.95)';
  ctx.fillRect(0, 0, VIEW.w, h);
  ctx.restore();
  const head = tall ? cards[0].y - 116 : 92;
  // the shell's bar leaves the score to the game
  const over = head - (tall ? 46 : 40);
  beam.text(`SCORE ${w.score}`, 400, over, tall ? 28 : 18, INK.dim);
  beam.text(`SECTOR ${w.wave} CLEAR`, 400, head, tall ? 30 : 22, INK.dim);
  beam.text(
    'CHOOSE A REFIT',
    400,
    head + (tall ? 56 : 42),
    tall ? 44 : 34,
    INK.text
  );

  cards.forEach((r, i) => {
    const def = UPGRADES.find(u => u.id === w.offers[i]);
    if (!def) return;
    const on = i === selected;
    const color = !ready ? INK.dim : on ? INK.ship : INK.rock;
    box(beam, r, color, on ? 2.6 : 1.4);
    if (on)
      box(beam, { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 12 }, color, 1);
    if (tall) {
      wideCard(beam, w, r, def, color);
      return;
    }
    const cx = r.x + r.w / 2;
    for (const run of ICONS[def.id]) {
      beam.shape(run, cx, r.y + 68, 0, color, false);
    }
    // every word fits its card, at the largest size that allows it
    const fit = (text: string, size: number) =>
      Math.min(size, (r.w - 28) / text.length);
    const big = 24;
    const small = 20;
    const words = def.name.split(' ');
    words.forEach((word, n) => {
      const y = r.y + 148 + (n - (words.length - 1) / 2) * 30;
      beam.text(word, cx, y, fit(word, big), INK.text);
    });
    def.lines.forEach((line, n) => {
      beam.text(line, cx, r.y + 200 + n * 25, fit(line, small), INK.dim);
    });
    if (def.max < 99) {
      const level = w.upgrades[def.id];
      for (let n = 0; n < def.max; n++) {
        const x = cx - (def.max - 1) * 11 + n * 22;
        beam.circle(x, r.y + 276, n < level ? 3 : 6, color, n < level ? 3 : 1);
      }
    }
    beam.text(String(i + 1), cx, r.y + r.h + 26, 22, color);
  });

  const last = cards[cards.length - 1];
  beam.text(
    touch ? 'TAP A CARD' : 'PRESS 1 2 3, OR ARROWS AND SPACE',
    400,
    tall ? last.y + last.h + 46 : 548,
    tall ? 30 : touch ? 24 : 20,
    ready ? INK.text : INK.dim
  );
}

const record = (w: World): Array<[string, string]> => [
  ['SECTOR REACHED', String(w.wave)],
  ['ROCKS BROKEN', String(w.totals.rocks)],
  ['SAUCERS DOWNED', String(w.totals.saucers)],
  ['BEST CHAIN', `X${w.maxCombo}`],
  ['REFITS FITTED', String(w.totals.upgrades)],
];

/** The shell shrinks the finished picture, so a tall one is lettered larger. */
function drawTallEnd(beam: Beam, w: World, aborted: boolean, h: number): void {
  const top = Math.max(20, (h - 640) / 2);
  box(beam, { x: 4, y: top, w: 792, h: 600 }, INK.rock, 1.6);
  beam.text(aborted ? 'RUN ENDED' : 'SIGNAL LOST', 400, top + 84, 60, INK.text);
  if (!aborted && w.cause) {
    beam.text(`LOST TO ${w.cause}`, 400, top + 166, 42, INK.foe);
  }
  record(w).forEach(([label, value], i) => {
    const y = top + 260 + i * 72;
    beam.text(label, 44, y, 42, INK.dim, 'left');
    beam.text(value, 756, y, 42, INK.text, 'right');
  });
}

export function drawEnd(
  beam: Beam,
  w: World,
  aborted: boolean,
  layout: Layout = layoutFor(VIEW.h)
): void {
  if (layout.tall) return drawTallEnd(beam, w, aborted, layout.h);
  beam.text(aborted ? 'RUN ENDED' : 'SIGNAL LOST', 400, 106, 40, INK.text);
  if (!aborted && w.cause) {
    beam.text(`LOST TO ${w.cause}`, 400, 162, 22, INK.foe);
  }
  record(w).forEach(([label, value], i) => {
    const y = 216 + i * 40;
    beam.text(label, 180, y, 22, INK.dim, 'left');
    beam.text(value, 620, y, 22, INK.text, 'right');
  });
  box(beam, { x: 130, y: 60, w: 540, h: 350 }, INK.rock, 1.2);
}

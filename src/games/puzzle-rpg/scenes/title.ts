// The cover: one lantern, a child of the valley, and the road going up.

import { DIFFICULTY } from '../battle/engine';
import type { Difficulty } from '../battle/types';
import { freshSave } from '../progress/save';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paintSoon, sheet, text, type Ctx, still, type Point } from '../render/paint';
import { townBackdrop, BEACON_SPOTS } from '../render/scenery';
import { regionOpen, storyDone } from '../progress/campaign';
import { Screen, type Button, type Host } from './common';
import { titleJobs } from './warm';

// Letters as brush paths on a 10 x 14 grid.
const GLYPHS: Record<string, Point[][]> = {
  T: [[[0, 1], [10, 0]], [[5, 0.5], [5, 14]]],
  H: [[[1, 0], [1, 14]], [[9, 0], [9, 14]], [[1, 7.4], [9, 6.6]]],
  E: [[[1.5, 0], [1.5, 14]], [[1.5, 0.6], [9, 0]], [[1.5, 7], [7.5, 6.6]], [[1.5, 13.4], [9.5, 13]]],
  U: [[[1, 0], [1, 10], [3, 13.4], [7, 13.4], [9, 10], [9, 0]]],
  N: [[[1, 14], [1, 0]], [[1, 0.5], [9, 13.5]], [[9, 14], [9, 0]]],
  L: [[[2, 0], [2, 13.4], [9.5, 13]]],
  I: [[[5, 0], [5, 14]]],
  R: [[[1.5, 14], [1.5, 0.5]], [[1.5, 0.5], [7, 0], [9, 3.4], [7, 7], [1.5, 7.2]], [[5, 7.4], [9.5, 14]]],
  O: [[[5, 0], [1.4, 2.6], [0.8, 7], [1.6, 11.6], [5, 14], [8.4, 11.6], [9.2, 7], [8.4, 2.4], [5.4, 0], [3.8, 0.8]]],
  A: [[[0.5, 14], [5, 0]], [[5, 0], [9.5, 14]], [[2.6, 9], [7.4, 8.6]]],
  D: [[[1.5, 0], [1.5, 14]], [[1.5, 0.5], [6, 0.6], [9.2, 4.4], [9.2, 9.6], [6, 13.4], [1.5, 13.6]]],
};

export function brushWord(
  ctx: Ctx,
  word: string,
  cx: number,
  top: number,
  size: number,
  color: string,
  width: number
): void {
  const advance = (c: string) => (c === ' ' ? 6 : c === 'I' ? 6 : 13.4);
  const total = [...word].reduce((n, c) => n + advance(c), -3.4) * (size / 14);
  let x = cx - total / 2;
  const k = size / 14;
  [...word].forEach((c, i) => {
    const shift = c === 'I' ? -2 * k : 0;
    (GLYPHS[c] ?? []).forEach((stroke, j) => {
      brush(
        ctx,
        stroke.map(([gx, gy]) => [x + shift + gx * k, top + gy * k] as Point),
        width,
        color,
        i * 13 + j + 3,
        0.9
      );
    });
    x += advance(c) * k;
  });
}

const logo = () =>
  sheet('logo', 800, 190, g => {
    brushWord(g, 'THE', 400, 14, 34, 'rgba(0,0,0,0.7)', 9);
    brushWord(g, 'THE', 400, 11, 34, INK.paper, 7);
    brushWord(g, 'UNLIT ROAD', 401, 68, 70, 'rgba(0,0,0,0.75)', 18);
    brushWord(g, 'UNLIT ROAD', 400, 63, 70, INK.paper, 14);
    brush(g, [[130, 160], [300, 168], [520, 158], [668, 164]], 8, '#ffb866', 7, 1);
  });

export class TitleScreen extends Screen {
  private confirmNew = false;

  constructor(host: Host) {
    super(host);
    this.focus('go');
    paintSoon(titleJobs(host.save));
  }

  buttons(): Button[] {
    const { save } = this.host;
    if (this.confirmNew) {
      return [
        { id: 'no', x: 200, y: 478, w: 190, h: 48, label: 'Keep my road', run: () => { this.confirmNew = false; this.focus('go'); } },
        { id: 'yes', x: 410, y: 478, w: 190, h: 48, label: 'Start over', run: () => this.begin() },
      ];
    }
    const list: Button[] = [
      {
        id: 'go',
        x: 300,
        y: save.started ? 438 : 456,
        w: 200,
        h: 52,
        label: save.started ? 'Continue' : 'Light the lantern',
        tone: 'light',
        run: () => (save.started ? this.host.enter() : this.begin()),
      },
      {
        id: 'mode',
        x: 290,
        y: save.started ? 552 : 522,
        w: 220,
        h: 40,
        label: `${DIFFICULTY[save.difficulty].name} mode`,
        run: () => {
          const all: Difficulty[] = ['story', 'traveller', 'adept'];
          save.difficulty = all[(all.indexOf(save.difficulty) + 1) % all.length];
          this.host.persist();
        },
      },
    ];
    if (save.started) {
      list.push({ id: 'new', x: 300, y: 502, w: 200, h: 40, label: 'New journey', run: () => { this.confirmNew = true; this.focus('no'); } });
    }
    return list;
  }

  private begin(): void {
    const { save } = this.host;
    const { difficulty, tips } = save;
    Object.assign(save, freshSave(), { difficulty, tips, started: true });
    save.story = { id: 'prologue', line: 0, then: 'map' };
    save.place = 'story';
    this.host.persist();
    this.host.enter();
  }

  draw(ctx: Ctx): void {
    const { save, clock } = this.host;
    const flicker = Math.sin(clock * 5.3) * 3 + Math.sin(clock * 13.1) * 1.5;
    const beacons = storyDone(save) ? 5 : [1, 2, 3, 4].filter(i => regionOpen(save, i)).length;
    still(ctx, `title:${beacons}`, g => {
      g.drawImage(townBackdrop(), 0, 0, 800, 600);
      darkness(g, 0, 0, 800, 600, 0.55, [
        { x: 446, y: 335, r: 300 },
        { x: 400, y: 120, r: 280 },
        ...BEACON_SPOTS.slice(0, beacons).map(([x, y]) => ({ x, y, r: 70 })),
      ]);
      glow(g, 446, 336, 200, '#ff9a4a', 0.34);
      for (const [x, y] of BEACON_SPOTS.slice(0, beacons)) paperLantern(g, x, y - 8, 8);
      g.drawImage(logo(), 0, 38, 800, 190);
    });
    for (const [x, y] of BEACON_SPOTS.slice(0, beacons)) glow(ctx, x, y, 46 + flicker, INK.lamp, 0.7);
    glow(ctx, 446, 338, 70 + flicker, INK.lamp, 0.6);
    drawFigure(ctx, 'wren', 388, 424, 1.35, 'calm', { breath: Math.sin(this.host.clock * 2) });
    if (this.confirmNew) {
      text(ctx, 'Erase this road and start over?', 400, 458, { size: 23, align: 'center' });
    } else if (!save.started) {
      text(ctx, DIFFICULTY[save.difficulty].text, 400, 590, { size: 20, weight: 500, align: 'center', color: INK.paperDim });
    }
    this.drawButtons(ctx);
  }
}

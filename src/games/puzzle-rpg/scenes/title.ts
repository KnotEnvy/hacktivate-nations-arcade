// The cover: one lantern, a child of the valley, and the road going up.

import { DIFFICULTY } from '../battle/engine';
import type { Difficulty } from '../battle/types';
import { freshSave } from '../progress/save';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paintSoon, paper, sheet, text, type Ctx, still, type Point } from '../render/paint';
import { townBackdrop, BEACON_SPOTS } from '../render/scenery';
import { regionOpen, storyDone } from '../progress/campaign';
import { Screen, type Button, type Host } from './common';
import { melt } from './tall';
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
    const { save, tall } = this.host;
    if (this.confirmNew) {
      const choice = tall ? { y: tall - 170, w: 350, h: 130 } : { y: 478, w: 190, h: 48 };
      return [
        { id: 'no', x: tall ? 40 : 200, ...choice, label: 'Keep my road', run: () => { this.confirmNew = false; this.focus('go'); } },
        { id: 'yes', x: 410, ...choice, label: 'Start over', run: () => this.begin() },
      ];
    }
    // Upright, the choices stack up from the thumb.
    const wide = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
    const go = tall ? wide(150, tall - (save.started ? 390 : 330), 500, 136) : wide(300, save.started ? 438 : 456, 200, 52);
    const mode = tall ? wide(150, tall - (save.started ? 124 : 176), 500, 112) : wide(290, save.started ? 552 : 522, 220, 40);
    const fresh = tall ? wide(150, tall - 244, 500, 112) : wide(300, 502, 200, 40);
    const list: Button[] = [
      {
        id: 'go',
        ...go,
        label: save.started ? 'Continue' : 'Light the lantern',
        tone: 'light',
        run: () => (save.started ? this.host.enter() : this.begin()),
      },
      {
        id: 'mode',
        ...mode,
        label: `${DIFFICULTY[save.difficulty].name} mode`,
        run: () => {
          const all: Difficulty[] = ['story', 'traveller', 'adept'];
          save.difficulty = all[(all.indexOf(save.difficulty) + 1) % all.length];
          this.host.persist();
        },
      },
    ];
    if (save.started) {
      list.push({ id: 'new', ...fresh, label: 'New journey', run: () => { this.confirmNew = true; this.focus('no'); } });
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
    const { save, clock, tall } = this.host;
    const flicker = Math.sin(clock * 5.3) * 3 + Math.sin(clock * 13.1) * 1.5;
    const beacons = storyDone(save) ? 5 : [1, 2, 3, 4].filter(i => regionOpen(save, i)).length;
    const height = tall ?? 600;
    // Upright, the village stands above the buttons with more sky over it.
    const dy = tall ? tall - 930 : 0;
    still(ctx, `title:${beacons}`, g => {
      if (tall) g.drawImage(paper('town-tall', '#141422', 19, tall), 0, 0, 800, tall);
      g.drawImage(townBackdrop(), 0, dy, 800, 600);
      if (tall) {
        melt(g, '#141422', dy, 90);
        melt(g, '#141422', dy + 600, -60);
      }
      darkness(g, 0, 0, 800, height, 0.55, [
        { x: 446, y: 335 + dy, r: 300 },
        { x: 400, y: 120 + dy, r: 280 },
        ...BEACON_SPOTS.slice(0, beacons).map(([x, y]) => ({ x, y: y + dy, r: 70 })),
      ]);
      glow(g, 446, 336 + dy, 200, '#ff9a4a', 0.34);
      for (const [x, y] of BEACON_SPOTS.slice(0, beacons)) paperLantern(g, x, y + dy - 8, 8);
      g.drawImage(logo(), 0, tall ? Math.round(Math.max(40, dy * 0.45)) : 38, 800, 190);
    }, height);
    for (const [x, y] of BEACON_SPOTS.slice(0, beacons)) glow(ctx, x, y + dy, 46 + flicker, INK.lamp, 0.7);
    glow(ctx, 446, 338 + dy, 70 + flicker, INK.lamp, 0.6);
    drawFigure(ctx, 'wren', 388, 424 + dy, 1.35, 'calm', { breath: Math.sin(this.host.clock * 2) });
    if (this.confirmNew) {
      text(ctx, 'Erase this road and start over?', 400, tall ? tall - 210 : 458, { size: tall ? 34 : 23, align: 'center' });
    } else if (!save.started) {
      text(ctx, DIFFICULTY[save.difficulty].text, 400, tall ? tall - 24 : 590, { size: tall ? 28 : 20, weight: 500, align: 'center', color: INK.paperDim, maxWidth: 780 });
    }
    this.drawButtons(ctx);
  }
}

// Paperbridge. Its beacons light up as the road is won back.

import { DIFFICULTY } from '../battle/engine';
import type { Difficulty } from '../battle/types';
import { MEI_TIPS } from '../content/story';
import { levelFor, regionOpen, storyDone, xpForLevel, LEVEL_CAP } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paper, paragraph, tag, text, still, type Ctx } from '../render/paint';
import { BEACON_SPOTS, house, townBackdrop } from '../render/scenery';
import { Screen, type Button, type Host } from './common';
import { HallScreen } from './hall';
import { mapOrIntro } from './open';
import { ShopScreen } from './shop';
import { melt } from './tall';
import { TowerScreen } from './tower';

export class TownScreen extends Screen {
  private tip: number | null = null;

  constructor(host: Host) {
    super(host);
    host.save.place = 'town';
    host.persist();
    this.focus('road');
  }

  buttons(): Button[] {
    const { save, go, bank } = {
      save: this.host.save,
      go: (s: Screen) => this.host.go(s),
      bank: () => this.host.bank('completed'),
    };
    const { tall } = this.host;
    /** Upright: two to a row under the village. Else four along its street. */
    const spot = (column: number, row: number, x: number, y: number, w: number, h: number) =>
      tall ? { x: column ? 404 : 8, y: tall - [420, 284, 148][row], w: 388, h: row > 1 ? 140 : 128 } : { x, y, w, h };
    const place = (id: string, x: number, column: number, row: number, label: string, run: () => void): Button => ({ id, ...spot(column, row, x, 472, 164, 48), label, run });
    const list: Button[] = [
      place('mei', 28, 0, 0, 'Teahouse', () => {
        this.tip = this.tip === null ? save.stats.battles % MEI_TIPS.length : (this.tip + 1) % MEI_TIPS.length;
      }),
      place('hall', 219, 1, 0, 'Lantern Hall', () => go(new HallScreen(this.host))),
      place('shop', 410, 0, 1, 'Paper Stall', () => go(new ShopScreen(this.host))),
      { ...place('road', 601, 1, 1, 'The Road', () => go(mapOrIntro(this.host))), tone: 'light' },
      {
        id: 'mode',
        ...spot(0, 2, 28, 546, 220, 40),
        label: `${DIFFICULTY[save.difficulty].name} mode`,
        run: () => {
          const all: Difficulty[] = ['story', 'traveller', 'adept'];
          save.difficulty = all[(all.indexOf(save.difficulty) + 1) % all.length];
          this.host.persist();
        },
      },
      { id: 'rest', ...spot(1, 2, 545, 546, 220, 40), label: 'Bank coins', run: bank },
    ];
    if (storyDone(save)) {
      const stair = tall ? { x: 492, y: 90, w: 300, h: 112 } : { x: 588, y: 68, w: 196, h: 44 };
      list.push({ id: 'tower', ...stair, label: 'Night Stair', tone: 'lit', run: () => go(new TowerScreen(this.host)) });
    }
    return list;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.tip !== null && this.host.input.back()) this.tip = null;
    this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock, tall } = this.host;
    const flicker = Math.sin(clock * 6) * 2.5;
    const beacons = storyDone(save) ? 5 : [1, 2, 3, 4].filter(i => regionOpen(save, i)).length;
    const done = storyDone(save);
    const height = tall ?? 600;
    // Upright, the village stands just above the doors.
    const dy = tall ? tall - 1030 : 0;
    still(ctx, `town:${beacons}:${done}`, g => {
      if (tall) g.drawImage(paper('town-tall', '#141422', 19, tall), 0, 0, 800, tall);
      g.drawImage(townBackdrop(), 0, dy, 800, 600);
      if (tall) {
        melt(g, '#141422', dy, 90);
        melt(g, '#141422', dy + 600, -40);
      }
      g.save();
      g.translate(0, dy);
      house(g, 115, 462, 128, 92, 3);
      house(g, 305, 456, 150, 118, 11);
      house(g, 495, 462, 132, 96, 17);
      // The road gate: lacquered posts under a lifted beam.
      for (const x of [640, 730]) {
        brush(g, [[x, 468], [x, 372]], 11, '#4a2430', x, 0);
        brush(g, [[x - 3, 462], [x - 3, 380]], 2.4, 'rgba(255,190,140,0.35)', x + 1, 0);
      }
      brush(g, [[612, 364], [640, 374], [685, 376], [730, 374], [758, 362]], 12, '#63303a', 23, 0);
      brush(g, [[624, 394], [746, 394]], 7, '#4a2430', 24, 0);
      brush(g, [[614, 359], [685, 370], [756, 357]], 3, 'rgba(226,212,236,0.4)', 25, 0);
      brush(g, [[685, 378], [685, 392]], 1.6, '#140d14', 26, 0);
      g.restore();
      darkness(g, 0, 0, 800, height, done ? 0.2 : 0.55 - beacons * 0.07, [
        { x: 115, y: 440, r: 110 },
        { x: 305, y: 430, r: 130 },
        { x: 495, y: 440, r: 110 },
        { x: 685, y: 420, r: 130 },
        { x: 400, y: 556, r: 170 },
        { x: 400, y: 470, r: 320 },
        { x: 400, y: 40, r: 240 },
        ...BEACON_SPOTS.slice(0, beacons).map(([x, y]) => ({ x, y, r: 90 })),
      ].map(light => ({ ...light, y: light.y + dy })));
      g.save();
      g.translate(0, dy);
      BEACON_SPOTS.slice(0, beacons).forEach(([x, y]) => paperLantern(g, x, y - 8, 9));
      for (const x of [115, 305, 495, 400]) {
        g.save();
        g.translate(x, x === 400 ? 584 : 462);
        g.scale(1, 0.24);
        glow(g, 0, 0, x === 400 ? 150 : 96, '#ff9d45', 0.7);
        g.restore();
      }
      g.restore();
    }, height);
    ctx.save();
    ctx.translate(0, dy);
    for (const [x, y] of BEACON_SPOTS.slice(0, beacons)) glow(ctx, x, y - 8, 52 + flicker, INK.lamp, 0.75);
    for (const [x, y] of [[62, 424], [240, 412], [446, 424], [685, 396], [258, 556]]) {
      glow(ctx, x, y, 30 + flicker, INK.lamp, 0.65);
      paperLantern(ctx, x, y, 8);
    }
    // Paperbridge goes about its evening.
    const sway = Math.sin(clock * 1.8);
    drawFigure(ctx, 'porter', 214 + Math.sin(clock * 0.35) * 6, 468, 0.6, 'calm', { breath: sway });
    drawFigure(ctx, 'child', 396, 470, 0.66, 'glad', { breath: Math.sin(clock * 3.4) * 1.6, pose: beacons > 2 ? 'win' : 'idle' });
    drawFigure(ctx, 'angler', 262, 588, 0.62, 'calm', { breath: sway * 0.6 });
    drawFigure(ctx, 'mei', 164, 470, 0.72, this.tip === null ? 'calm' : 'glad', { breath: sway });
    // The party waits on the river bank.
    save.party.slice(0, 4).forEach((id, i) => drawFigure(ctx, id, 484 - i * 44, 598 - (i % 2) * 3, 0.5, 'calm', { breath: Math.sin(clock * 2 + i) }));
    ctx.restore();

    const level = levelFor(save.xp);
    const span = level >= LEVEL_CAP ? 1 : (save.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
    // The town's name, the party's level and how far it is to the next one.
    const bar = tall ? { x: 180, y: 92, w: 164 } : { x: 150, y: 72, w: 116 };
    if (tall) tag(ctx, 8, 8, 360, 112, 'dark');
    else tag(ctx, 24, 18, 260, 72, 'dark');
    text(ctx, 'Paperbridge', tall ? 28 : 40, tall ? 56 : 48, { size: tall ? 40 : 26 });
    text(ctx, `Level ${level}`, tall ? 28 : 40, tall ? 102 : 78, { size: tall ? 30 : 20, weight: 500, color: INK.paperDim });
    brush(ctx, [[bar.x, bar.y], [bar.x + bar.w, bar.y]], 6, 'rgba(239,230,210,0.18)', 5, 0);
    if (span > 0.02) brush(ctx, [[bar.x, bar.y], [bar.x + bar.w * span, bar.y]], 7, '#ffc477', 6, 0.3);

    if (tall) tag(ctx, 592, 8, 200, 64, 'dark');
    else tag(ctx, 616, 18, 168, 40, 'dark');
    paperLantern(ctx, tall ? 620 : 640, tall ? 40 : 36, tall ? 10 : 7);
    text(ctx, `${save.oil} oil`, tall ? 776 : 770, tall ? 51 : 46, { size: tall ? 30 : 22, mono: true, align: 'right', color: INK.coin, maxWidth: tall ? 130 : undefined });

    if (this.tip !== null) {
      const slip = tall ? { x: 20, y: dy + 270, w: 760, h: 190, size: 30, leading: 40 } : { x: 170, y: 300, w: 460, h: 118, size: 20, leading: 27 };
      tag(ctx, slip.x, slip.y, slip.w, slip.h, 'light');
      paragraph(ctx, MEI_TIPS[this.tip], slip.x + 20, slip.y + (tall ? 46 : 32), slip.w - 36, { size: slip.size, leading: slip.leading, color: INK.black, shadow: false });
    }
    this.drawButtons(ctx);
  }
}

// Paperbridge. Its beacons light up as the road is won back.

import { DIFFICULTY } from '../battle/engine';
import type { Difficulty } from '../battle/types';
import { MEI_TIPS } from '../content/story';
import { levelFor, regionOpen, storyDone, xpForLevel, LEVEL_CAP } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paragraph, tag, text, still, type Ctx } from '../render/paint';
import { BEACON_SPOTS, house, townBackdrop } from '../render/scenery';
import { Screen, type Button, type Host } from './common';
import { HallScreen } from './hall';
import { mapOrIntro } from './open';
import { ShopScreen } from './shop';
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
    const place = (id: string, x: number, label: string, run: () => void): Button => ({ id, x, y: 472, w: 164, h: 48, label, run });
    const list: Button[] = [
      place('mei', 28, 'Teahouse', () => {
        this.tip = this.tip === null ? save.stats.battles % MEI_TIPS.length : (this.tip + 1) % MEI_TIPS.length;
      }),
      place('hall', 219, 'Lantern Hall', () => go(new HallScreen(this.host))),
      place('shop', 410, 'Paper Stall', () => go(new ShopScreen(this.host))),
      { ...place('road', 601, 'The Road', () => go(mapOrIntro(this.host))), tone: 'light' },
      {
        id: 'mode',
        x: 28,
        y: 546,
        w: 220,
        h: 40,
        label: `${DIFFICULTY[save.difficulty].name} mode`,
        run: () => {
          const all: Difficulty[] = ['story', 'traveller', 'adept'];
          save.difficulty = all[(all.indexOf(save.difficulty) + 1) % all.length];
          this.host.persist();
        },
      },
      { id: 'rest', x: 545, y: 546, w: 220, h: 40, label: 'Bank coins', run: bank },
    ];
    if (storyDone(save)) {
      list.push({ id: 'tower', x: 588, y: 68, w: 196, h: 44, label: 'Night Stair', tone: 'lit', run: () => go(new TowerScreen(this.host)) });
    }
    return list;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.tip !== null && this.host.input.back()) this.tip = null;
    this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock } = this.host;
    const flicker = Math.sin(clock * 6) * 2.5;
    const beacons = storyDone(save) ? 5 : [1, 2, 3, 4].filter(i => regionOpen(save, i)).length;
    const done = storyDone(save);
    still(ctx, `town:${beacons}:${done}`, g => {
      g.drawImage(townBackdrop(), 0, 0, 800, 600);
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
      darkness(g, 0, 0, 800, 600, done ? 0.2 : 0.55 - beacons * 0.07, [
        { x: 115, y: 440, r: 110 },
        { x: 305, y: 430, r: 130 },
        { x: 495, y: 440, r: 110 },
        { x: 685, y: 420, r: 130 },
        { x: 400, y: 556, r: 170 },
        { x: 400, y: 470, r: 320 },
        { x: 400, y: 40, r: 240 },
        ...BEACON_SPOTS.slice(0, beacons).map(([x, y]) => ({ x, y, r: 90 })),
      ]);
      BEACON_SPOTS.slice(0, beacons).forEach(([x, y]) => paperLantern(g, x, y - 8, 9));
      for (const x of [115, 305, 495, 400]) {
        g.save();
        g.translate(x, x === 400 ? 584 : 462);
        g.scale(1, 0.24);
        glow(g, 0, 0, x === 400 ? 150 : 96, '#ff9d45', 0.7);
        g.restore();
      }
    });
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
    save.party.slice(0, 4).forEach((id, i) => drawFigure(ctx, id, 484 - i * 46, 596 - (i % 2) * 4, 0.56, 'calm', { breath: Math.sin(clock * 2 + i) }));

    tag(ctx, 24, 18, 260, 72, 'dark');
    text(ctx, 'Paperbridge', 40, 48, { size: 26 });
    const level = levelFor(save.xp);
    text(ctx, `Level ${level}`, 40, 78, { size: 20, weight: 500, color: INK.paperDim });
    const span = level >= LEVEL_CAP ? 1 : (save.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
    brush(ctx, [[150, 72], [266, 72]], 6, 'rgba(239,230,210,0.18)', 5, 0);
    if (span > 0.02) brush(ctx, [[150, 72], [150 + 116 * span, 72]], 7, '#ffc477', 6, 0.3);

    tag(ctx, 616, 18, 168, 40, 'dark');
    paperLantern(ctx, 640, 36, 7);
    text(ctx, `${save.oil} oil`, 770, 46, { size: 22, mono: true, align: 'right', color: INK.coin });

    if (this.tip !== null) {
      tag(ctx, 170, 300, 460, 118, 'light');
      paragraph(ctx, MEI_TIPS[this.tip], 190, 332, 424, { size: 20, leading: 27, color: INK.black, shadow: false });
    }
    this.drawButtons(ctx);
  }
}

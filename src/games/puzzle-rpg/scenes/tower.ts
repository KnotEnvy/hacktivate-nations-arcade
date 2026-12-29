// The Night Stair: the endless climb after the story.

import { BOONS, boonChoices, isPuzzleFloor } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paper, paragraph, tag, text, type Ctx } from '../render/paint';
import { Screen, type Button, type Host } from './common';
import { climb } from './open';
import { TownScreen } from './town';

/** A boon is owed for every third floor left behind. */
export const boonOwed = (floor: number, held: number): boolean =>
  Math.floor((floor - 1) / 3) > held;

export class TowerScreen extends Screen {
  constructor(host: Host) {
    super(host);
    host.save.place = 'town';
    host.persist();
    this.focus('climb');
  }

  private get owed(): boolean {
    const { tower } = this.host.save;
    return boonOwed(tower.floor, tower.boons.length);
  }

  buttons(): Button[] {
    const { save } = this.host;
    if (this.owed) {
      return boonChoices(save, save.tower.floor).map((boon, i) => ({
        id: `boon:${boon.id}`,
        x: 112 + i * 200,
        y: 300,
        w: 176,
        h: 110,
        bare: true,
        run: () => {
          save.tower.boons.push(boon.id);
          this.host.sounds.play('lamp');
          this.host.persist();
          this.focus('climb');
        },
      }));
    }
    return [
      { id: 'climb', x: 300, y: 470, w: 200, h: 50, label: isPuzzleFloor(save.tower.floor) ? 'Open the puzzle floor' : 'Climb', tone: 'light', run: () => climb(this.host) },
      { id: 'back', x: 660, y: 552, w: 120, h: 34, label: 'To town', run: () => this.host.go(new TownScreen(this.host)) },
    ];
  }

  update(dt: number): void {
    this.age += dt;
    if (this.host.input.back()) {
      this.host.go(new TownScreen(this.host));
      return;
    }
    this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock } = this.host;
    const { floor, boons } = save.tower;
    ctx.drawImage(paper('tower', '#131026', 71), 0, 0, 800, 600);
    // Steps climbing out of sight.
    for (let i = 0; i < 16; i++) {
      const y = 590 - i * 36;
      const half = 300 - i * 15;
      brush(ctx, [[400 - half, y], [400 + half, y + (i % 2 ? 4 : -3)]], 9 - i * 0.4, `rgba(154,130,200,${0.34 - i * 0.017})`, i + 5, 1);
    }
    darkness(ctx, 0, 0, 800, 600, 0.45, [
      { x: 400, y: 190, r: 300 },
      { x: 400, y: 430, r: 280 },
    ]);
    glow(ctx, 400, 92, 130 + Math.sin(clock * 4) * 5, INK.lamp, 0.55);
    paperLantern(ctx, 400, 88, 22);
    text(ctx, 'The Night Stair', 400, 168, { size: 26, align: 'center' });
    text(ctx, `Floor ${floor}`, 400, 214, { size: 34, mono: true, align: 'center', color: INK.lampHot });
    text(ctx, save.stats.towerBest ? `Highest lit: floor ${save.stats.towerBest}` : 'Nobody has lit a floor yet.', 400, 242, { size: 14, weight: 500, align: 'center', color: INK.paperDim });

    if (this.owed) {
      text(ctx, 'Choose a blessing for the climb', 400, 282, { size: 17, align: 'center' });
      for (const button of this.buttons()) {
        const boon = BOONS.find(b => `boon:${b.id}` === button.id)!;
        const hot = this.isHot(button);
        if (hot) glow(ctx, button.x + 88, button.y + 55, 130, INK.lamp, 0.35);
        tag(ctx, button.x, button.y, button.w, button.h, hot ? 'lit' : 'dark');
        text(ctx, boon.name, button.x + 88, button.y + 34, { size: 15, align: 'center', color: INK.lampHot });
        paragraph(ctx, boon.text, button.x + 16, button.y + 62, 148, { size: 13, weight: 500 });
      }
    } else {
      save.party.forEach((id, i) => drawFigure(ctx, id, 400 + (i - (save.party.length - 1) / 2) * 96, 420, 1.15, 'fierce'));
      const held = boons.map(b => BOONS.find(x => x.id === b)?.name).filter(Boolean);
      if (held.length) {
        paragraph(ctx, `Blessings: ${held.join(', ')}`, 100, 448, 600, { size: 13, weight: 500, color: INK.paperDim });
      }
      text(ctx, 'Falling ends the climb and banks your coins.', 400, 546, { size: 13, weight: 500, align: 'center', color: INK.paperDim });
    }
    this.drawButtons(ctx);
  }
}

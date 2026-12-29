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
        x: 88 + i * 214,
        y: 300,
        w: 196,
        h: 134,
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
      { id: 'climb', x: 280, y: 470, w: 240, h: 54, label: isPuzzleFloor(save.tower.floor) ? 'Enter the room' : 'Climb', tone: 'light', run: () => climb(this.host) },
      { id: 'back', x: 658, y: 548, w: 128, h: 42, label: 'Town', run: () => this.host.go(new TownScreen(this.host)) },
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
    text(ctx, save.stats.towerBest ? `Best: floor ${save.stats.towerBest}` : 'No floor lit yet.', 400, 250, { size: 21, weight: 500, align: 'center', color: INK.paperDim });

    if (this.owed) {
      text(ctx, 'Choose a blessing', 400, 286, { size: 24, align: 'center' });
      for (const button of this.buttons()) {
        const boon = BOONS.find(b => `boon:${b.id}` === button.id)!;
        const hot = this.isHot(button);
        if (hot) glow(ctx, button.x + 98, button.y + 66, 140, INK.lamp, 0.35);
        tag(ctx, button.x, button.y, button.w, button.h, hot ? 'lit' : 'dark');
        text(ctx, boon.name, button.x + 98, button.y + 36, { size: 21, align: 'center', color: INK.lampHot });
        paragraph(ctx, boon.text, button.x + 14, button.y + 70, 172, { size: 20, leading: 25, weight: 500 });
      }
    } else {
      save.party.forEach((id, i) => drawFigure(ctx, id, 400 + (i - (save.party.length - 1) / 2) * 110, 438, 1, 'fierce', { breath: Math.sin(this.host.clock * 2 + i) }));
      if (boons.length) {
        text(ctx, boons.length === 1 ? '1 blessing' : `${boons.length} blessings`, 24, 576, { size: 20, weight: 500, color: INK.paperDim });
      }
      text(ctx, 'A fall ends the climb.', 400, 556, { size: 20, weight: 500, align: 'center', color: INK.paperDim });
    }
    this.drawButtons(ctx);
  }
}

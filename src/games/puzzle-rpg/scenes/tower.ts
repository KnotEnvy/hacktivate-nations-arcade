// The Night Stair: the endless climb after the story.

import { BOONS, boonChoices, boonOwed, isPuzzleFloor } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { brush, darkness, glow, INK, paper, paragraph, tag, text, still, type Ctx } from '../render/paint';
import { Screen, type Button, type Host } from './common';
import { climb } from './open';
import { TownScreen } from './town';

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
    const { save, tall } = this.host;
    if (this.owed) {
      return boonChoices(save, save.tower.floor).map((boon, i) => ({
        id: `boon:${boon.id}`,
        ...(tall ? { x: 40, y: 410 + i * 230, w: 720, h: 210 } : { x: 88 + i * 214, y: 300, w: 196, h: 134 }),
        bare: true,
        run: () => {
          save.tower.boons.push(boon.id);
          this.host.sounds.play('lamp');
          this.host.persist();
          this.focus('climb');
        },
      }));
    }
    const up = tall ? { x: 150, y: tall - 300, w: 500, h: 140 } : { x: 280, y: 470, w: 240, h: 54 };
    const back = tall ? { x: 200, y: tall - 144, w: 400, h: 128 } : { x: 658, y: 548, w: 128, h: 42 };
    return [
      { id: 'climb', ...up, label: isPuzzleFloor(save.tower.floor) ? 'Enter the room' : 'Climb', tone: 'light', run: () => climb(this.host) },
      { id: 'back', ...back, label: 'Town', run: () => this.host.go(new TownScreen(this.host)) },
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
    const { save, clock, tall } = this.host;
    const { floor, boons } = save.tower;
    const height = tall ?? 600;
    still(ctx, 'tower', g => {
      g.drawImage(paper('tower', '#131026', 71, height), 0, 0, 800, height);
      // Steps climbing out of sight.
      const rise = tall ? Math.round(height / 17) : 36;
      for (let i = 0; i < 16; i++) {
        const y = height - 10 - i * rise;
        const half = 300 - i * 15;
        brush(g, [[400 - half, y], [400 + half, y + (i % 2 ? 4 : -3)]], 9 - i * 0.4, `rgba(154,130,200,${0.34 - i * 0.017})`, i + 5, 1);
      }
      darkness(g, 0, 0, 800, height, 0.45, [
        { x: 400, y: 190, r: 300 },
        { x: 400, y: tall ? tall - 420 : 430, r: tall ? 420 : 280 },
      ]);
    }, height);
    const page = tall
      ? { lamp: 110, name: [214, 42], floor: [284, 54], best: [334, 30], ask: [386, 36], party: [tall - 420, 1.5, 150], last: [tall - 330, 30] }
      : { lamp: 88, name: [168, 26], floor: [214, 34], best: [250, 21], ask: [286, 24], party: [438, 1, 110], last: [556, 20] };
    glow(ctx, 400, page.lamp + 4, (tall ? 180 : 130) + Math.sin(clock * 4) * 5, INK.lamp, 0.55);
    paperLantern(ctx, 400, page.lamp, tall ? 32 : 22);
    text(ctx, 'The Night Stair', 400, page.name[0], { size: page.name[1], align: 'center' });
    text(ctx, `Floor ${floor}`, 400, page.floor[0], { size: page.floor[1], mono: true, align: 'center', color: INK.lampHot });
    text(ctx, save.stats.towerBest ? `Best: floor ${save.stats.towerBest}` : 'No floor lit yet.', 400, page.best[0], { size: page.best[1], weight: 500, align: 'center', color: INK.paperDim });

    if (this.owed) {
      text(ctx, 'Choose a blessing', 400, page.ask[0], { size: page.ask[1], align: 'center' });
      for (const button of this.buttons()) {
        const boon = BOONS.find(b => `boon:${b.id}` === button.id)!;
        const hot = this.isHot(button);
        const mid = button.x + button.w / 2;
        if (hot) glow(ctx, mid, button.y + button.h / 2, tall ? 300 : 140, INK.lamp, 0.35);
        tag(ctx, button.x, button.y, button.w, button.h, hot ? 'lit' : 'dark');
        text(ctx, boon.name, mid, button.y + (tall ? 62 : 36), { size: tall ? 38 : 21, align: 'center', color: INK.lampHot });
        paragraph(ctx, boon.text, button.x + (tall ? 30 : 14), button.y + (tall ? 118 : 70), button.w - (tall ? 56 : 24), { size: tall ? 32 : 20, leading: tall ? 42 : 25, weight: 500 });
      }
    } else {
      const [feet, scale, gap] = page.party;
      save.party.forEach((id, i) => drawFigure(ctx, id, 400 + (i - (save.party.length - 1) / 2) * gap, feet, scale, 'fierce', { breath: Math.sin(this.host.clock * 2 + i) }));
      if (boons.length) {
        const blessed = boons.length === 1 ? '1 blessing' : `${boons.length} blessings`;
        text(ctx, blessed, tall ? 400 : 24, tall ? tall - 376 : 576, { size: tall ? 30 : 20, weight: 500, align: tall ? 'center' : 'left', color: INK.paperDim });
      }
      text(ctx, 'A fall ends the climb.', 400, page.last[0], { size: page.last[1], weight: 500, align: 'center', color: INK.paperDim });
    }
    this.drawButtons(ctx);
  }
}

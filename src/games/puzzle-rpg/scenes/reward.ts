// What a victory or a find gave you, on one paper slip.

import { BRUSHES, CHARMS } from '../content/gear';
import type { Reward } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { darkness, glow, INK, paper, tag, text, still, type Ctx } from '../render/paint';
import { Screen, type Button, type Host } from './common';

export interface RewardLine {
  value: string;
  color: string;
}

export function rewardLines(reward: Reward): RewardLine[] {
  const lines: RewardLine[] = [];
  if (reward.xp) lines.push({ value: `${reward.xp} experience`, color: INK.paper });
  if (reward.oil) lines.push({ value: `${reward.oil} lamp oil`, color: INK.coin });
  if (reward.charm) lines.push({ value: `Charm: ${CHARMS[reward.charm].name}`, color: INK.good });
  if (reward.brush) lines.push({ value: `Brush: ${BRUSHES[reward.brush].name}`, color: INK.good });
  if (reward.levelled) lines.push({ value: `Level ${reward.levelled}!`, color: INK.lampHot });
  return lines;
}

export class RewardScreen extends Screen {
  constructor(
    host: Host,
    private readonly title: string,
    private readonly lines: RewardLine[],
    private readonly next: () => Screen
  ) {
    super(host);
  }

  buttons(): Button[] {
    return [{ id: 'on', x: 320, y: 496, w: 160, h: 46, label: 'Onward', tone: 'light', run: () => this.host.go(this.next()) }];
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age > 0.25) this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock } = this.host;
    still(ctx, 'reward', g => {
      g.drawImage(paper('reward', '#17131f', 67), 0, 0, 800, 600);
      darkness(g, 0, 0, 800, 600, 0.45, [{ x: 400, y: 250, r: 360 }]);
    });
    glow(ctx, 400, 96, 150 + Math.sin(clock * 5) * 6, INK.lamp, 0.5);
    paperLantern(ctx, 400, 92, 24);
    tag(ctx, 150, 152, 500, 66 + this.lines.length * 32, 'dark');
    text(ctx, this.title, 400, 192, { size: 28, align: 'center' });
    this.lines.forEach((line, i) => {
      const shown = this.age > 0.12 + i * 0.16;
      if (shown) text(ctx, line.value, 400, 232 + i * 32, { size: 22, align: 'center', color: line.color });
    });
    save.party.forEach((id, i) => {
      const x = 400 + (i - (save.party.length - 1) / 2) * 90;
      const hop = Math.max(0, Math.sin(this.age * 6 - i * 0.9)) * (this.age < 2 ? 9 : 0);
      drawFigure(ctx, id, x, 478 - hop, 0.72, 'glad', { pose: this.age < 2.4 ? 'win' : 'idle' });
    });
    this.drawButtons(ctx);
  }
}

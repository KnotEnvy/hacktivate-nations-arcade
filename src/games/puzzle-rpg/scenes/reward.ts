// What a victory or a find gave you, on one paper slip.

import { getPlayerSettings } from '@/lib/playerSettings';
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
    const { tall } = this.host;
    const on = tall ? { x: 200, y: tall - 180, w: 400, h: 140 } : { x: 320, y: 496, w: 160, h: 46 };
    return [{ id: 'on', ...on, label: 'Onward', tone: 'light', run: () => this.host.go(this.next()) }];
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age > 0.25) this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock, tall } = this.host;
    const height = tall ?? 600;
    still(ctx, 'reward', g => {
      g.drawImage(paper('reward', '#17131f', 67, height), 0, 0, 800, height);
      darkness(g, 0, 0, 800, height, 0.45, [{ x: 400, y: height * 0.42, r: tall ? 520 : 360 }]);
    }, height);
    // The lantern, the slip of winnings and the party, top to bottom.
    const page = tall
      ? {
          lamp: { y: Math.round(tall * 0.12), r: 40 },
          slip: { x: 40, y: Math.round(tall * 0.24), w: 720, row: 52, head: 104, title: 42, size: 34 },
          party: { y: tall - 290, gap: 150, scale: 1.2 },
        }
      : { lamp: { y: 92, r: 24 }, slip: { x: 150, y: 152, w: 500, row: 32, head: 66, title: 28, size: 22 }, party: { y: 478, gap: 90, scale: 0.72 } };
    const { lamp, slip, party } = page;
    glow(ctx, 400, lamp.y + 4, lamp.r * 6.25 + Math.sin(clock * 5) * 6, INK.lamp, 0.5);
    paperLantern(ctx, 400, lamp.y, lamp.r);
    tag(ctx, slip.x, slip.y, slip.w, slip.head + this.lines.length * slip.row, 'dark');
    text(ctx, this.title, 400, slip.y + (tall ? 62 : 40), { size: slip.title, align: 'center', maxWidth: slip.w - 24 });
    this.lines.forEach((line, i) => {
      const shown = this.age > 0.12 + i * 0.16;
      if (shown) text(ctx, line.value, 400, slip.y + (tall ? 124 : 80) + i * slip.row, { size: slip.size, align: 'center', color: line.color });
    });
    save.party.forEach((id, i) => {
      const x = 400 + (i - (save.party.length - 1) / 2) * party.gap;
      const calm = getPlayerSettings().reducedMotion;
      const hop = Math.max(0, Math.sin(this.age * 6 - i * 0.9)) * (this.age < 2 && !calm ? 9 : 0);
      drawFigure(ctx, id, x, party.y - hop, party.scale, 'glad', { pose: this.age < 2.4 ? 'win' : 'idle' });
    });
    this.drawButtons(ctx);
  }
}

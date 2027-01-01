// What a victory or a find gave you, on one paper slip.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BRUSHES, CHARMS } from '../content/gear';
import type { Reward } from '../progress/campaign';
import { drawFigure, paperLantern } from '../render/heroes';
import { circle, darkness, glow, INK, paper, stampScale, tag, text, still, type Ctx } from '../render/paint';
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
    const feet = tall ? tall - 290 : 478;
    still(ctx, 'reward', g => {
      g.drawImage(paper('reward', '#17131f', 67, height), 0, 0, 800, height);
      // The party stands in its own lamplight, not at the dark edge of the lantern's.
      darkness(g, 0, 0, 800, height, 0.45, [
        { x: 400, y: height * 0.42, r: tall ? 520 : 360 },
        { x: 400, y: feet - (tall ? 90 : 50), r: tall ? 420 : 250 },
      ]);
      g.save();
      g.translate(400, feet);
      g.scale(1, 0.26);
      glow(g, 0, 0, tall ? 330 : 210, '#ff9d45', 0.6);
      g.restore();
    }, height);
    // The lantern, the slip of winnings and the party, top to bottom.
    const page = tall
      ? {
          lamp: { y: Math.round(tall * 0.12), r: 40 },
          slip: { x: 40, y: Math.round(tall * 0.24), w: 720, row: 52, head: 104, title: 42, size: 34 },
          party: { y: tall - 290, gap: 150, scale: 1.2 },
        }
      : { lamp: { y: 92, r: 24 }, slip: { x: 150, y: 152, w: 500, row: 32, head: 66, title: 28, size: 22 }, party: { y: 478, gap: 100, scale: 0.86 } };
    const { lamp, slip, party } = page;
    glow(ctx, 400, lamp.y + 4, lamp.r * 6.25 + Math.sin(clock * 5) * 6, INK.lamp, 0.5);
    paperLantern(ctx, 400, lamp.y, lamp.r);
    tag(ctx, slip.x, slip.y, slip.w, slip.head + this.lines.length * slip.row, 'dark');
    text(ctx, this.title, 400, slip.y + (tall ? 62 : 40), { size: Math.round(slip.title * stampScale(this.age)), align: 'center', color: INK.lampHot, weight: 800, maxWidth: slip.w - 24 });
    this.lines.forEach((line, i) => {
      // Each line is stamped down in its turn.
      const since = this.age - (0.12 + i * 0.16);
      if (since > 0) text(ctx, line.value, 400, slip.y + (tall ? 124 : 80) + i * slip.row, { size: Math.round(slip.size * stampScale(since)), align: 'center', color: line.color });
    });
    // Sparks climbing from the party's lanterns; on a still page they hang.
    const k = tall ? 1.7 : 1;
    for (let i = 0; i < 12; i++) {
      const climb = (clock * 34 + i * 41) % 260;
      const x = 400 + Math.sin(i * 12.9) * 190 * k + Math.sin(clock * 1.3 + i) * 8;
      ctx.globalAlpha = 0.75 * (1 - climb / 260);
      circle(ctx, x, feet - 30 * k - climb * k, (1.4 + (i % 3) * 0.7) * k, i % 4 ? INK.lamp : INK.lampHot);
    }
    ctx.globalAlpha = 1;
    save.party.forEach((id, i) => {
      const x = 400 + (i - (save.party.length - 1) / 2) * party.gap;
      const calm = getPlayerSettings().reducedMotion;
      const hop = Math.max(0, Math.sin(this.age * 6 - i * 0.9)) * (this.age < 2 && !calm ? 9 : 0);
      drawFigure(ctx, id, x, party.y - hop, party.scale, 'glad', { pose: this.age < 2.4 ? 'win' : 'idle' });
    });
    this.drawButtons(ctx);
  }
}

// The score card: what was earned, how close the next medal was, and the
// quickest way back onto the range.

import { BOOTHS, ALL_DRILLS } from '../content/booths';
import type { DrillDef } from '../content/streams';
import type { ShowResult } from '../core/show';
import {
  board,
  BRASS_HI,
  CREAM_DIM,
  formatScore,
  formatTime,
  GOOD,
  medal,
  MEDAL_NAMES,
  text,
  ticket,
  wrapped,
  INK,
  rrect,
  type Ctx,
} from '../render/kit';
import { rays } from '../render/moments';
import { drillOpen, medalScores, type Award } from '../state/progress';
import { RELOAD_KEYS, type Frame } from './controls';
import type { Host, Screen, ShowRequest } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack, drawTallMenuBack } from './scenery';

/** Presses this soon after the card appears were meant for the range. */
const SETTLE = 0.6;
const STAMP_AT = 0.35;

/** The drill after this one, if it can be played. */
export function nextDrill(host: Host, def: DrillDef): DrillDef | null {
  const i = ALL_DRILLS.findIndex(d => d.id === def.id);
  const next = ALL_DRILLS[i + 1];
  return next && drillOpen(host.save, next) ? next : null;
}

const TIPS = {
  time: 'Far targets count the same, and pay more.',
  shells: 'Every miss costs a shell. Settle, then fire.',
  strikes: 'Anything with a white cross must be spared.',
} as const;

export class ResultsScreen implements Screen {
  readonly name = 'results' as const;
  private readonly menu = new Menu();
  private age = 0;
  private stamped = false;
  private builtFor: number;

  constructor(
    private readonly host: Host,
    readonly result: ShowResult,
    readonly award: Award,
    private readonly request: ShowRequest
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    this.builtFor = host.height;
    this.menu.set(this.buttons(), 'again');
  }

  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.menu.set(this.buttons());
  }

  private buttons(): Widget[] {
    const { host, request, result } = this;
    const H = host.height;
    const tall = H > 600;
    const next = result.def && nextDrill(host, result.def);
    const out: Widget[] = [
      {
        id: 'back',
        ...(tall
          ? { x: 20, y: H - 184, w: next ? 372 : 760, h: 160 }
          : { x: 20, y: 508, w: 176, h: 72 }),
        press: () => this.back(),
      },
      {
        id: 'again',
        ...(tall
          ? { x: 20, y: H - 376, w: 760, h: 176 }
          : { x: 260, y: 502, w: 280, h: 84 }),
        press: () => host.play(request),
      },
    ];
    if (next) {
      out.push({
        id: 'next',
        ...(tall
          ? { x: 408, y: H - 184, w: 372, h: 160 }
          : { x: 604, y: 508, w: 176, h: 72 }),
        press: () => host.toIntro({ mode: 'drill', def: next }),
      });
    }
    return out;
  }

  private back(): void {
    const { def } = this.result;
    if (def) this.host.toBooth(def.booth, def.id);
    else this.host.toMap(this.result.mode);
  }

  update(dt: number, frame: Frame): void {
    this.sync();
    this.age += dt;
    if (!this.stamped && this.age >= STAMP_AT) {
      this.stamped = true;
      const tier = this.medalShown;
      if (tier > 0) {
        this.host.audio.play('stamp');
        this.host.audio.fanfare(tier, this.host.audioNow() ?? 0);
      }
      if (this.award.opened) this.host.audio.play('cheer', { volume: 0.7 });
    }
    if (this.age < SETTLE) return;
    if (RELOAD_KEYS.some(k => frame.pressed.has(k))) {
      this.host.play(this.request);
      return;
    }
    if (this.menu.update(frame)) this.back();
  }

  private get medalShown(): number {
    if (this.result.mode === 'drill') return this.award.medal;
    return this.result.mode === 'daily' && this.result.summary.won ? 3 : 0;
  }

  private get title(): string {
    return (
      this.result.def?.name ??
      (this.result.mode === 'daily' ? 'Daily Gauntlet' : 'Midnight Run')
    );
  }

  private get verdict(): string {
    const { result } = this;
    const { summary } = result;
    if (result.mode === 'endless') {
      return `${result.wave} ${result.wave === 1 ? 'wave' : 'waves'} cleared`;
    }
    if (result.mode === 'daily') return `${result.cleared} of 3 drills cleared`;
    if (summary.won) return 'Cleared';
    return summary.reason === 'time'
      ? 'Out of time'
      : summary.reason === 'shells'
        ? 'Out of shells'
        : 'Three decoys';
  }

  private backdrop(ctx: Ctx, height: number): void {
    const { host, result } = this;
    const scene = {
      booth: result.def?.booth ?? 0,
      time: host.time,
      still: host.still,
      excite: result.summary.won && this.age < 3 ? 1 : 0,
    };
    if (height > 600) drawTallMenuBack(ctx, scene, height);
    else drawMenuBack(ctx, scene);
  }

  render(ctx: Ctx): void {
    const { host, result } = this;
    const { summary } = result;
    this.sync();
    this.backdrop(ctx, host.height);
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    board(ctx, 74, 88, 652, 396);
    text(ctx, this.title, 400, 124, {
      size: 36,
      display: true,
      maxWidth: 600,
    });
    text(ctx, this.verdict, 400, 162, {
      size: 25,
      color: summary.won ? GOOD : '#ff8a90',
    });

    this.drawMedal(ctx);
    this.drawRows(ctx);
    this.drawFooter(ctx);
    this.drawButtons(ctx, false);
  }

  private drawButtons(ctx: Ctx, tall: boolean): void {
    const { host, result } = this;
    const buttons = host.over ? [] : this.menu.widgets;
    for (const widget of buttons) {
      const focused = this.menu.isFocused(widget.id);
      const again = widget.id === 'again';
      drawButton(
        ctx,
        widget,
        again
          ? 'Again'
          : widget.id === 'next'
            ? 'Next'
            : result.def
              ? 'Booth'
              : 'Midway',
        focused,
        {
          size: again ? (tall ? 72 : 34) : tall ? 46 : 25,
          primary: again,
          note: again && host.kind === 'keys' ? 'or press R' : undefined,
          noteSize: tall ? 30 : 20,
        }
      );
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  private renderTall(ctx: Ctx): void {
    const { host, result, award } = this;
    const { summary } = result;
    const bottom = host.height - 396;
    const spread = Math.min(1.3, (bottom - 20) / 784);
    const at = (y: number) => 20 + Math.round(y * spread);
    board(ctx, 20, 20, 760, bottom - 20, { radius: 24 });
    text(ctx, this.title, 400, at(58), {
      size: 58,
      display: true,
      maxWidth: 710,
    });
    text(ctx, this.verdict, 400, at(118), {
      size: 40,
      color: summary.won ? GOOD : '#ff8a90',
    });

    if (this.hasMedal) {
      const tier = this.medalShown;
      const y = at(252);
      if (this.age >= STAMP_AT) {
        if (tier > 0) rays(ctx, 400, y, 190, host.time);
        medal(ctx, 400, y, 84 * this.slam, tier);
        text(ctx, tier ? MEDAL_NAMES[tier] : 'No medal', 400, at(372), {
          size: 48,
          display: true,
          color: tier ? BRASS_HI : CREAM_DIM,
          outline: true,
        });
      }
    } else if (result.mode === 'endless') {
      text(ctx, `${result.wave}`, 400, at(262), {
        size: 180,
        display: true,
        color: BRASS_HI,
      });
    }

    this.rows().forEach(([label, value], i) => {
      const y = at(436 + i * 48);
      text(ctx, label, 60, y, {
        size: 32,
        align: 'left',
        color: CREAM_DIM,
        maxWidth: 450,
      });
      text(ctx, value, 740, y, { size: 38, align: 'right', display: true });
    });
    ctx.fillStyle = 'rgba(246, 231, 200, 0.3)';
    ctx.fillRect(60, at(562), 680, 3);
    text(ctx, 'Score', 60, at(614), { size: 44, align: 'left' });
    text(ctx, formatScore(summary.score * this.counted), 740, at(614), {
      size: 80,
      align: 'right',
      display: true,
      color: BRASS_HI,
      maxWidth: 460,
    });
    if (award.newBest) this.newBest(ctx, 302, at(614), 32);

    wrapped(ctx, this.nextGoal(), 400, at(680), 710, 34, { size: 32 });
    const news =
      award.banked > 0
        ? `+${formatScore(award.banked)} banked`
        : 'Beat your best to bank score';
    text(ctx, news, award.tickets ? 320 : 400, at(724), {
      size: 30,
      color: CREAM_DIM,
      maxWidth: 520,
    });
    if (award.tickets) {
      ticket(ctx, 640, at(724), 56);
      text(ctx, `+${award.tickets}`, 682, at(724) + 1, {
        size: 40,
        display: true,
        align: 'left',
        color: '#ffcf4a',
      });
    }
    if (award.opened) {
      text(ctx, `${award.opened}!`, 400, at(766), {
        size: 36,
        display: true,
        color: GOOD,
        maxWidth: 710,
      });
    }
    this.drawButtons(ctx, true);
  }

  /** A gold tag by the score when it beats every one before. */
  private newBest(ctx: Ctx, x: number, y: number, size: number): void {
    if (this.age < 0.8 && !this.host.still) return;
    const w = size * 5.6;
    const h = size * 1.5;
    ctx.fillStyle = '#ffcf4a';
    rrect(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    text(ctx, 'NEW BEST', x, y + 1, {
      size,
      display: true,
      color: INK,
      maxWidth: w - 16,
    });
  }

  /** The medal comes down like a stamp. */
  private get slam(): number {
    return this.host.still
      ? 1
      : 1 + Math.max(0, 0.18 - (this.age - STAMP_AT)) * 6;
  }

  /** The total counts up as the card settles. */
  private get counted(): number {
    return this.host.still ? 1 : Math.min(1, this.age / 0.8);
  }

  /** Only a drill, or a gauntlet cleared, has a medal to show. */
  private get hasMedal(): boolean {
    return this.result.mode === 'drill' || this.medalShown > 0;
  }

  private drawMedal(ctx: Ctx): void {
    if (!this.hasMedal) return;
    const tier = this.medalShown;
    const x = 184;
    const y = 270;
    if (this.age < STAMP_AT) return;
    if (tier > 0) rays(ctx, x, y, 106, this.host.time);
    medal(ctx, x, y, 60 * this.slam, tier);
    text(ctx, tier ? MEDAL_NAMES[tier] : 'No medal', x, y + 86, {
      size: 26,
      display: true,
      color: tier ? BRASS_HI : CREAM_DIM,
    });
  }

  private rows(): Array<[string, string]> {
    const { result, award, host } = this;
    const { summary, def } = result;
    const accuracy = `${Math.round(summary.accuracy * 100)}%`;
    if (result.mode === 'endless') {
      return [
        ['Best run', `${host.save.endless.wave} waves`],
        ['Accuracy', accuracy],
        ['Best combo', `${summary.bestCombo}`],
      ];
    }
    if (result.mode === 'daily') {
      return [
        ["Today's best", formatScore(host.save.daily.best)],
        ['Accuracy', accuracy],
        ['Best combo', `${summary.bestCombo}`],
      ];
    }
    if (!summary.won) {
      return [
        ['Hit score', formatScore(summary.hitScore)],
        ['Accuracy', accuracy],
        [
          'Your best',
          award.previousBest ? formatScore(award.previousBest) : 'none yet',
        ],
      ];
    }
    return [
      ['Hit score', formatScore(summary.hitScore)],
      [
        `Time ${formatTime(summary.time)}, par ${formatTime(def?.par ?? 0)}`,
        `+${formatScore(summary.timeBonus)}`,
      ],
      [`Accuracy ${accuracy}`, `+${formatScore(summary.accuracyBonus)}`],
    ];
  }

  private drawRows(ctx: Ctx): void {
    // Without a medal beside them the figures take the middle of the card.
    const left = this.hasMedal ? 296 : 204;
    const right = this.hasMedal ? 688 : 596;
    let y = 204;
    for (const [label, value] of this.rows()) {
      text(ctx, label, left, y, { size: 22, align: 'left', color: CREAM_DIM });
      text(ctx, value, right, y, { size: 24, align: 'right', display: true });
      y += 36;
    }
    ctx.fillStyle = 'rgba(246, 231, 200, 0.3)';
    ctx.fillRect(left, y - 14, right - left, 2);
    text(ctx, 'Score', left, y + 14, { size: 26, align: 'left' });
    text(
      ctx,
      formatScore(this.result.summary.score * this.counted),
      right,
      y + 14,
      { size: 40, align: 'right', display: true, color: BRASS_HI }
    );
    if (this.award.newBest) this.newBest(ctx, left + 138, y + 14, 19);
  }

  private nextGoal(): string {
    const { result, award, host } = this;
    const { summary, def } = result;
    if (result.mode === 'endless') {
      return award.newBest
        ? 'Your deepest run yet!'
        : `Best ${formatScore(host.save.endless.score)}`;
    }
    if (result.mode === 'daily') {
      return summary.won
        ? 'Gauntlet done. Back tomorrow for a new one.'
        : 'Clear all three for the daily tickets.';
    }
    if (!summary.won) return TIPS[summary.reason ?? 'time'];
    const [silver, gold] = medalScores(def!.id, summary.kind);
    if (summary.score >= gold) {
      const boss = BOOTHS[def!.booth].drills.every(
        d => (host.save.drills[d.id]?.medal ?? 0) === 3
      );
      return boss
        ? 'Every medal in this booth is gold!'
        : 'Gold. Nothing left to prove here.';
    }
    if (summary.score >= silver) {
      return `Gold at ${formatScore(gold)}: ${formatScore(gold - summary.score)} short`;
    }
    return `Silver at ${formatScore(silver)}: ${formatScore(silver - summary.score)} short`;
  }

  private drawFooter(ctx: Ctx): void {
    const { award } = this;
    text(ctx, this.nextGoal(), 400, 382, { size: 23, maxWidth: 610 });

    const news: string[] = [];
    if (award.newBest) news.push('New best');
    const total = formatScore(this.host.banked);
    if (award.banked > 0) {
      news.push(`+${formatScore(award.banked)} banked, ${total} in all`);
    } else {
      news.push('Beat your best to bank score');
      if (this.host.banked > 0) news.push(`${total} banked`);
    }
    text(ctx, news.join('  ·  '), award.tickets ? 340 : 400, 420, {
      size: 21,
      color: CREAM_DIM,
      maxWidth: 440,
    });
    if (award.tickets) {
      ticket(ctx, 610, 420, 38);
      text(ctx, `+${award.tickets}`, 660, 421, {
        size: 28,
        display: true,
        color: '#ffcf4a',
      });
    }
    if (award.opened) {
      text(ctx, `${award.opened}!`, 400, 458, {
        size: 27,
        display: true,
        color: GOOD,
        maxWidth: 600,
      });
    }
  }
}

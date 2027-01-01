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
  type Ctx,
} from '../render/kit';
import { drillOpen, medalScores, type Award } from '../state/progress';
import { RELOAD_KEYS, type Frame } from './controls';
import type { Host, Screen, ShowRequest } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack } from './scenery';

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

  constructor(
    private readonly host: Host,
    readonly result: ShowResult,
    readonly award: Award,
    private readonly request: ShowRequest
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    this.menu.set(this.buttons(), 'again');
  }

  private buttons(): Widget[] {
    const { host, request, result } = this;
    const out: Widget[] = [
      {
        id: 'back',
        x: 20,
        y: 508,
        w: 176,
        h: 72,
        press: () => this.back(),
      },
      {
        id: 'again',
        x: 260,
        y: 502,
        w: 280,
        h: 84,
        press: () => host.play(request),
      },
    ];
    const next = result.def && nextDrill(host, result.def);
    if (next) {
      out.push({
        id: 'next',
        x: 604,
        y: 508,
        w: 176,
        h: 72,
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

  render(ctx: Ctx): void {
    const { host, result } = this;
    const { summary, def } = result;
    drawMenuBack(ctx, {
      booth: def?.booth ?? 0,
      time: host.time,
      still: host.still,
      excite: summary.won && this.age < 3 ? 1 : 0,
    });
    board(ctx, 74, 88, 652, 396);

    const title =
      def?.name ??
      (result.mode === 'daily' ? 'Daily Gauntlet' : 'Midnight Run');
    text(ctx, title, 400, 124, { size: 36, display: true, maxWidth: 600 });
    const verdict =
      result.mode === 'endless'
        ? `${result.wave} ${result.wave === 1 ? 'wave' : 'waves'} cleared`
        : result.mode === 'daily'
          ? `${result.cleared} of 3 drills cleared`
          : summary.won
            ? 'Cleared'
            : summary.reason === 'time'
              ? 'Out of time'
              : summary.reason === 'shells'
                ? 'Out of shells'
                : 'Three decoys';
    text(ctx, verdict, 400, 162, {
      size: 25,
      color: summary.won ? GOOD : '#ff8a90',
    });

    this.drawMedal(ctx);
    this.drawRows(ctx);
    this.drawFooter(ctx);

    const buttons = host.over ? [] : this.menu.widgets;
    for (const widget of buttons) {
      const focused = this.menu.isFocused(widget.id);
      drawButton(
        ctx,
        widget,
        widget.id === 'again'
          ? 'Again'
          : widget.id === 'next'
            ? 'Next'
            : def
              ? 'Booth'
              : 'Midway',
        focused,
        {
          size: widget.id === 'again' ? 34 : 25,
          primary: widget.id === 'again',
          note:
            widget.id === 'again' && host.kind === 'keys'
              ? 'or press R'
              : undefined,
        }
      );
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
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
    const slam = this.host.still
      ? 1
      : 1 + Math.max(0, 0.18 - (this.age - STAMP_AT)) * 6;
    medal(ctx, x, y, 60 * slam, tier);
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
    // The total counts up as the card settles.
    const shown = this.host.still ? 1 : Math.min(1, this.age / 0.8);
    text(ctx, 'Score', left, y + 14, { size: 26, align: 'left' });
    text(ctx, formatScore(this.result.summary.score * shown), right, y + 14, {
      size: 40,
      align: 'right',
      display: true,
      color: BRASS_HI,
    });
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

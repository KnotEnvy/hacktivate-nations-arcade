// The card before a show: what it asks, what the medals need, what you carry.

import { rifleById } from '../content/rifles';
import { dailyPlan } from '../content/gauntlet';
import { difficultyById } from '../content/rules';
import {
  board,
  BRASS_HI,
  CREAM,
  CREAM_DIM,
  formatScore,
  formatTime,
  GOOD,
  medal,
  text,
  ticket,
  type Ctx,
} from '../render/kit';
import { DAILY_TICKETS, ENDLESS_SHARE, medalScores } from '../state/progress';
import type { Frame } from './controls';
import type { Host, Screen, ShowRequest } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack } from './scenery';

export class IntroScreen implements Screen {
  readonly name = 'intro' as const;
  readonly menu = new Menu();

  constructor(
    private readonly host: Host,
    readonly request: ShowRequest,
    focus = 'start'
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    this.menu.set(this.build(), focus);
  }

  private build(): Widget[] {
    const { host, request } = this;
    return [
      { id: 'back', x: 20, y: 508, w: 176, h: 72, press: () => this.back() },
      {
        id: 'start',
        x: 260,
        y: 502,
        w: 280,
        h: 84,
        press: () => host.play(request),
      },
      {
        id: 'bench',
        x: 604,
        y: 508,
        w: 176,
        h: 72,
        press: () => host.toBench(() => host.toIntro(request)),
      },
    ];
  }

  private back(): void {
    const { request } = this;
    if (request.mode === 'drill') {
      this.host.toBooth(request.def.booth, request.def.id);
    } else this.host.toMap(request.mode);
  }

  update(_dt: number, frame: Frame): void {
    if (this.menu.update(frame)) this.back();
  }

  render(ctx: Ctx): void {
    const { host, request } = this;
    drawMenuBack(ctx, {
      booth: request.mode === 'drill' ? request.def.booth : 0,
      night: host.night,
      time: host.time,
      still: host.still,
      excite: 0,
    });
    board(ctx, 74, 92, 652, 388);

    if (request.mode === 'drill') this.drill(ctx);
    else if (request.mode === 'daily') this.daily(ctx);
    else this.endless(ctx);

    const rifle = rifleById(host.save.equipped);
    const difficulty = difficultyById(host.save.difficulty);
    text(ctx, `${rifle.name}  ·  ${difficulty.name}`, 400, 456, {
      size: 21,
      color: CREAM_DIM,
      maxWidth: 600,
    });

    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      drawButton(
        ctx,
        widget,
        widget.id === 'start'
          ? 'Start'
          : widget.id === 'back'
            ? 'Back'
            : 'Bench',
        focused,
        {
          size: widget.id === 'start' ? 34 : 25,
          primary: widget.id === 'start',
        }
      );
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  private heading(ctx: Ctx, title: string, line: string): void {
    text(ctx, title, 400, 136, {
      size: 40,
      display: true,
      color: BRASS_HI,
      maxWidth: 610,
    });
    text(ctx, line, 400, 180, { size: 25, maxWidth: 610 });
  }

  private drill(ctx: Ctx): void {
    const { host, request } = this;
    if (request.mode !== 'drill') return;
    const def = request.def;
    this.heading(ctx, def.name, def.blurb);

    const record = host.save.drills[def.id];
    const kind = host.kind;
    const [silver, gold] = medalScores(def.id, kind);
    const rows: Array<[number, string]> = [
      [
        1,
        def.boss
          ? 'Break it'
          : `${def.goal} ${def.banksOnly ? 'banks' : 'hits'}`,
      ],
      [2, formatScore(silver)],
      [3, formatScore(gold)],
    ];
    rows.forEach(([tier, value], i) => {
      const x = 200 + i * 200;
      medal(ctx, x, 244, 30, tier);
      text(ctx, value, x, 298, { size: 27, display: true, maxWidth: 180 });
      if ((record?.medal ?? 0) >= tier) {
        text(ctx, 'earned', x, 326, { size: 21, color: GOOD });
      }
    });

    text(
      ctx,
      `Par ${formatTime(def.par)}  ·  Limit ${formatTime(def.limit)}  ·  ${def.shells} shells`,
      400,
      368,
      { size: 23, maxWidth: 610 }
    );
    text(
      ctx,
      record?.best
        ? `Your best ${formatScore(record.best)}`
        : 'Fast, clean and central scores highest',
      400,
      410,
      { size: 22, color: record?.best ? CREAM : CREAM_DIM, maxWidth: 610 }
    );
  }

  private daily(ctx: Ctx): void {
    const { host } = this;
    const plan = dailyPlan(host.today());
    this.heading(ctx, 'Daily Gauntlet', `Three drills. Today: ${plan.twist}.`);
    plan.drills.forEach((d, i) => {
      text(ctx, `${i + 1}.  ${d.name}`, 400, 232 + i * 42, {
        size: 28,
        display: true,
      });
    });
    const today = host.save.daily.date === plan.date;
    if (today && host.save.daily.cleared) {
      text(ctx, "Today's tickets are yours", 400, 374, {
        size: 23,
        color: GOOD,
      });
    } else {
      text(ctx, 'Clear all three for', 366, 374, { size: 23 });
      ticket(ctx, 498, 374, 36);
      text(ctx, `${DAILY_TICKETS}`, 540, 375, {
        size: 26,
        display: true,
        color: '#ffcf4a',
      });
    }
    text(
      ctx,
      today && host.save.daily.best
        ? `Today's best ${formatScore(host.save.daily.best)}`
        : 'A new set of three every day',
      400,
      414,
      { size: 22, color: CREAM_DIM }
    );
  }

  private endless(ctx: Ctx): void {
    const { save } = this.host;
    this.heading(ctx, 'Midnight Run', 'One clock. Every wave buys more of it.');
    const lines = [
      'A miss costs a second, a decoy four.',
      'Later waves come faster and pay more.',
      `It banks ${Math.round(ENDLESS_SHARE * 100)}% of what you score.`,
    ];
    lines.forEach((l, i) => {
      text(ctx, l, 400, 242 + i * 40, { size: 25, maxWidth: 610 });
    });
    text(
      ctx,
      save.endless.wave
        ? `Best ${save.endless.wave} waves, ${formatScore(save.endless.score)}`
        : 'How late can you stay open?',
      400,
      392,
      { size: 24, color: BRASS_HI }
    );
  }
}

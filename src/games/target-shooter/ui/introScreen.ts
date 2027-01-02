// The card before a show: what it asks, what the medals need, what you carry.

import { rifleById } from '../content/rifles';
import { outline } from './benchScreen';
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
  wrapped,
  type Ctx,
} from '../render/kit';
import { DAILY_TICKETS, ENDLESS_SHARE, medalScores } from '../state/progress';
import type { Frame } from './controls';
import type { Host, Screen, ShowRequest } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack, drawTallMenuBack } from './scenery';

export class IntroScreen implements Screen {
  readonly name = 'intro' as const;
  readonly menu = new Menu();
  private builtFor: number;

  constructor(
    private readonly host: Host,
    readonly request: ShowRequest,
    focus = 'start'
  ) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    this.builtFor = host.height;
    this.menu.set(this.build(), focus);
  }

  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.menu.set(this.build());
  }

  private build(): Widget[] {
    const { host, request } = this;
    const H = host.height;
    const tall = H > 600;
    return [
      {
        id: 'back',
        ...(tall
          ? { x: 20, y: H - 160, w: 372, h: 136 }
          : { x: 20, y: 508, w: 176, h: 72 }),
        press: () => this.back(),
      },
      {
        id: 'start',
        ...(tall
          ? { x: 20, y: H - 356, w: 760, h: 172 }
          : { x: 260, y: 502, w: 280, h: 84 }),
        press: () => host.play(request),
      },
      {
        id: 'bench',
        ...(tall
          ? { x: 408, y: H - 160, w: 372, h: 136 }
          : { x: 604, y: 508, w: 176, h: 72 }),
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
    this.sync();
    if (this.menu.update(frame)) this.back();
  }

  private renderTall(ctx: Ctx): void {
    const { host, request } = this;
    const H = host.height;
    drawTallMenuBack(
      ctx,
      {
        booth: request.mode === 'drill' ? request.def.booth : 0,
        time: host.time,
        still: host.still,
        excite: 0,
      },
      H
    );
    // The card fills what the buttons leave, its contents spread down it.
    const bottom = H - 384;
    const spread = Math.min(1.5, (bottom - 24) / 790);
    const at = (y: number) => 24 + Math.round(y * spread);
    board(ctx, 20, 24, 760, bottom - 24, { radius: 24 });
    if (request.mode === 'drill') this.tallDrill(ctx, at);
    else if (request.mode === 'daily') this.tallDaily(ctx, at);
    else this.tallEndless(ctx, at);

    const rifle = rifleById(host.save.equipped);
    const difficulty = difficultyById(host.save.difficulty);
    outline(ctx, rifle, 180, at(726), 1.5);
    text(ctx, rifle.name, 330, at(708), {
      size: 36,
      display: true,
      align: 'left',
      maxWidth: 440,
    });
    text(ctx, difficulty.name, 330, at(752), {
      size: 30,
      align: 'left',
      color: CREAM_DIM,
    });
    this.buttons(ctx, true);
  }

  private tallHeading(
    ctx: Ctx,
    title: string,
    line: string,
    at: (y: number) => number
  ): void {
    text(ctx, title, 400, at(66), {
      size: 60,
      display: true,
      color: BRASS_HI,
      maxWidth: 710,
    });
    wrapped(ctx, line, 400, at(132), 690, 40, { size: 32 });
  }

  private tallDrill(ctx: Ctx, at: (y: number) => number): void {
    const { host, request } = this;
    if (request.mode !== 'drill') return;
    const def = request.def;
    this.tallHeading(ctx, def.name, def.blurb, at);
    const record = host.save.drills[def.id];
    const [silver, gold] = medalScores(def.id, host.kind);
    const rows: Array<[number, string, string]> = [
      [
        1,
        'Bronze',
        def.boss
          ? 'Break it'
          : `${def.goal} ${def.banksOnly ? 'banks' : 'hits'}`,
      ],
      [2, 'Silver', formatScore(silver)],
      [3, 'Gold', formatScore(gold)],
    ];
    rows.forEach(([tier, name, value], i) => {
      const y = at(262 + i * 104);
      const earned = (record?.medal ?? 0) >= tier;
      medal(ctx, 100, y, 40, tier);
      text(ctx, name, 166, y - (earned ? 18 : 0), {
        size: 38,
        display: true,
        align: 'left',
      });
      if (earned) {
        text(ctx, 'earned', 166, y + 26, {
          size: 30,
          align: 'left',
          color: GOOD,
        });
      }
      text(ctx, value, 736, y, {
        size: 52,
        display: true,
        align: 'right',
        maxWidth: 360,
      });
    });
    text(
      ctx,
      `Par ${formatTime(def.par)}  ·  Limit ${formatTime(def.limit)}  ·  ${def.shells} shells`,
      400,
      at(580),
      { size: 32, maxWidth: 710 }
    );
    text(
      ctx,
      record?.best
        ? `Your best ${formatScore(record.best)}`
        : 'Fast, clean and central scores highest',
      400,
      at(636),
      { size: 32, color: record?.best ? CREAM : CREAM_DIM, maxWidth: 710 }
    );
  }

  private tallDaily(ctx: Ctx, at: (y: number) => number): void {
    const { host } = this;
    const plan = dailyPlan(host.today());
    this.tallHeading(
      ctx,
      'Daily Gauntlet',
      `Three drills. Today: ${plan.twist}.`,
      at
    );
    plan.drills.forEach((d, i) => {
      text(ctx, `${i + 1}.  ${d.name}`, 400, at(272 + i * 82), {
        size: 46,
        display: true,
        maxWidth: 710,
      });
    });
    const today = host.save.daily.date === plan.date;
    if (today && host.save.daily.cleared) {
      text(ctx, "Today's tickets are yours", 400, at(552), {
        size: 36,
        color: GOOD,
      });
    } else {
      text(ctx, 'Clear all three for', 340, at(552), { size: 36 });
      ticket(ctx, 552, at(552), 60);
      text(ctx, `${DAILY_TICKETS}`, 622, at(552) + 1, {
        size: 44,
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
      at(622),
      { size: 32, color: CREAM_DIM }
    );
  }

  private tallEndless(ctx: Ctx, at: (y: number) => number): void {
    const { save } = this.host;
    this.tallHeading(
      ctx,
      'Midnight Run',
      'One clock. Every wave buys more of it.',
      at
    );
    const lines = [
      'A miss costs a second, a decoy four.',
      'Later waves come faster and pay more.',
      `It banks ${Math.round(ENDLESS_SHARE * 100)}% of what you score.`,
    ];
    lines.forEach((l, i) => {
      text(ctx, l, 400, at(280 + i * 84), { size: 36, maxWidth: 710 });
    });
    text(
      ctx,
      save.endless.wave
        ? `Best ${save.endless.wave} waves, ${formatScore(save.endless.score)}`
        : 'How late can you stay open?',
      400,
      at(600),
      { size: 36, color: BRASS_HI, maxWidth: 710 }
    );
  }

  private buttons(ctx: Ctx, tall: boolean): void {
    const { host } = this;
    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const start = widget.id === 'start';
      drawButton(
        ctx,
        widget,
        start ? 'Start' : widget.id === 'back' ? 'Back' : 'Bench',
        focused,
        {
          size: start ? (tall ? 72 : 34) : tall ? 44 : 25,
          primary: start,
        }
      );
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  render(ctx: Ctx): void {
    const { host, request } = this;
    this.sync();
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    drawMenuBack(ctx, {
      booth: request.mode === 'drill' ? request.def.booth : 0,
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

    this.buttons(ctx, false);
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

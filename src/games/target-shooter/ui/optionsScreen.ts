// How hard the booth is, how much the sights are helped and how a finger aims.

import { DIFFICULTIES } from '../content/rules';
import {
  board,
  BRASS_HI,
  CREAM_DIM,
  GOOD,
  text,
  wrapped,
  type Ctx,
} from '../render/kit';
import type { Frame } from './controls';
import type { Host, Screen } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack, drawTallMenuBack } from './scenery';

interface Choice extends Widget {
  label: string;
  chosen: () => boolean;
}

export class OptionsScreen implements Screen {
  readonly name = 'options' as const;
  readonly menu = new Menu();
  private choices: Choice[] = [];
  private builtFor: number;

  constructor(private readonly host: Host) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    this.builtFor = host.height;
    this.build(host.save.difficulty);
  }

  private sync(): void {
    if (this.builtFor === this.host.height) return;
    this.builtFor = this.host.height;
    this.build();
  }

  /** Where the parts of the card sit when upright. */
  private get top(): number {
    return 130 + Math.max(0, Math.round((this.host.height - 1200) * 0.3));
  }

  private build(focus?: string): void {
    const { host } = this;
    const { save } = host;
    const H = host.height;
    const tall = H > 600;
    const top = this.top;
    const choice = (
      id: string,
      label: string,
      x: number,
      y: number,
      w: number,
      chosen: () => boolean,
      set: () => void,
      h = 62
    ): Choice => ({
      id,
      label,
      x,
      y,
      w,
      h,
      chosen,
      press: () => {
        set();
        host.persist();
      },
    });
    this.choices = [
      ...DIFFICULTIES.map((d, i) =>
        choice(
          d.id,
          d.name,
          tall ? 20 + i * 256 : 90 + i * 210,
          tall ? top + 90 : 150,
          tall ? 248 : 200,
          () => save.difficulty === d.id,
          () => (save.difficulty = d.id),
          tall ? 124 : 62
        )
      ),
      choice(
        'assist-on',
        'On',
        tall ? 20 : 195,
        tall ? top + 372 : 282,
        tall ? 376 : 200,
        () => save.assist,
        () => {
          save.assist = true;
        },
        tall ? 124 : 62
      ),
      choice(
        'assist-off',
        'Off',
        tall ? 404 : 405,
        tall ? top + 372 : 282,
        tall ? 376 : 200,
        () => !save.assist,
        () => {
          save.assist = false;
        },
        tall ? 124 : 62
      ),
      choice(
        'aim-offset',
        'Above finger',
        tall ? 20 : 195,
        tall ? top + 604 : 386,
        tall ? 376 : 200,
        () => save.touchAim === 'offset',
        () => (save.touchAim = 'offset'),
        tall ? 124 : 62
      ),
      choice(
        'aim-drag',
        'Drag',
        tall ? 404 : 405,
        tall ? top + 604 : 386,
        tall ? 376 : 200,
        () => save.touchAim === 'drag',
        () => (save.touchAim = 'drag'),
        tall ? 124 : 62
      ),
    ];
    this.menu.set(
      [
        ...this.choices,
        {
          id: 'back',
          ...(tall
            ? { x: 20, y: H - 150, w: 376, h: 130 }
            : { x: 20, y: 508, w: 190, h: 72 }),
          press: () => host.toMap('options'),
        },
      ],
      focus
    );
  }

  update(_dt: number, frame: Frame): void {
    this.sync();
    if (this.menu.update(frame)) this.host.toMap('options');
  }

  private renderTall(ctx: Ctx): void {
    const { host } = this;
    const top = this.top;
    drawTallMenuBack(
      ctx,
      { booth: 0, time: host.time, still: host.still, excite: 0 },
      host.height
    );
    board(ctx, 10, 24, 780, top + 850, { radius: 24 });
    text(ctx, 'Difficulty', 400, top + 44, {
      size: 50,
      display: true,
      color: BRASS_HI,
    });
    const note = DIFFICULTIES.find(d => d.id === host.save.difficulty)?.note;
    wrapped(ctx, note ?? '', 400, top + 252, 720, 36, {
      size: 30,
      color: CREAM_DIM,
    });
    text(ctx, 'Aim assist (keys, pad, touch)', 400, top + 336, {
      size: 40,
      color: BRASS_HI,
      maxWidth: 730,
    });
    text(ctx, 'Touch aiming', 400, top + 566, { size: 40, color: BRASS_HI });
    wrapped(
      ctx,
      host.save.touchAim === 'offset'
        ? 'Sights float above your thumb; lift to fire'
        : 'Drag anywhere to move the sights; tap to fire',
      400,
      top + 774,
      700,
      38,
      { size: 32, color: CREAM_DIM }
    );
    this.buttons(ctx, true);
  }

  private buttons(ctx: Ctx, tall: boolean): void {
    const { host } = this;
    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const choice = this.choices.find(c => c.id === widget.id);
      drawButton(ctx, widget, choice?.label ?? 'Back', focused, {
        size: tall ? 40 : 24,
        primary: choice?.chosen(),
      });
      // A tick marks the chosen one, so colour is not the only sign.
      if (choice?.chosen()) {
        const x = widget.x + widget.w - 20;
        const y = widget.y + 15;
        ctx.strokeStyle = GOOD;
        ctx.lineWidth = tall ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 9, y);
        ctx.lineTo(x - 3, y + 7);
        ctx.lineTo(x + 9, y - 8);
        ctx.stroke();
      }
      if (focused && this.menu.keyboard) focusRing(ctx, widget, host.time);
    }
  }

  render(ctx: Ctx): void {
    const { host } = this;
    this.sync();
    if (host.height > 600) {
      this.renderTall(ctx);
      return;
    }
    drawMenuBack(ctx, {
      booth: 0,
      time: host.time,
      still: host.still,
      excite: 0,
    });
    board(ctx, 74, 88, 652, 392);
    text(ctx, 'Difficulty', 400, 122, {
      size: 27,
      display: true,
      color: BRASS_HI,
    });
    const note = DIFFICULTIES.find(d => d.id === host.save.difficulty)?.note;
    text(ctx, note ?? '', 400, 232, { size: 21, color: CREAM_DIM });
    text(ctx, 'Aim assist (keys, pad, touch)', 400, 262, {
      size: 23,
      color: BRASS_HI,
    });
    text(ctx, 'Touch aiming', 400, 366, { size: 23, color: BRASS_HI });
    text(
      ctx,
      host.save.touchAim === 'offset'
        ? 'Sights float above your thumb; lift to fire'
        : 'Drag anywhere to move the sights; tap to fire',
      400,
      466,
      { size: 21, color: CREAM_DIM, maxWidth: 640 }
    );

    this.buttons(ctx, false);
  }
}

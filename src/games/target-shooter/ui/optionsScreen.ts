// How hard the booth is, how much the sights are helped and how a finger aims.

import { DIFFICULTIES } from '../content/rules';
import {
  board,
  BRASS_HI,
  CREAM_DIM,
  GOOD,
  text,
  type Ctx,
} from '../render/kit';
import type { Frame } from './controls';
import type { Host, Screen } from './host';
import { drawButton, focusRing, Menu, type Widget } from './menu';
import { drawMenuBack } from './scenery';

interface Choice extends Widget {
  label: string;
  chosen: () => boolean;
}

export class OptionsScreen implements Screen {
  readonly name = 'options' as const;
  readonly menu = new Menu();
  private readonly choices: Choice[];

  constructor(private readonly host: Host) {
    this.menu.onMove = () => host.audio.play('menu');
    this.menu.onPress = () => host.audio.play('pick');
    const { save } = host;
    const choice = (
      id: string,
      label: string,
      x: number,
      y: number,
      w: number,
      chosen: () => boolean,
      set: () => void
    ): Choice => ({
      id,
      label,
      x,
      y,
      w,
      h: 62,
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
          90 + i * 210,
          150,
          200,
          () => save.difficulty === d.id,
          () => (save.difficulty = d.id)
        )
      ),
      choice(
        'assist-on',
        'On',
        195,
        282,
        200,
        () => save.assist,
        () => {
          save.assist = true;
        }
      ),
      choice(
        'assist-off',
        'Off',
        405,
        282,
        200,
        () => !save.assist,
        () => {
          save.assist = false;
        }
      ),
      choice(
        'aim-offset',
        'Above finger',
        195,
        386,
        200,
        () => save.touchAim === 'offset',
        () => (save.touchAim = 'offset')
      ),
      choice(
        'aim-drag',
        'Drag',
        405,
        386,
        200,
        () => save.touchAim === 'drag',
        () => (save.touchAim = 'drag')
      ),
    ];
    this.menu.set(
      [
        ...this.choices,
        {
          id: 'back',
          x: 20,
          y: 508,
          w: 190,
          h: 72,
          press: () => host.toMap('options'),
        },
      ],
      save.difficulty
    );
  }

  update(_dt: number, frame: Frame): void {
    if (this.menu.update(frame)) this.host.toMap('options');
  }

  render(ctx: Ctx): void {
    const { host } = this;
    drawMenuBack(ctx, {
      booth: 0,
      night: host.night,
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

    for (const widget of this.menu.widgets) {
      const focused = this.menu.isFocused(widget.id);
      const choice = this.choices.find(c => c.id === widget.id);
      drawButton(ctx, widget, choice?.label ?? 'Back', focused, {
        size: 24,
        primary: choice?.chosen(),
      });
      // A tick marks the chosen one, so colour is not the only sign.
      if (choice?.chosen()) {
        const x = widget.x + widget.w - 20;
        const y = widget.y + 15;
        ctx.strokeStyle = GOOD;
        ctx.lineWidth = 5;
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
}

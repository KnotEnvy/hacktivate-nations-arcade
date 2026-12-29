/** Everything laid over the stage: count-ins, hints and the empty room. */
import { flashAlpha } from '@/games/shared/fx/juice';
import type { Difficulty } from '../chart/types';
import type { Palette } from '../content/types';
import { cross, H, headline, PAPER_WHITE, RED, type, W } from '../render/print';
import type { Tally } from '../systems/score';
import type { PlaySpec } from './app';
import { button, type Control, type Ink } from './ui';

export type Hint = 'tap' | 'hold' | 'chord' | 'slide';

export function hintText(
  kind: Hint,
  touch: boolean,
  keys: readonly string[]
): string {
  if (kind === 'tap') {
    const names = keys.map(k => k.replace(/^Key/, '')).join(' ');
    return touch
      ? 'TAP THE PAD AS A SHAPE LANDS'
      : `PRESS ${names} AS A SHAPE LANDS`;
  }
  if (kind === 'hold') return 'LONG ONE: KEEP IT HELD';
  if (kind === 'chord') return 'TWO AT ONCE: PRESS BOTH';
  return touch ? 'SLIDE: DRAG ACROSS' : 'SLIDE: PRESS EACH NEW LANE';
}

/** A paper slip with a line of type, centred on `cx`. */
function slip(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  text: string,
  cx: number,
  y: number,
  size: number,
  width: number
): void {
  ctx.fillStyle = palette.over;
  ctx.fillRect(cx - width / 2 + 5, y - size - 3, width, size + 18);
  ctx.fillStyle = PAPER_WHITE;
  ctx.fillRect(cx - width / 2, y - size - 8, width, size + 18);
  headline(ctx, text, cx, y, {
    size,
    color: palette.over,
    ghost: palette.inkA,
    align: 'center',
    max: width - 20,
  });
}

export interface StageNotices {
  /** Centre of the lanes. */
  cx: number;
  /** 1 at a chorus or milestone, falling to 0. */
  kick: number;
  still: boolean;
  /** Beats left in the count-in, or null once playing. */
  count: number | null;
  /** Rewound after a pause: beats until the spot it stopped at, or null. */
  resumingIn: number | null;
  hint: string | null;
  lastLoop: number | null;
}

export function drawNotices(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  n: StageNotices
): void {
  if (n.kick > 0.6 && !n.still) {
    ctx.fillStyle = palette.inkA;
    ctx.globalAlpha = flashAlpha((n.kick - 0.6) * 0.5);
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (n.count !== null) {
    slip(ctx, palette, 'GET READY', n.cx, 150, 34, 250);
    headline(ctx, String(n.count), n.cx, 300, {
      size: 130,
      color: palette.over,
      ghost: palette.inkA,
      off: 6,
      align: 'center',
    });
  } else if (n.resumingIn !== null) {
    slip(ctx, palette, 'PICK IT BACK UP', n.cx, 150, 30, 280);
    // Counted along with the two ticks, smaller than the opening count.
    if (n.resumingIn <= 2) {
      headline(ctx, String(n.resumingIn), n.cx, 250, {
        size: 76,
        color: palette.over,
        ghost: palette.inkA,
        off: 4,
        align: 'center',
      });
    }
  } else if (n.hint) {
    // At the very top, where nothing is close enough to need reading.
    slip(ctx, palette, n.hint, n.cx, 40, 20, 340);
  }
  if (n.lastLoop !== null) {
    type(ctx, `LAST LOOP ${n.lastLoop.toFixed(0)}%`, n.cx, 34, {
      size: 14,
      weight: 900,
      color: palette.over,
      ghost: PAPER_WHITE,
      align: 'center',
    });
  }
}

export function drawQuit(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  label: string
): void {
  ctx.fillStyle = PAPER_WHITE;
  ctx.fillRect(W - 72, 8, 62, 23);
  ctx.strokeStyle = palette.over;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(W - 72, 8, 62, 23);
  ctx.stroke();
  type(ctx, label, W - 41, 24, {
    size: 13,
    weight: 900,
    color: palette.over,
    align: 'center',
  });
}

/** Why it went wrong, in one line. */
export function advice(t: {
  early: number;
  late: number;
  strays: number;
  miss: number;
}): string {
  if (t.strays > Math.max(6, t.miss)) {
    return 'Only strike when a shape reaches the line.';
  }
  if (t.early > 5 && t.early > t.late * 2) {
    return 'Mostly early: let the shape land first.';
  }
  if (t.late > 5 && t.late > t.early * 2) {
    return 'Mostly late: try CALIBRATE, or strike sooner.';
  }
  return 'Watch the line, and lean on the drums.';
}

export function drawFailPoster(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  through: number,
  tally: Tally
): void {
  ctx.fillStyle = palette.over;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.inkA;
  ctx.fillRect(210, 74, 400, 478);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(200, 64, 400, 478);
  cross(ctx, 400, 112, 22, RED, 10);
  headline(ctx, 'THE ROOM', 400, 194, {
    size: 58,
    color: palette.over,
    ghost: palette.inkA,
    align: 'center',
  });
  headline(ctx, 'EMPTIED', 400, 248, {
    size: 58,
    color: palette.over,
    ghost: palette.inkB,
    align: 'center',
  });
  type(
    ctx,
    `You got ${through}% through. ${tally.miss} missed, best run ${tally.maxCombo}.`,
    400,
    292,
    { size: 16, color: palette.over, align: 'center', max: 360 }
  );
  type(ctx, advice(tally), 400, 318, {
    size: 16,
    weight: 800,
    color: palette.over,
    align: 'center',
    max: 370,
  });
}

type SongSpec = Extract<PlaySpec, { kind: 'song' }>;

const EASIER: Record<Difficulty, Difficulty | null> = {
  hard: 'normal',
  normal: 'easy',
  easy: null,
};

export function failControls(o: {
  ink: Ink;
  spec: SongSpec;
  play: (spec: PlaySpec) => void;
  quit: () => void;
  end: () => void;
}): Control[] {
  const { ink, spec } = o;
  const easier = EASIER[spec.difficulty];
  const half = easier ? 153 : 320;
  const controls = [
    button({
      id: 'retry',
      x: 240,
      y: 362,
      w: 320,
      h: 58,
      label: 'TRY AGAIN',
      ink,
      primary: true,
      size: 30,
      onPress: () => o.play(spec),
    }),
  ];
  if (easier) {
    controls.push(
      button({
        id: 'easier',
        x: 240,
        y: 434,
        w: half,
        h: 46,
        label: `PLAY ${easier.toUpperCase()}`,
        ink,
        size: 18,
        onPress: () => o.play({ ...spec, difficulty: easier }),
      })
    );
  }
  controls.push(
    button({
      id: 'quit',
      x: easier ? 407 : 240,
      y: 434,
      w: half,
      h: 46,
      label: spec.gig ? 'THE TOUR' : 'SONG LIST',
      ink,
      size: 18,
      onPress: o.quit,
    }),
    button({
      id: 'end',
      x: 240,
      y: 494,
      w: 320,
      h: 38,
      label: 'CALL IT A NIGHT',
      ink,
      size: 15,
      onPress: o.end,
    })
  );
  return controls;
}

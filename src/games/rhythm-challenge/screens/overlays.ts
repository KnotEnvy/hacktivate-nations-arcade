/** Everything laid over the stage: count-ins, hints and the empty room. */
import { screenFlash } from '@/games/shared/fx/comfort';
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
  /** The upright page: its height, and where the lanes begin. */
  tall?: { height: number; top: number };
}

/** The same notices, larger, over the upright page's lanes. */
function tallNotices(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  n: StageNotices,
  top: number
): void {
  const big = (text: string, y: number, size: number) =>
    headline(ctx, text, n.cx, y, {
      size,
      color: palette.over,
      ghost: palette.inkA,
      off: 6,
      align: 'center',
    });
  if (n.count !== null) {
    slip(ctx, palette, 'GET READY', n.cx, top + 190, 60, 470);
    big(String(n.count), top + 460, 220);
  } else if (n.resumingIn !== null) {
    slip(ctx, palette, 'PICK IT BACK UP', n.cx, top + 190, 52, 560);
    if (n.resumingIn <= 2) big(String(n.resumingIn), top + 370, 150);
  } else if (n.hint) {
    slip(ctx, palette, n.hint, n.cx, top + 74, 38, 760);
  }
  if (n.lastLoop !== null) {
    type(ctx, `LAST LOOP ${n.lastLoop.toFixed(0)}%`, n.cx, top + 34, {
      size: 32,
      weight: 900,
      color: palette.over,
      ghost: PAPER_WHITE,
      align: 'center',
    });
  }
}

export function drawNotices(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  n: StageNotices
): void {
  if (n.kick > 0.6 && !n.still) {
    ctx.fillStyle = palette.inkA;
    ctx.globalAlpha = screenFlash((n.kick - 0.6) * 0.5);
    ctx.fillRect(0, 0, W, n.tall?.height ?? H);
    ctx.globalAlpha = 1;
  }
  if (n.tall) {
    tallNotices(ctx, palette, n, n.tall.top);
    return;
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

/** The way out on the upright page: finger sized, at the top. */
export const TALL_QUIT = { x: 630, y: 18, w: 154, h: 112 };

export function drawQuit(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  label: string,
  tall = false
): void {
  const r = tall ? TALL_QUIT : { x: W - 72, y: 8, w: 62, h: 23 };
  ctx.fillStyle = PAPER_WHITE;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = palette.over;
  ctx.lineWidth = tall ? 4 : 1.6;
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.stroke();
  type(ctx, label, r.x + r.w / 2, tall ? r.y + r.h / 2 + 12 : 24, {
    size: tall ? 34 : 13,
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

/** The upright page's poster, and where its top sits. */
const TALL_POSTER = 800;
const posterTop = (height: number) => Math.round((height - TALL_POSTER) / 2);

export function drawFailPoster(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  through: number,
  tally: Tally,
  height = H
): void {
  ctx.fillStyle = palette.over;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 0, W, height);
  ctx.globalAlpha = 1;
  if (height > H) {
    const top = posterTop(height);
    ctx.fillStyle = palette.inkA;
    ctx.fillRect(48, top + 12, 720, TALL_POSTER);
    ctx.fillStyle = palette.paper;
    ctx.fillRect(40, top, 720, TALL_POSTER);
    cross(ctx, 400, top + 66, 30, RED, 14);
    for (const [word, y, ghost] of [
      ['THE ROOM', 178, palette.inkA],
      ['EMPTIED', 262, palette.inkB],
    ] as const) {
      headline(ctx, word, 400, top + y, {
        size: 92,
        color: palette.over,
        ghost,
        align: 'center',
      });
    }
    type(
      ctx,
      `You got ${through}% through. ${tally.miss} missed, best run ${tally.maxCombo}.`,
      400,
      top + 320,
      { size: 30, color: palette.over, align: 'center', max: 660 }
    );
    type(ctx, advice(tally), 400, top + 364, {
      size: 30,
      weight: 800,
      color: palette.over,
      align: 'center',
      max: 660,
    });
    return;
  }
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
  /** The page's height, taller on an upright phone. */
  height?: number;
}): Control[] {
  const { ink, spec } = o;
  const easier = EASIER[spec.difficulty];
  const tall = (o.height ?? H) > H;
  const top = tall ? posterTop(o.height!) : 0;
  const at = tall
    ? {
        retry: { x: 100, y: top + 402, w: 600, h: 130 },
        row: top + 550,
        left: 100,
        wide: 600,
        half: easier ? 292 : 600,
        second: 408,
        h: 112,
        end: { x: 100, y: top + 674, w: 600, h: 112 },
      }
    : {
        retry: { x: 240, y: 362, w: 320, h: 58 },
        row: 434,
        left: 240,
        wide: 320,
        half: easier ? 153 : 320,
        second: 407,
        h: 46,
        end: { x: 240, y: 494, w: 320, h: 38 },
      };
  const controls = [
    button({
      id: 'retry',
      ...at.retry,
      label: 'TRY AGAIN',
      ink,
      primary: true,
      size: tall ? 48 : 30,
      onPress: () => o.play(spec),
    }),
  ];
  if (easier) {
    controls.push(
      button({
        id: 'easier',
        x: at.left,
        y: at.row,
        w: at.half,
        h: at.h,
        label: `PLAY ${easier.toUpperCase()}`,
        ink,
        size: tall ? 34 : 18,
        onPress: () => o.play({ ...spec, difficulty: easier }),
      })
    );
  }
  controls.push(
    button({
      id: 'quit',
      x: easier ? at.second : at.left,
      y: at.row,
      w: at.half,
      h: at.h,
      label: spec.gig ? 'THE TOUR' : 'SONG LIST',
      ink,
      size: tall ? 34 : 18,
      onPress: o.quit,
    }),
    button({
      id: 'end',
      ...at.end,
      label: 'CALL IT A NIGHT',
      ink,
      size: tall ? 30 : 15,
      onPress: o.end,
    })
  );
  return controls;
}

/** Tap along with a click so strikes are judged where the player hears them. */
import { Transport } from '../audio/clock';
import { CLICK, CLICK_HIGH } from '../audio/sfx';
import type { RawEvent } from '../input/router';
import { headline, PAPER_WHITE, sheet, tooth, type, W } from '../render/print';
import {
  calibrate,
  CALIBRATION_BPM,
  LISTEN_BEATS,
  TAP_BEATS,
  type Calibration,
} from '../systems/calibration';
import { MenuScreen, type App } from './app';
import { button, stepper, tile, type Control, type Ink } from './ui';

const BEAT = 60 / CALIBRATION_BPM;
const PAPER = '#f2ecdd';
const OVER = '#191522';
const INK_A = '#d8285a';
const INK_B = '#155e75';
const INK: Ink = { over: OVER, accent: INK_A };
const DONT_TAP = ['Enter', 'Backspace', 'ArrowUp', 'ArrowDown'];

type Phase = 'idle' | 'tapping' | 'done';

export class CalibrateScreen extends MenuScreen {
  readonly name = 'calibrate' as const;
  protected fallback = 'start';
  private readonly transport = new Transport();
  private phase: Phase = 'idle';
  private errors: number[] = [];
  private result: Calibration | null = null;
  private scheduled = 0;
  private last: number | null = null;
  private visualPhase = 0;

  constructor(
    app: App,
    private readonly from: 'title' | 'options'
  ) {
    super(app);
    this.refresh();
  }

  protected leave(): void {
    this.app.go({ name: this.from });
  }

  private begin(): void {
    this.phase = 'tapping';
    this.errors = [];
    this.result = null;
    this.scheduled = 0;
    this.last = null;
    this.transport.start(this.app.clock.sync(), -0.6, 0.05);
    this.refresh();
  }

  /** Where STOP and BACK stand: a tap anywhere else is a beat. */
  private backBox() {
    const height = this.app.tall;
    return height
      ? { x: 16, y: height - 130, w: 240, h: 114 }
      : { x: 34, y: 534, w: 130, h: 44 };
  }

  /** Everything between the title and BACK moves down on a taller phone. */
  private drop(): number {
    return Math.floor(((this.app.tall ?? 1200) - 1200) / 2);
  }

  protected controls(): Control[] {
    const { app } = this;
    const { tall } = app;
    const back = button({
      id: 'back',
      ...this.backBox(),
      label: this.phase === 'tapping' ? 'STOP' : 'BACK',
      ink: INK,
      size: tall ? 36 : 18,
      onPress: () => {
        if (this.phase === 'tapping') {
          this.phase = 'idle';
          this.refresh();
        } else {
          this.goBack();
        }
      },
    });
    // While tapping there is nothing else to press by accident.
    if (this.phase === 'tapping') return [back];
    const down = this.drop();
    const step = tall ? tile : stepper;
    const row = (y: number, wideY: number) =>
      tall
        ? { x: 40, y: y + down, w: 720, h: 112 }
        : { x: 190, y: wideY, w: 420, h: 36 };
    return [
      back,
      button({
        id: 'start',
        ...(tall
          ? { x: 40, y: 700 + down, w: 720, h: 130 }
          : { x: 190, y: 362, w: 420, h: 62 }),
        label: this.phase === 'done' ? 'MEASURE AGAIN' : 'START THE CLICK',
        ink: INK,
        primary: true,
        size: tall ? 48 : 26,
        onPress: this.choose(() => this.begin()),
      }),
      step({
        id: 'input',
        ...row(842, 438),
        label: 'TAP OFFSET',
        value: `${Math.round(app.settings.inputOffset * 1000)} ms`,
        ink: INK,
        onAdjust: dir => this.nudge('inputOffset', dir),
      }),
      step({
        id: 'visual',
        ...row(966, 484),
        label: 'PICTURE OFFSET',
        value: `${Math.round(app.settings.visualOffset * 1000)} ms`,
        ink: INK,
        onAdjust: dir => this.nudge('visualOffset', dir),
      }),
    ];
  }

  private nudge(key: 'inputOffset' | 'visualOffset', dir: -1 | 1): void {
    const next = this.app.settings[key] + dir * 0.005;
    this.app.settings[key] =
      Math.round(Math.max(-0.2, Math.min(0.3, next)) * 1000) / 1000;
    this.app.saveSettings();
    this.refresh();
  }

  handle(event: RawEvent): void {
    if (this.phase !== 'tapping') {
      super.handle(event);
      return;
    }
    if (event.type === 'key') {
      if (!event.down) return;
      if (event.code === 'Backspace') this.begin();
      else if (!DONT_TAP.includes(event.code)) this.tap(event.stamp);
      return;
    }
    // The STOP button keeps working; anywhere else is a tap.
    const stop = this.backBox();
    if (event.x < stop.x + stop.w + 16 && event.y > stop.y - 14) {
      super.handle(event);
    } else if (event.phase === 'down') {
      this.tap(event.stamp);
    }
  }

  private tap(stampTime: number): void {
    const t =
      this.transport.songTime(this.app.clock.at(stampTime)) -
      this.app.rig.latency();
    const beat = Math.round(t / BEAT);
    if (beat < LISTEN_BEATS || beat >= LISTEN_BEATS + TAP_BEATS) return;
    this.errors.push(t - beat * BEAT);
    this.last = t - beat * BEAT;
  }

  private finish(): void {
    this.phase = 'done';
    this.result = calibrate(this.errors);
    if (this.result) {
      this.app.settings.inputOffset =
        Math.round(this.result.offset * 1000) / 1000;
      this.app.settings.calibrated = true;
      this.app.saveSettings();
    }
    this.refresh();
  }

  private songTime(): number {
    return this.transport.songTime(this.app.clock.now());
  }

  update(dt: number): void {
    super.update(dt);
    this.app.jukebox.request(null);
    this.visualPhase += dt / BEAT;
    if (this.phase !== 'tapping') return;
    const t = this.songTime();
    const total = LISTEN_BEATS + TAP_BEATS;
    while (this.scheduled < total && this.scheduled * BEAT < t + 0.3) {
      this.app.rig.sfxAt(
        this.scheduled % 4 === 0 ? CLICK_HIGH : CLICK,
        this.transport.audioTime(this.scheduled * BEAT),
        0.9
      );
      this.scheduled++;
    }
    if (t > (total - 0.3) * BEAT + 0.4) this.finish();
  }

  pause(): void {
    if (this.phase === 'tapping') {
      this.phase = 'idle';
      this.refresh();
    }
  }

  /** The disc the player taps to, and the picture-offset marker. */
  private disc(
    ctx: CanvasRenderingContext2D,
    y: number,
    size: number
  ): { beats: number; live: boolean } {
    const live = this.phase === 'tapping';
    const beats = live
      ? (this.songTime() -
          this.app.rig.latency() +
          this.app.settings.visualOffset) /
        BEAT
      : this.visualPhase;
    const phase = beats - Math.floor(beats);
    const pulse = Math.max(0, 1 - phase * 4);
    ctx.fillStyle = INK_A;
    ctx.beginPath();
    ctx.arc(400, y, (58 + pulse * 22) * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = OVER;
    ctx.lineWidth = 5 * size;
    ctx.beginPath();
    ctx.arc(400, y, 80 * size, 0, Math.PI * 2);
    ctx.stroke();

    if (live) {
      const beat = Math.floor(beats);
      const count =
        beat < LISTEN_BEATS
          ? 'LISTEN'
          : `${Math.min(TAP_BEATS, this.errors.length)} / ${TAP_BEATS}`;
      ctx.fillStyle = PAPER_WHITE;
      ctx.fillRect(400 - 70 * size, y - 23 * size, 140 * size, 46 * size);
      headline(ctx, count, 400, y + 11 * size, {
        size: 30 * size,
        color: OVER,
        align: 'center',
        max: 126 * size,
      });
    }
    return { beats, live };
  }

  /** What to say under the disc: a main line, and a smaller one. */
  private words(live: boolean, beats: number): [string, string] {
    if (live) {
      const early = this.last !== null && this.last < 0;
      return [
        Math.floor(beats) < LISTEN_BEATS
          ? 'Get the pulse...'
          : 'Tap any key, or the screen, on every click. Eyes shut helps.',
        this.last === null
          ? ''
          : `${Math.abs(Math.round(this.last * 1000))} ms ${early ? 'early' : 'late'}`,
      ];
    }
    if (this.phase === 'done') {
      const r = this.result;
      if (!r)
        return ['Not enough taps on the beat to measure. Have another go.', ''];
      const ms = Math.round(r.offset * 1000);
      return [
        `Saved. Your taps land ${Math.abs(ms)} ms ${ms < 0 ? 'early' : 'late'}; that is now allowed for.`,
        r.spread > 0.04
          ? 'The taps were scattered. Another round would be more exact.'
          : 'Steady tapping. That reading is good.',
      ];
    }
    return [
      this.app.settings.calibrated
        ? 'Already calibrated. Measure again if you change speakers.'
        : 'Sixteen taps. About fifteen seconds.',
      '',
    ];
  }

  private tallDraw(ctx: CanvasRenderingContext2D, height: number): void {
    sheet(ctx, PAPER, height);
    ctx.fillStyle = INK_B;
    ctx.fillRect(0, 0, W, 10);
    headline(ctx, 'CALIBRATE', 400, 104, {
      size: 80,
      color: OVER,
      ghost: INK_A,
      align: 'center',
    });
    const say = (text: string, y: number, size = 30) =>
      type(ctx, text, 400, y, {
        size,
        color: OVER,
        align: 'center',
        max: 760,
      });
    say('Speakers and headphones add delay.', 162);
    say('Tap along and we will allow for it.', 202);
    const down = this.drop();
    const { beats, live } = this.disc(ctx, 390 + down, 1.7);
    const [main, small] = this.words(live, beats);
    // Two short lines read better than one squeezed one.
    wrapped(main, 42).forEach((line, i) => say(line, 580 + down + i * 40, 32));
    if (small) say(small, 670 + down, 28);
    else if (!live) {
      say('Raise the picture offset if the disc looks late.', 670 + down, 28);
    }
    tooth(ctx, height);
  }

  protected draw(ctx: CanvasRenderingContext2D): void {
    if (this.app.tall) {
      this.tallDraw(ctx, this.app.tall);
      return;
    }
    sheet(ctx, PAPER);
    ctx.fillStyle = INK_B;
    ctx.fillRect(0, 0, W, 10);
    headline(ctx, 'CALIBRATE', 400, 70, {
      size: 56,
      color: OVER,
      ghost: INK_A,
      align: 'center',
    });
    const say = (text: string, y: number, size = 17) =>
      type(ctx, text, 400, y, {
        size,
        color: OVER,
        align: 'center',
        max: 720,
      });
    say(
      'Speakers and headphones add delay. Tap along and we will allow for it.',
      104
    );

    const { beats, live } = this.disc(ctx, 220, 1);
    const [main, small] = this.words(live, beats);
    if (live) {
      say(main, 332, 19);
      if (small) say(small, 362, 15);
    } else if (this.phase === 'done') {
      say(main, this.result ? 322 : 340, 19);
      if (small) say(small, 344, 14);
    } else {
      say(main, 340);
    }
    if (!live) {
      say(
        'Picture offset: raise it if the disc above looks behind the sound.',
        548,
        13
      );
    }
    tooth(ctx);
  }
}

/** Break a sentence into lines of at most `most` letters. */
function wrapped(text: string, most: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > most) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

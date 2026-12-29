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
import { button, stepper, type Control, type Ink } from './ui';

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

  protected controls(): Control[] {
    const { app } = this;
    const back = button({
      id: 'back',
      x: 34,
      y: 534,
      w: 130,
      h: 44,
      label: this.phase === 'tapping' ? 'STOP' : 'BACK',
      ink: INK,
      size: 18,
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
    return [
      back,
      button({
        id: 'start',
        x: 190,
        y: 362,
        w: 420,
        h: 62,
        label: this.phase === 'done' ? 'MEASURE AGAIN' : 'START THE CLICK',
        ink: INK,
        primary: true,
        size: 26,
        onPress: this.choose(() => this.begin()),
      }),
      stepper({
        id: 'input',
        x: 190,
        y: 438,
        w: 420,
        h: 36,
        label: 'TAP OFFSET',
        value: `${Math.round(app.settings.inputOffset * 1000)} ms`,
        ink: INK,
        onAdjust: dir => this.nudge('inputOffset', dir),
      }),
      stepper({
        id: 'visual',
        x: 190,
        y: 484,
        w: 420,
        h: 36,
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
    if (event.x < 180 && event.y > 520) {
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

  protected draw(ctx: CanvasRenderingContext2D): void {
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

    // The pulse the player taps to, and the picture-offset marker.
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
    ctx.arc(400, 220, 58 + pulse * 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = OVER;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(400, 220, 80, 0, Math.PI * 2);
    ctx.stroke();

    if (live) {
      const beat = Math.floor(beats);
      const count =
        beat < LISTEN_BEATS
          ? 'LISTEN'
          : `${Math.min(TAP_BEATS, this.errors.length)} / ${TAP_BEATS}`;
      ctx.fillStyle = PAPER_WHITE;
      ctx.fillRect(330, 197, 140, 46);
      headline(ctx, count, 400, 231, {
        size: 30,
        color: OVER,
        align: 'center',
        max: 126,
      });
      say(
        beat < LISTEN_BEATS
          ? 'Get the pulse...'
          : 'Tap any key, or the screen, on every click. Eyes shut helps.',
        332,
        19
      );
      if (this.last !== null) {
        say(
          `${Math.abs(Math.round(this.last * 1000))} ms ${this.last < 0 ? 'early' : 'late'}`,
          362,
          15
        );
      }
    } else if (this.phase === 'done') {
      const r = this.result;
      if (r) {
        const ms = Math.round(r.offset * 1000);
        say(
          `Saved. Your taps land ${Math.abs(ms)} ms ${ms < 0 ? 'early' : 'late'}; that is now allowed for.`,
          332,
          19
        );
        say(
          r.spread > 0.04
            ? 'The taps were scattered. Another round would be more exact.'
            : 'Steady tapping. That reading is good.',
          354,
          14
        );
      } else {
        say(
          'Not enough taps on the beat to measure. Have another go.',
          340,
          19
        );
      }
    } else {
      say(
        this.app.settings.calibrated
          ? 'Already calibrated. Measure again if you change speakers.'
          : 'Sixteen taps. About fifteen seconds.',
        340
      );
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

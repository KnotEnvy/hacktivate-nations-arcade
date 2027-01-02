/**
 * On stage. Every time here comes from the audio clock: the music is queued
 * on it, strikes are placed on it by their own timestamps, and the picture is
 * drawn from it, so a slow or missing frame moves nothing.
 */
import { getPlayerSettings } from '@/lib/playerSettings';
import { Transport } from '../audio/clock';
import { LOOKAHEAD } from '../audio/scheduler';
import {
  CHEER,
  CLICK,
  CLICK_HIGH,
  EMPTY_TAP,
  hitRecipe,
  MISS,
} from '../audio/sfx';
import { compileChart } from '../chart/compile';
import { LANES, laneAt, type ChartNote, type Difficulty } from '../chart/types';
import {
  beatSeconds,
  compileSong,
  type SectionSpan,
  type Timeline,
} from '../content/compile';
import { SONGS, songById } from '../content/songs';
import { chordTones } from '../content/theory';
import type { Palette, SongDef } from '../content/types';
import type { SfxRecipe } from '@/services/sfxSynth';
import type { RawEvent } from '../input/router';
import { stocked } from '../render/cover';
import {
  Highway,
  laneLayout,
  type LaneLayout,
  scrollSpeed,
  travelStretch,
} from '../render/highway';
import { Hud } from '../render/hud';
import { H, LayerCache, sheet, stamp, tooth, W } from '../render/print';
import { songUnlocked } from '../state/progress';
import { Remix } from '../systems/endless';
import { WINDOWS, type Verdict } from '../systems/judge';
import { Performance } from '../systems/performance';
import { accuracy, judged, type Modifiers } from '../systems/score';
import type { App, Outcome, PlaySpec, Route, Screen } from './app';
import {
  drawFailPoster,
  drawNotices,
  drawQuit,
  failControls,
  hintText,
  TALL_QUIT,
  type Hint,
} from './overlays';
import { Menu } from './ui';

/** Keys that always play a lane unless the player has bound them elsewhere. */
const ALTERNATES: Record<string, number> = {
  ArrowLeft: 0,
  ArrowDown: 1,
  ArrowUp: 2,
  ArrowRight: 3,
  KeyQ: 1,
  KeyE: 2,
  KeyZ: 2,
  Space: 2,
  KeyX: 3,
  KeyC: 3,
};
export const PLAY_KEYS = [...Object.keys(ALTERNATES), 'Backspace'];

/** An audio-clock jump this large means frames were lost: rewind. */
const STALL = 0.6;
const REWIND = 1.6;
/** Expiry runs this far behind so a strike still in the queue is not missed. */
const SETTLE = 0.03;
/** Runs of hits the room marks, and the page says so. */
const MARKS = [10, 25, 50, 100];
/** After a rewind, how far past the old spot strikes are still forgiven. */
const REPLAY_SLACK = 0.2;
/** Heard further behind the beat than this, in seconds, a loud tap drags. */
const HIT_LAG_LIMIT = 0.1;

export class PlayScreen implements Screen {
  readonly name = 'play' as const;
  private readonly transport = new Transport();
  private readonly highway = new Highway();
  private readonly hud = new Hud();
  private readonly backdrops = new LayerCache(4);
  private readonly menu = new Menu();
  private readonly holders = Array.from(
    { length: LANES },
    () => new Set<string>()
  );
  private readonly pointers = new Map<number, number>();
  /** Fingers that were down when the phone turned: they no longer slide. */
  private readonly unmoved = new Set<number>();
  /** The page height the touches and the fail menu were laid out for. */
  private shape: number | null;

  private run!: Performance;
  private remix?: Remix;
  private timeline!: Timeline;
  private mods!: Modifiers;
  private first = 0;
  private countBeats = 4;
  private beat = 0.5;
  /**
   * Metronome ticks not yet due, in song time. A tick handed to the sound
   * player cannot be called back, so each waits here until just before it.
   */
  private ticks: Array<{ t: number; recipe: SfxRecipe; volume: number }> = [];

  private songTime = 0;
  private lastAudio: number | null = null;
  /** Strikes before this song time are a player finding their place again. */
  private resumeAt = -Infinity;
  private paused = false;
  private done = false;
  private clockTime = 0;
  private sectionAt = -1;
  private banner: { text: string; age: number } | null = null;
  private milestone: { count: number; age: number } | null = null;
  private cheer = 0;
  private marked = 0;
  private readonly hops = [0, 0, 0, 0];
  private kick = 0;
  private cheered = 0;
  private duckFor = 0;
  private lastMissSound = -1;
  private hint: { kind: Hint; age: number } | null = null;
  private readonly taught = new Set<Hint>();
  private teach = false;
  private loops = 0;
  private lastLoop: number | null = null;
  private failedAt = 0;
  private deltas: number[] = [];

  constructor(
    private readonly app: App,
    private readonly spec: PlaySpec
  ) {
    this.teach =
      spec.kind === 'song' && Object.keys(app.progress.records).length < 2;
    this.shape = app.tall;
    this.build();
    this.begin();
  }

  // ----------------------------------------------------------- set up ----

  private get song(): SongDef {
    const { spec } = this;
    if (spec.kind !== 'endless') return songById(spec.songId);
    return songById(this.section()?.songId ?? SONGS[0].id);
  }

  private chart(
    song: SongDef,
    timeline: Timeline,
    difficulty: Difficulty,
    spans?: SectionSpan[]
  ): ChartNote[] {
    return compileChart(timeline, difficulty, {
      spans,
      lanes: span => song.sections[span.id].lanes?.[difficulty],
    });
  }

  private build(): void {
    const { app, spec } = this;
    this.mods = { ...app.settings.mods };
    this.beat = 0.5;
    if (spec.kind === 'endless') {
      const open = SONGS.filter(s => songUnlocked(app.progress, s.id));
      const remix = new Remix(open, spec.difficulty, app.nextSeed());
      const notes = [...remix.next(), ...remix.next()];
      this.remix = remix;
      this.timeline = remix.timeline;
      this.run = new Performance({
        kind: 'endless',
        songId: 'remix',
        difficulty: spec.difficulty,
        mods: this.mods,
        timeline: remix.timeline,
        notes,
        feed: () => remix.next(),
      });
      this.first = 0;
      this.beat = remix.timeline.sections[0].beat;
    } else if (spec.kind === 'practice') {
      const song = songById(spec.songId);
      const full = compileSong(song, spec.rate);
      const spans = full.sections.slice(spec.from, spec.to + 1);
      const start = spans[0].start;
      const end = spans[spans.length - 1].end;
      const within = (t: number) => t >= start - 0.001 && t < end - 0.001;
      this.timeline = {
        events: full.events.filter(e => within(e.t)),
        sections: spans,
        bars: full.bars.filter(b => within(b.t)),
        beats: full.beats.filter(b => within(b.t)),
        end,
      };
      this.mods = { ...this.mods, noFail: true };
      this.run = new Performance({
        kind: 'practice',
        songId: song.id,
        difficulty: spec.difficulty,
        mods: this.mods,
        timeline: this.timeline,
        notes: this.chart(song, this.timeline, spec.difficulty, spans),
      });
      this.first = start;
      this.beat = beatSeconds(song, spec.rate);
    } else {
      const song = songById(spec.songId);
      this.timeline = compileSong(song);
      // The very first set cannot be failed: learn by playing it through.
      if (
        spec.difficulty === 'easy' &&
        Object.keys(app.progress.records).length === 0
      ) {
        this.mods = { ...this.mods, noFail: true };
      }
      this.run = new Performance({
        kind: 'song',
        songId: song.id,
        difficulty: spec.difficulty,
        mods: this.mods,
        timeline: this.timeline,
        notes: this.chart(song, this.timeline, spec.difficulty),
      });
      this.first = 0;
      this.beat = beatSeconds(song);
    }
  }

  /** Count in and start the music from the top of what was built. */
  private begin(): void {
    this.countBeats = 60 / this.beat > 140 ? 8 : 4;
    const from = this.first - this.countBeats * this.beat;
    this.start(from, 0.25);
    this.songTime = from;
    this.resumeAt = -Infinity;
    this.countIn(from);
    this.highway.reset();
    this.deltas = [];
    this.cheer = 0;
    this.marked = 0;
    this.milestone = null;
    this.hops.fill(0);
  }

  /** The ticks before the first beat, or those still ahead of `from`. */
  private countIn(from: number): void {
    this.ticks = [];
    for (let k = this.countBeats; k >= 1; k--) {
      const t = this.first - k * this.beat;
      if (t < from - 1e-6) continue;
      const recipe = k === this.countBeats ? CLICK_HIGH : CLICK;
      this.ticks.push({ t, recipe, volume: 0.7 });
    }
  }

  private queueTicks(): void {
    while (this.ticks.length && this.ticks[0].t <= this.songTime + LOOKAHEAD) {
      const { t, recipe, volume } = this.ticks.shift()!;
      this.app.rig.sfxAt(recipe, this.transport.audioTime(t), volume);
    }
  }

  private start(from: number, lead: number): void {
    const { app } = this;
    const now = app.clock.sync();
    this.transport.start(now, from, lead);
    app.rig.play(this.timeline, from);
    app.rig.setTempo(this.beat, now);
    this.lastAudio = null;
  }

  /** Go back a moment so the player can find the beat again. */
  private rewind(at: number): void {
    const from = Math.max(
      this.first - this.countBeats * this.beat,
      at - REWIND
    );
    this.start(from, 0.2);
    this.songTime = from;
    this.resumeAt = Math.max(at, this.resumeAt);
    this.run.judge.regrip(at + 0.35);
    this.letGo();
    // Stopped during the count-in: count in again. Otherwise, two beats.
    if (at < this.first) {
      this.countIn(from);
      return;
    }
    this.ticks = [2, 1]
      .map(k => ({ t: at - k * this.beat, recipe: CLICK, volume: 0.6 }))
      .filter(tick => tick.t > from);
  }

  private letGo(): void {
    this.holders.forEach(h => h.clear());
    this.pointers.clear();
    this.unmoved.clear();
  }

  private layout() {
    return laneLayout(this.app.touch, this.app.tall ?? H);
  }

  /** The phone has turned: held notes stay held, the fail menu is laid anew. */
  private reshape(): void {
    if (this.app.tall === this.shape) return;
    this.shape = this.app.tall;
    for (const id of this.pointers.keys()) this.unmoved.add(id);
    if (this.run.failed) this.failMenu();
  }

  pause(): void {
    if (this.done || this.run.failed) return;
    this.paused = true;
    this.app.rig.stop();
    this.letGo();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.rewind(Math.max(this.songTime, this.resumeAt));
  }

  exit(): void {
    this.app.rig.stop(0.15);
  }

  // ------------------------------------------------------------ input ----

  private offset(): number {
    return this.app.rig.latency() + this.app.settings.inputOffset;
  }

  private laneOfKey(code: string): number | null {
    const bound = this.app.settings.keys.indexOf(code);
    if (bound >= 0) return bound;
    return ALTERNATES[code] ?? null;
  }

  private strike(lane: number, source: string, stampTime: number): void {
    const holders = this.holders[lane];
    if (holders.has(source)) return;
    holders.add(source);
    const t =
      this.transport.songTime(this.app.clock.at(stampTime)) - this.offset();
    // Playing along with a replayed stretch is not a mistake.
    const replay = t <= this.resumeAt + REPLAY_SLACK;
    const { verdicts, stray } = this.run.press(lane, t, replay);
    this.feedback(verdicts);
    if (stray) this.app.rig.sfx(EMPTY_TAP, 0.5);
  }

  private lift(lane: number, source: string, stampTime: number): void {
    if (!this.holders[lane].delete(source)) return;
    if (this.holders[lane].size) return;
    const t =
      this.transport.songTime(this.app.clock.at(stampTime)) - this.offset();
    this.run.release(lane, t);
  }

  private laneAtPoint(x: number, y: number, touch: boolean): number | null {
    const layout = this.layout();
    const lane = Math.floor((x - layout.x) / layout.w);
    // Thumbs drift: on touch the outer lanes run to the screen edges.
    if (touch) return Math.max(0, Math.min(LANES - 1, lane));
    return lane >= 0 && lane < LANES && y > 90 ? lane : null;
  }

  handle(event: RawEvent): void {
    if (this.paused || this.done) return;
    if (this.run.failed) {
      this.failInput(event);
      return;
    }
    if (event.type === 'key') {
      if (event.code === 'Backspace') {
        if (event.down) this.leave();
        return;
      }
      const lane = this.laneOfKey(event.code);
      if (lane === null) return;
      if (event.down) this.strike(lane, event.code, event.stamp);
      else this.lift(lane, event.code, event.stamp);
      return;
    }
    this.pointer(event);
  }

  private pointer(event: Extract<RawEvent, { type: 'pointer' }>): void {
    const source = `p${event.id}`;
    const quit =
      this.app.tall !== null
        ? event.x > TALL_QUIT.x - 6 && event.y < TALL_QUIT.y + TALL_QUIT.h + 6
        : event.x > W - 84 && event.y < 40;
    const lane = quit ? null : this.laneAtPoint(event.x, event.y, event.touch);
    const held = this.pointers.get(event.id);
    if (event.phase === 'down') {
      if (quit) {
        this.leave();
        return;
      }
      if (lane === null) return;
      this.pointers.set(event.id, lane);
      this.strike(lane, source, event.stamp);
    } else if (event.phase === 'move') {
      if (this.unmoved.has(event.id)) return;
      if (held === undefined || lane === null || lane === held) return;
      // A finger dragged across lanes strikes the new one: that is a slide.
      this.pointers.set(event.id, lane);
      this.strike(lane, source, event.stamp);
      this.lift(held, source, event.stamp);
    } else if (held !== undefined) {
      this.pointers.delete(event.id);
      this.unmoved.delete(event.id);
      this.lift(held, source, event.stamp);
    }
  }

  private failInput(event: RawEvent): void {
    if (this.clockTime - this.failedAt < 0.8) return;
    if (event.type === 'key') {
      if (!event.down) return;
      if (event.code === 'ArrowUp' || event.code === 'ArrowLeft') {
        this.menu.nav('left');
        this.menu.nav('up');
      } else if (event.code === 'ArrowDown' || event.code === 'ArrowRight') {
        this.menu.nav('right');
        this.menu.nav('down');
      } else if (event.code === 'Enter' || event.code === 'Space') {
        this.menu.confirm();
      } else if (event.code === 'Backspace') {
        this.quitTo();
      }
    } else if (event.phase === 'down') {
      this.menu.pointerDown(event.id, event.x, event.y);
    } else if (event.phase === 'up') {
      this.menu.pointerUp(event.id, event.x, event.y);
    } else if (!event.touch) {
      this.menu.hover(event.x, event.y);
    }
  }

  // ------------------------------------------------------------- loop ----

  private outcome(failed: boolean): Outcome {
    const span = this.timeline.end - this.first;
    return {
      spec: this.spec,
      tally: this.run.tally,
      failed,
      progress: Math.max(0, Math.min(1, (this.songTime - this.first) / span)),
      blocks: this.blockNumber(),
    };
  }

  private blockNumber(): number {
    if (!this.remix) return 0;
    return this.remix.blocks.filter(b => b.start <= this.songTime).length;
  }

  private quitTo(): void {
    const { spec } = this;
    const route: Route =
      spec.kind === 'practice'
        ? { name: 'songs', mode: 'practice' }
        : spec.kind === 'song' && spec.gig
          ? { name: 'tour' }
          : spec.kind === 'song'
            ? { name: 'songs', mode: 'play' }
            : { name: 'title' };
    this.app.go(route);
  }

  private leave(): void {
    if (this.done) return;
    this.done = true;
    if (this.spec.kind === 'practice' || judged(this.run.tally) === 0) {
      this.quitTo();
      return;
    }
    if (this.spec.kind === 'endless') {
      this.results(false);
      return;
    }
    // Walking off keeps the points but records nothing.
    this.app.bank(this.outcome(true));
    this.quitTo();
  }

  private results(failed: boolean): void {
    this.done = true;
    const outcome = this.outcome(failed);
    const reward = this.app.bank(outcome);
    this.app.go({ name: 'results', outcome, reward });
  }

  private fail(): void {
    this.failedAt = this.clockTime;
    this.app.rig.stop(0.9);
    this.letGo();
    this.app.rig.sfx(MISS, 1, 0.6);
    this.app.bank(this.outcome(true));
    this.failMenu();
  }

  private failMenu(): void {
    const { app, spec } = this;
    if (spec.kind !== 'song') return;
    const { palette } = this.song;
    const leaveFor = (go: () => void) => () => {
      this.done = true;
      go();
    };
    this.menu.set(
      failControls({
        ink: { over: palette.over, accent: palette.inkA },
        spec,
        play: next => leaveFor(() => app.go({ name: 'play', spec: next }))(),
        quit: leaveFor(() => this.quitTo()),
        end: leaveFor(() => app.endRun()),
        height: app.tall ?? H,
      }),
      'retry'
    );
  }

  private restartLoop(): void {
    if (this.spec.kind !== 'practice') return;
    this.lastLoop = accuracy(this.run.tally);
    this.loops++;
    this.build();
    this.begin();
  }

  update(dt: number): void {
    this.reshape();
    this.clockTime += dt;
    const { app } = this;
    this.highway.update(dt);
    this.kick = Math.max(0, this.kick - dt * 1.6);
    this.cheer = Math.max(0, this.cheer - dt * 0.5);
    if (this.milestone && (this.milestone.age += dt) > 1.5) {
      this.milestone = null;
    }
    for (let i = 0; i < LANES; i++) {
      this.hops[i] = Math.max(0, this.hops[i] - dt * 4);
    }
    if (this.banner && (this.banner.age += dt) > 1.3) this.banner = null;
    if (this.hint && (this.hint.age += dt) > 3.4) this.hint = null;
    if (this.done || this.paused || this.run.failed) return;

    const audio = app.clock.sync();
    if (this.lastAudio !== null && audio - this.lastAudio > STALL) {
      this.rewind(this.songTime);
      return;
    }
    this.lastAudio = audio;
    this.songTime = this.transport.songTime(audio);
    this.queueTicks();
    app.rig.pump(this.songTime, t => this.transport.audioTime(t));

    const judgeTime = this.songTime - this.offset();
    this.feedback(
      this.run.update(judgeTime - SETTLE, lane => this.holders[lane].size > 0)
    );
    this.sections(judgeTime);
    this.tutor(judgeTime);
    this.burn(judgeTime, dt);
    if (this.duckFor > 0 && (this.duckFor -= dt) <= 0) app.rig.duckLead(false);
    if (this.spec.kind !== 'practice') app.showScore(this.run.tally.score);

    if (this.run.failed) {
      if (this.spec.kind === 'endless') this.results(true);
      else this.fail();
    } else if (
      this.spec.kind === 'practice' &&
      judgeTime > this.timeline.end + 0.6
    ) {
      this.restartLoop();
    } else if (this.spec.kind !== 'practice' && this.run.over(judgeTime)) {
      this.results(false);
    }
  }

  private burn(t: number, dt: number): void {
    const { states, cursor } = this.run.judge;
    const to = Math.min(states.length, cursor + 8);
    for (let i = cursor; i < to; i++) {
      if (states[i].status !== 'holding') continue;
      const { note } = states[i];
      this.highway.burn(this.layout(), this.song.palette, laneAt(note, t), dt);
    }
  }

  private section(): SectionSpan | undefined {
    return this.run?.section(this.songTime);
  }

  private sections(t: number): void {
    const sections = this.timeline.sections;
    let at = 0;
    while (at + 1 < sections.length && sections[at + 1].start <= t) at++;
    if (at === this.sectionAt) return;
    this.sectionAt = at;
    const span = sections[at];
    if (this.remix) {
      this.beat = span.beat;
      this.app.rig.setTempo(span.beat, this.app.clock.now());
      this.banner = { text: songById(span.songId).title.toUpperCase(), age: 0 };
      this.kick = 1;
    } else if (span.kind === 'chorus' || span.kind === 'drop') {
      this.banner = { text: span.label.toUpperCase(), age: 0 };
      this.kick = 1;
      this.cheer = 0.8;
    }
  }

  /** On a first run, name each new kind of note just before it arrives. */
  private tutor(t: number): void {
    if (!this.teach || this.hint) return;
    const { states, cursor } = this.run.judge;
    for (let i = cursor; i < states.length; i++) {
      const { note } = states[i];
      if (note.t > t + 2.4) break;
      const kind: Hint =
        note.kind === 'slide'
          ? 'slide'
          : note.chord
            ? 'chord'
            : note.kind === 'hold'
              ? 'hold'
              : 'tap';
      if (this.taught.has(kind)) continue;
      this.taught.add(kind);
      this.hint = { kind, age: 0 };
      return;
    }
  }

  private noteFor(lane: number): number {
    const bars = this.timeline.bars;
    let low = 0;
    let high = bars.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (bars[mid].t <= this.songTime) low = mid;
      else high = mid - 1;
    }
    const tones = chordTones(bars[low].chord, 72);
    return tones[lane % tones.length] + (lane >= tones.length ? 12 : 0);
  }

  private feedback(verdicts: Verdict[]): void {
    const { app } = this;
    const layout = this.layout();
    const palette = this.song.palette;
    let missed = false;
    for (const v of verdicts) {
      if (v.judgement === 'miss') {
        missed = true;
      } else {
        this.hops[v.lane] = 1;
        // A first hit means the hint has been understood.
        if (this.hint && this.hint.age > 0.8) this.hint = null;
        if (v.part !== 'tail') {
          if (v.delta !== 0) this.deltas.push(v.delta);
          if (app.settings.hitSounds) {
            app.rig.sfx(
              hitRecipe(this.noteFor(v.lane), v.judgement === 'perfect'),
              this.offset() > HIT_LAG_LIMIT ? 0.3 : 0.85,
              0.995 + app.random() * 0.01,
              (v.lane - 1.5) * 0.25
            );
          }
        }
        app.rig.duckLead(false);
        this.duckFor = 0;
      }
      this.highway.hit(layout, palette, v.lane, v.judgement, v.delta);
    }
    if (missed) {
      if (this.clockTime - this.lastMissSound > 0.12) {
        app.rig.sfx(MISS, 0.7);
        this.lastMissSound = this.clockTime;
      }
      app.rig.duckLead(true);
      this.duckFor = 0.9;
      this.cheered = 0;
      this.cheer = 0;
      this.milestone = null;
    }
    const combo = this.run.tally.combo;
    const marks = MARKS.filter(m => combo >= m).length;
    if (marks > this.marked) {
      this.milestone = { count: MARKS[marks - 1], age: 0 };
      this.cheer = 1;
    }
    this.marked = marks;
    const milestone = Math.floor(this.run.tally.combo / 50);
    if (milestone > this.cheered) {
      this.cheered = milestone;
      app.rig.sfx(CHEER, 0.8);
      this.kick = 1;
    }
    if (this.deltas.length > 40) this.deltas.splice(0, this.deltas.length - 40);
  }

  // ------------------------------------------------------------- draw ----

  private backdrop(
    ctx: CanvasRenderingContext2D,
    song: SongDef,
    palette: Palette
  ): void {
    const height = this.app.tall ?? H;
    const { highContrast } = getPlayerSettings();
    const key = `${song.id}:${palette.paper}:${height}:${highContrast}`;
    const layer = this.backdrops.get(key, W, height, c => {
      sheet(c, palette.paper, height);
      // High contrast: nothing printed behind the lanes and readouts.
      if (highContrast) return;
      // The sleeve art, huge and faint, in a round window each side. The
      // upright lanes fill the page, so there it is one print behind them,
      // which the lanes' wash turns down again.
      const tall = height > H;
      for (const [cx, cy, grow] of tall
        ? [[W / 2, 640, 1.75]]
        : [
            [10, 340, 1],
            [792, 150, 1],
          ]) {
        c.save();
        c.translate(cx, cy);
        c.scale(grow, grow);
        c.beginPath();
        c.arc(0, 0, 214, 0, Math.PI * 2);
        c.clip();
        c.globalAlpha = tall ? 0.36 : 0.15;
        this.app.covers.draw(c, song, -220, -220, 440, 6, null);
        c.restore();
      }
    });
    if (layer) stamp(ctx, layer);
    else sheet(ctx, palette.paper, height);
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.reshape();
    const { app } = this;
    const song = this.song;
    const palette = stocked(song.palette, app.progress.stock);
    const layout = this.layout();
    const tall = app.tall !== null;
    const settings = getPlayerSettings();
    const latency = app.rig.latency();
    const time = this.songTime - latency + app.settings.visualOffset;

    this.backdrop(ctx, song, palette);
    const hint =
      this.hint && hintText(this.hint.kind, app.touch, app.settings.keys);
    const hud = {
      layout,
      palette,
      song,
      tag: this.tag(song),
      score:
        this.spec.kind === 'practice' ? this.loops + 1 : this.run.tally.score,
      scoreLabel: this.spec.kind === 'practice' ? 'LOOP' : 'SCORE',
      accuracy: accuracy(this.run.tally),
      combo: this.run.tally.combo,
      crowd: this.run.tally.crowd,
      deltas: this.deltas,
      window: WINDOWS[this.mods.timing].good,
      sections: this.sectionList(),
      progress: this.progress(),
      beat: (time - this.first) / this.beat,
      still: settings.reducedMotion,
      noFail: this.mods.noFail,
      clock: this.clockTime,
      mood: this.mood(layout),
      hint,
      milestone: this.milestone,
    };
    this.highway.render(ctx, {
      layout,
      palette,
      time,
      speed: scrollSpeed(app.settings.speed) * travelStretch(layout),
      beats: this.timeline.beats,
      states: this.run.judge.states,
      cursor: this.run.judge.cursor,
      down: this.holders.map(h => h.size > 0),
      keys: app.settings.keys,
      noteStyle: app.progress.notes,
      fade: this.mods.fade,
      banner: this.banner && {
        text: this.banner.text,
        alpha: 0.34 * Math.min(1, (1.3 - this.banner.age) * 3),
      },
      combo: this.run.tally.combo,
      pulse: settings.reducedMotion || !settings.flashes ? 0 : this.pulse(time),
    });

    if (tall) this.hud.crowdFront(ctx, hud);
    this.hud.render(ctx, hud);
    const quit = this.spec.kind === 'practice' ? 'DONE' : 'LEAVE';
    drawQuit(ctx, palette, quit, tall);
    const until = this.first - time;
    drawNotices(ctx, palette, {
      cx: layout.x + layout.w * 2,
      kick: this.kick,
      still: settings.reducedMotion,
      count:
        until > 0 && until <= this.countBeats * this.beat + 0.05
          ? Math.ceil(until / this.beat)
          : null,
      resumingIn:
        this.resumeAt > time + 0.05
          ? Math.ceil((this.resumeAt - time) / this.beat)
          : null,
      lastLoop: this.spec.kind === 'practice' ? this.lastLoop : null,
      tall: tall ? { height: layout.height, top: layout.top } : undefined,
    });
    tooth(ctx, app.tall ?? H);
    if (this.run.failed && this.spec.kind === 'song') {
      const span = this.timeline.end - this.first;
      const through = (100 * (this.songTime - this.first)) / span;
      drawFailPoster(
        ctx,
        palette,
        Math.max(0, Math.round(through)),
        this.run.tally,
        app.tall ?? H
      );
      this.menu.render(ctx);
    }
  }

  /** 1 as a beat falls, quickly gone; the downbeat the strongest. */
  private pulse(time: number): number {
    const beats = this.timeline.beats;
    let low = 0;
    let high = beats.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (beats[mid].t <= time) low = mid + 1;
      else high = mid;
    }
    const last = beats[low - 1];
    if (!last) return 0;
    const left = Math.max(0, 1 - (time - last.t) / this.beat);
    return left * left * left * (last.down ? 1 : 0.55);
  }

  private mood(layout: LaneLayout) {
    return {
      cheer: this.cheer,
      // Heads jump under the lane that was just hit.
      hop: (x: number) =>
        this.hops[
          Math.max(
            0,
            Math.min(LANES - 1, Math.floor((x - layout.x) / layout.w))
          )
        ],
    };
  }

  private tag(song: SongDef): string {
    const { spec } = this;
    if (spec.kind === 'endless') {
      return `REMIX ${Math.max(1, this.blockNumber())}  /  ${this.remix?.blocks[Math.max(0, this.blockNumber() - 1)]?.bpm ?? song.bpm} BPM`;
    }
    const level = song.level[spec.difficulty];
    if (spec.kind === 'practice') {
      return `PRACTICE ${Math.round(spec.rate * 100)}%`;
    }
    return `${spec.difficulty.toUpperCase()}  ${level}${spec.gig ? `  /  ${spec.gig.index + 1} OF 3` : ''}`;
  }

  private sectionList() {
    return this.timeline.sections.map((s, i) => ({
      label: this.remix ? songById(s.songId).title : s.label,
      state:
        i < this.sectionAt
          ? ('done' as const)
          : i === Math.max(0, this.sectionAt)
            ? ('now' as const)
            : ('next' as const),
    }));
  }

  private progress(): number {
    if (this.remix) {
      const span = this.section();
      return span
        ? Math.max(
            0,
            Math.min(1, (this.songTime - span.start) / (span.end - span.start))
          )
        : 0;
    }
    return Math.max(
      0,
      Math.min(
        1,
        (this.songTime - this.first) / (this.timeline.end - this.first)
      )
    );
  }
}

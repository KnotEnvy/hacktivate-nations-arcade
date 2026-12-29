/** Menu music: the chorus of whichever record is being looked at, on a loop. */
import { compileSong, type Timeline } from '../content/compile';
import { songById } from '../content/songs';
import type { AudioClock } from './clock';
import { Transport } from './clock';
import type { AudioRig } from './rig';

/** Wait this long on a record before cueing it, so browsing stays quiet. */
const SETTLE = 0.35;
const LEVEL = 0.7;

export class Jukebox {
  private readonly transport = new Transport();
  private readonly timelines = new Map<string, Timeline>();
  private playing: string | null = null;
  private wanted: string | null = null;
  private wait = 0;
  private from = 0;
  private until = 0;
  /** Beats since the cue started; keeps counting when silent. */
  position = 0;
  private bpm = 100;

  constructor(
    private readonly rig: AudioRig,
    private readonly clock: AudioClock
  ) {}

  request(songId: string | null): void {
    if (songId === this.wanted) return;
    this.wanted = songId;
    this.wait = this.playing ? SETTLE : 0.15;
  }

  private timeline(songId: string): Timeline {
    let timeline = this.timelines.get(songId);
    if (!timeline) {
      timeline = compileSong(songById(songId));
      this.timelines.set(songId, timeline);
    }
    return timeline;
  }

  private cue(songId: string): void {
    const timeline = this.timeline(songId);
    const at = timeline.sections.findIndex(
      s => s.kind === 'chorus' || s.kind === 'drop'
    );
    const first = timeline.sections[Math.max(0, at)];
    // The hook plus whatever follows it, then round again.
    const last = timeline.sections[Math.max(0, at) + 1] ?? first;
    this.from = first.start;
    this.until = last.end;
    this.bpm = songById(songId).bpm;
    this.playing = songId;
    this.transport.start(this.clock.sync(), this.from, 0.15);
    this.rig.play(timeline, this.from, LEVEL);
    this.rig.setTempo(first.beat, this.clock.now());
  }

  update(dt: number): void {
    if (this.wanted !== this.playing) {
      this.wait -= dt;
      if (this.wait <= 0) {
        if (this.wanted) this.cue(this.wanted);
        else this.stop();
      }
    }
    if (!this.playing) {
      this.position += (dt * this.bpm) / 60;
      return;
    }
    const t = this.transport.songTime(this.clock.now());
    if (t > this.until) {
      this.cue(this.playing);
      return;
    }
    this.rig.pump(t, s => this.transport.audioTime(s));
    this.position = ((t - this.rig.latency() - this.from) * this.bpm) / 60;
  }

  /** 1 on the beat, falling away before the next. */
  get pulse(): number {
    const phase = this.position - Math.floor(this.position);
    return Math.max(0, 1 - phase * 3);
  }

  /** Silence, and forget what was asked for. */
  stop(): void {
    if (this.playing) this.rig.stop();
    this.playing = null;
    this.wanted = null;
  }

  /** The sound has been taken away (pause): start over when next asked. */
  drop(): void {
    if (this.playing) this.rig.stop();
    this.playing = null;
    this.wait = 0.1;
  }
}

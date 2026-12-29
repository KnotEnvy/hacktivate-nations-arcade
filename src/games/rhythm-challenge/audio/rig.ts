/**
 * The game's one door to sound: its own band for music, the shell's effects
 * player for short sounds, and the platform's background music kept quiet.
 */
import type { Services } from '@/lib/types';
import type { SfxRecipe } from '@/services/sfxSynth';
import type { Timeline } from '../content/compile';
import { LOOKAHEAD, Scheduler } from './scheduler';
import { MIX_DELAY, Synth } from './synth';

export class AudioRig {
  private synth: Synth | null = null;
  private scheduler: Scheduler | null = null;
  private context: AudioContext | null = null;

  constructor(private readonly audio: Services['audio']) {}

  time(): number {
    return this.audio.getAudioTime?.() ?? performance.now() / 1000;
  }

  /** Seconds from scheduling a music event to hearing it. */
  latency(): number {
    const output = this.audio.getOutputLatency?.() ?? 0;
    return output + (this.synth ? MIX_DELAY : 0);
  }

  /** The hub's own soundtrack must never play over a song. */
  silencePlatform(): void {
    if (this.audio.getCurrentTrackName?.()) this.audio.stopMusic?.(0.1);
  }

  private output() {
    const output = this.audio.getOutput?.() ?? null;
    if (output && output.context.state === 'suspended') {
      void output.context.resume?.();
    }
    return output;
  }

  /** Music follows the player's music slider, easing toward full. */
  private musicLevel(): number {
    return Math.sqrt(this.audio.getMusicVolume?.() ?? 0.4);
  }

  /** Begin queuing `timeline` from `songTime`, replacing whatever played. */
  play(timeline: Timeline, songTime: number, volume = 1): void {
    this.stop();
    const output = this.output();
    if (!output) return;
    this.context = output.context;
    this.synth = new Synth(output.context, output.destination, {
      volume: this.musicLevel() * volume,
    });
    this.scheduler = new Scheduler(timeline.events);
    this.scheduler.seek(songTime);
  }

  /** Queue the next stretch. `toAudio` maps song seconds to audio seconds. */
  pump(songTime: number, toAudio: (songTime: number) => number): void {
    if (!this.synth || !this.scheduler || !this.context) return;
    this.scheduler.schedule(
      this.synth,
      songTime + LOOKAHEAD,
      toAudio,
      this.context.currentTime
    );
  }

  setTempo(beatSeconds: number, when: number): void {
    this.synth?.setTempo(beatSeconds, when);
  }

  stop(fade?: number): void {
    this.synth?.close(fade);
    this.synth = null;
    this.scheduler = null;
  }

  duckLead(ducked: boolean): void {
    this.synth?.duckLead(ducked);
  }

  sfx(recipe: SfxRecipe, volume = 1, rate = 1, pan = 0): void {
    this.audio.playSfx?.(recipe, { volume, rate, pan });
  }

  /** A metronome tick placed exactly on the audio clock. */
  sfxAt(recipe: SfxRecipe, when: number, volume = 1): void {
    this.audio.playSfx?.(recipe, { volume, when });
  }
}

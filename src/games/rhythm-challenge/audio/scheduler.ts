/** Look-ahead scheduling of a timeline's events onto the audio clock. */
import type { SongEvent } from '../content/compile';
import { songById } from '../content/songs';
import type { Synth } from './synth';

/** How far ahead notes are queued: long enough to ride out a slow frame. */
export const LOOKAHEAD = 0.3;

export function playEvent(
  synth: Synth,
  event: SongEvent,
  when: number,
  dur: number,
  voice = 0
): void {
  const song = songById(event.song);
  const vel = event.vel * song.gain;
  if (event.type === 'drum') {
    synth.drum(event.kind, when, vel);
    return;
  }
  switch (event.voice) {
    case 'lead':
      synth.lead(song.lead, event.midi, when, dur, vel);
      break;
    case 'bass':
      synth.bass(song.bass, event.midi, when, dur, vel);
      break;
    case 'comp':
      synth.comp(song.comp, event.midi, when, dur, vel, voice);
      break;
    case 'pad':
      synth.pad(song.pad, event.midi, when, dur, vel * 2);
      break;
    case 'arp':
      synth.arp(event.midi, when, dur, song.comp === 'chip', vel * 2);
      break;
  }
}

export class Scheduler {
  private index = 0;
  private lastComp = '';
  private voice = 0;

  /** `events` must be in time order; more may be appended at the end. */
  constructor(private readonly events: SongEvent[]) {}

  /** Position the cursor so playback starts at `songTime`. */
  seek(songTime: number): void {
    this.index = 0;
    while (
      this.index < this.events.length &&
      this.events[this.index].t < songTime - 1e-4
    ) {
      this.index++;
    }
  }

  /**
   * Queue everything due before `horizon` (song seconds). `toAudio` converts
   * song time to audio time; `now` is the audio time.
   */
  schedule(
    synth: Synth,
    horizon: number,
    toAudio: (songTime: number) => number,
    now: number
  ): void {
    while (
      this.index < this.events.length &&
      this.events[this.index].t < horizon
    ) {
      const event = this.events[this.index++];
      let when = toAudio(event.t);
      let dur = event.type === 'note' ? event.dur : 0;
      if (when < now) {
        // Too late to start on time: drop hits, pick up anything still ringing.
        if (now - when > 0.06 && when + dur < now + 0.25) continue;
        dur = Math.max(0.1, dur - (now - when));
        when = now;
      }
      if (event.type === 'note' && event.voice === 'comp') {
        const key = event.t.toFixed(4);
        this.voice = key === this.lastComp ? this.voice + 1 : 0;
        this.lastComp = key;
      }
      playEvent(synth, event, when, dur, this.voice);
    }
  }
}

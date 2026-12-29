/**
 * The audio clock is the only clock the game keeps time by. Browsers advance
 * `currentTime` in blocks, so it is read alongside the high-resolution timer
 * and smoothed; input events are placed on it by their own timestamps.
 */
export class AudioClock {
  private offset: number | null = null;

  constructor(
    private readonly audio: () => number,
    private readonly perf: () => number = () => performance.now() / 1000
  ) {}

  /** Call once a frame. Returns the audio time now. */
  sync(): number {
    const perf = this.perf();
    const measured = this.audio() - perf;
    // A stopped or restarted context shows up as a jump: follow it at once.
    if (this.offset === null || Math.abs(measured - this.offset) > 0.04) {
      this.offset = measured;
    } else {
      this.offset += (measured - this.offset) * 0.04;
    }
    return perf + this.offset;
  }

  now(): number {
    return this.offset === null ? this.sync() : this.perf() + this.offset;
  }

  /** Audio time of an input stamped `stamp` seconds on the performance timer. */
  at(stamp: number): number {
    const now = this.now();
    const age = this.perf() - stamp;
    // Events queue through a hitching frame and keep their own time. A stamp
    // from the future or long ago is a different timebase: ignore it.
    return age >= 0 && age < 0.7 ? now - age : now;
  }
}

/** Where song time sits on the audio clock. */
export class Transport {
  private origin = 0;

  /** Play from `from` seconds into the song, starting `lead` seconds from now. */
  start(now: number, from = 0, lead = 0.12): void {
    this.origin = now + lead - from;
  }

  songTime(audioTime: number): number {
    return audioTime - this.origin;
  }

  audioTime(songTime: number): number {
    return this.origin + songTime;
  }
}

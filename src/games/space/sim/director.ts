// Paces a wave. A squad arrives after its wait if there is room, at once if
// the sky is clear, and in any case before the wait doubles: the player is
// never left staring at an empty screen.
import type { Squad, Wave } from '../data/stages';
import { spawnSquad } from './enemies';
import type { World } from './world';

const CLEAR_SKY_BEAT = 0.3;
/** A stage opens on its title alone; the first squadron waits for it. */
export const TITLE_HOLD = 2.6;
const BUSY_COUNT = 9;

export class Director {
  private queue: Squad[] = [];
  private since = 0;
  private storm = false;
  private stormClock = 0;
  private hold = 0;

  load(wave: Wave, hold = 0): void {
    this.hold = hold;
    this.queue = [...wave.squads];
    this.since = 0;
    this.storm = wave.storm === true;
    this.stormClock = 2.5;
  }

  get done(): boolean {
    return this.queue.length === 0;
  }

  update(w: World, dt: number): void {
    if (this.hold > 0) {
      this.hold -= dt;
      return;
    }
    this.since += dt;
    if (this.storm && (this.queue.length > 0 || w.enemies.length > 0)) {
      this.strike(w, dt);
    }
    const next = this.queue[0];
    if (!next) return;
    const clear = w.enemies.length === 0;
    const ready = this.since >= next.wait && w.enemies.length < BUSY_COUNT;
    if (
      (clear && this.since >= Math.min(next.wait, CLEAR_SKY_BEAT)) ||
      ready ||
      this.since >= next.wait * 2.5 + 2
    ) {
      this.queue.shift();
      this.since = 0;
      spawnSquad(w, next);
    }
  }

  private strike(w: World, dt: number): void {
    this.stormClock -= dt;
    if (this.stormClock > 0) return;
    this.stormClock = 2.8;
    // One column near the player, one elsewhere: move, but there is room.
    const near = w.player.x + (w.rng() - 0.5) * 90;
    const far = (near + 250 + w.rng() * 300) % 800;
    for (const x of [near, far]) {
      w.hazards.push({ x, width: 54, warn: 1.1, live: 0.35, fromY: 0 });
      w.emit({ type: 'warn', x });
    }
  }
}

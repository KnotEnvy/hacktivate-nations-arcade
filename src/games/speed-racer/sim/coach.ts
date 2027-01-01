// Teaches by doing: one short line when the thing it describes is on screen,
// gone as soon as the driver does it.

import type { Race } from './race';
import { segmentAt } from './track';

export interface Lesson {
  id: string;
  text: string;
  keys: [keyboard: string, touch: string];
  when: (race: Race) => boolean;
  done: (race: Race) => boolean;
}

const SHOW_FOR = 5;

export const LESSONS: readonly Lesson[] = [
  {
    id: 'dock',
    text: 'Drive up the truck’s ramp',
    keys: ['Steer with Left and Right', 'Steer with the stick'],
    when: r => r.cars.some(c => c.kind === 'van' && c.z - r.player.z < 70 && c.z > r.player.z),
    done: r => r.stats.van_pickups > 0,
  },
  {
    id: 'weapon',
    text: 'Special weapon loaded',
    keys: ['Press Q to use it', 'Tap Weapon to use it'],
    when: r => r.weapon !== null,
    done: r => r.stats.powerups_used > 0,
  },
  {
    id: 'civilian',
    text: 'Plain cars are civilians',
    keys: ['Don’t shoot them', 'Don’t shoot them'],
    when: r => r.cars.some(c => c.kind === 'civilian' && c.z - r.player.z < 110 && c.z > r.player.z),
    done: () => false,
  },
  {
    id: 'fire',
    text: 'Red arrows mean trouble',
    keys: ['Hold Space to fire', 'Hold Fire to shoot'],
    when: r => r.cars.some(c => c.kind !== 'civilian' && c.kind !== 'van' && c.z - r.player.z < 130 && c.z > r.player.z),
    done: r => r.stats.enemies_destroyed > 0,
  },
  {
    id: 'drift',
    text: 'Drift the bend, then let go',
    keys: ['Hold C while steering', 'Hold Drift while steering'],
    when: r => r.player.speed > 240 && Math.abs(segmentAt(r.track, r.player.z + 40).curve) > 0.008,
    done: r => r.player.turbo > 0,
  },
  {
    id: 'nitro',
    text: 'Nitro is ready',
    keys: ['Press X to boost', 'Tap Boost'],
    when: r => r.player.nitro >= 0.5 && r.stats.distance > 900,
    done: r => r.player.boosting,
  },
];

export class Coach {
  private readonly seen = new Set<string>();
  private current: Lesson | null = null;
  private age = 0;
  private rest = 0;

  reset(): void {
    this.seen.clear();
    this.current = null;
    this.age = this.rest = 0;
  }

  update(dt: number, race: Race): { lesson: Lesson; alpha: number } | null {
    if (race.phase !== 'race') return null;
    if (!this.current) {
      if ((this.rest -= dt) > 0) return null;
      this.current = LESSONS.find(l => !this.seen.has(l.id) && !l.done(race) && l.when(race)) ?? null;
      this.age = 0;
      if (!this.current) return null;
      this.seen.add(this.current.id);
    }
    this.age += dt;
    const lesson = this.current;
    if (this.age > SHOW_FOR || lesson.done(race)) {
      this.current = null;
      this.rest = 1.2;
      return null;
    }
    return { lesson, alpha: Math.min(1, this.age * 4, (SHOW_FOR - this.age) * 3) };
  }
}

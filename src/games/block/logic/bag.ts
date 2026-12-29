import { KINDS, type Kind } from './pieces';

/** Deals all seven shapes in a shuffled order before any repeats. */
export class Bag {
  private readonly queue: Kind[] = [];

  constructor(private readonly rng: () => number) {}

  private fill(n: number): void {
    while (this.queue.length < n) {
      const set: Kind[] = [...KINDS];
      for (let i = set.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [set[i], set[j]] = [set[j], set[i]];
      }
      this.queue.push(...set);
    }
  }

  next(): Kind {
    this.fill(1);
    return this.queue.shift()!;
  }

  peek(n: number): Kind[] {
    this.fill(n);
    return this.queue.slice(0, n);
  }
}

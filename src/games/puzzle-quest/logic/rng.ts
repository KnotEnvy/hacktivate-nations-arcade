// Seeded randomness whose whole state is one number, so a saved battle resumes
// with the same gems still to fall.

export interface Rng {
  state: number;
}

export const makeRng = (seed: number): Rng => ({ state: seed >>> 0 });

export function nextFloat(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  const a = rng.state;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const nextInt = (rng: Rng, n: number): number =>
  Math.floor(nextFloat(rng) * n);

export const pick = <T>(rng: Rng, items: readonly T[]): T =>
  items[nextInt(rng, items.length)];

export function shuffle<T>(rng: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Takes `count` distinct items (fewer if the list is short). */
export const sample = <T>(rng: Rng, items: readonly T[], count: number): T[] =>
  shuffle(rng, [...items]).slice(0, count);

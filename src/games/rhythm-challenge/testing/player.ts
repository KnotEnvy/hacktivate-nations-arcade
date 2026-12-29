/** A simulated player with shaky hands, for balance and exploit checks. */
import { createRng } from '@/games/shared/fx/juice';
import { LANES, type ChartNote, type Difficulty } from '../chart/types';
import { Performance } from '../systems/performance';
import { DEFAULT_MODS, type Modifiers } from '../systems/score';
import { chartOf } from './stage';

export interface Hands {
  /** Standard deviation of strike timing, seconds. */
  sigma: number;
  /** Typical lateness, seconds. */
  bias?: number;
  /** Share of notes never attempted. */
  skip?: number;
  /** Hammer every lane this often instead of reading the chart. */
  mash?: number;
}

interface Motion {
  t: number;
  lane: number;
  down: boolean;
}

function motions(
  notes: ChartNote[],
  hands: Hands,
  rng: () => number
): Motion[] {
  const out: Motion[] = [];
  const wobble = () =>
    (hands.bias ?? 0) +
    hands.sigma *
      Math.sqrt(-2 * Math.log(1 - rng())) *
      Math.cos(2 * Math.PI * rng());
  for (const note of notes) {
    if (rng() < (hands.skip ?? 0)) continue;
    let lane = note.lane;
    out.push({ t: note.t + wobble(), lane, down: true });
    for (const p of note.path) {
      const t = p.t + wobble();
      out.push({ t, lane: p.lane, down: true });
      out.push({ t: t + 0.01, lane, down: false });
      lane = p.lane;
    }
    const lift = note.kind === 'tap' ? 0.05 : 0.03;
    out.push({ t: note.end + lift, lane, down: false });
  }
  return out.sort((a, b) => a.t - b.t || Number(a.down) - Number(b.down));
}

function hammering(end: number, every: number): Motion[] {
  const out: Motion[] = [];
  for (let t = 0; t < end; t += every) {
    for (let lane = 0; lane < LANES; lane++) {
      out.push({ t, lane, down: true });
      out.push({ t: t + every / 2, lane, down: false });
    }
  }
  return out;
}

/** Play `queue` against a performance at 60 frames a second. */
export function drive(
  run: Performance,
  queue: Motion[],
  until: () => boolean
): void {
  const held = new Set<number>();
  let next = 0;
  for (let t = -1; !until() && !run.failed; t += 1 / 60) {
    while (next < queue.length && queue[next].t <= t) {
      const m = queue[next++];
      if (m.down) {
        held.add(m.lane);
        run.press(m.lane, m.t);
      } else {
        held.delete(m.lane);
        run.release(m.lane, m.t);
      }
    }
    run.update(t - 0.03, lane => held.has(lane));
    if (t > 600) throw new Error('the song never ended');
  }
}

export function perform(
  songId: string,
  difficulty: Difficulty,
  hands: Hands,
  mods: Partial<Modifiers> = {}
) {
  const { timeline, notes } = chartOf(songId, difficulty);
  const run = new Performance({
    kind: 'song',
    songId,
    difficulty,
    mods: { ...DEFAULT_MODS, ...mods },
    timeline,
    notes,
  });
  const rng = createRng(songId.length * 97 + notes.length);
  const queue = hands.mash
    ? hammering(timeline.end, hands.mash)
    : motions(notes, hands, rng);
  let frames = 0;
  drive(run, queue, () => ++frames > (timeline.end + 3) * 60);
  return run;
}

export { motions };

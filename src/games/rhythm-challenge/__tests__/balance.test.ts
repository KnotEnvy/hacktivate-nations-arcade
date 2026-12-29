import { createRng } from '@/games/shared/fx/juice';
import { SONGS } from '../content/songs';
import { Remix } from '../systems/endless';
import { Performance } from '../systems/performance';
import { accuracy, DEFAULT_MODS, gradeOf, SONG_POINTS } from '../systems/score';
import { drive, motions, perform, type Hands } from '../testing/player';

const beginner: Hands = { sigma: 0.065, bias: 0.02, skip: 0.08 };
const regular: Hands = { sigma: 0.035 };
const expert: Hands = { sigma: 0.018 };

describe.each(SONGS.map(s => s.id))('%s', id => {
  it('lets a beginner through Easy and rewards practice above that', () => {
    const first = perform(id, 'easy', beginner);
    expect(first.failed).toBe(false);
    expect(accuracy(first.tally)).toBeGreaterThan(62);

    const second = perform(id, 'normal', regular);
    expect(second.failed).toBe(false);
    expect(accuracy(second.tally)).toBeGreaterThan(84);

    const third = perform(id, 'hard', expert);
    expect(third.failed).toBe(false);
    expect(['S', 'S+']).toContain(gradeOf(third.tally));
  });
});

describe('skill pays', () => {
  it('orders the same chart by how well it was played', () => {
    const scores = [beginner, regular, expert].map(
      hands =>
        perform('neon-overprint', 'hard', hands, { noFail: true }).tally.score
    );
    expect(scores[1]).toBeGreaterThan(scores[0] * 1.3);
    expect(scores[2]).toBeGreaterThan(scores[1]);
    expect(scores[2]).toBeLessThanOrEqual(SONG_POINTS.hard);
  });

  it('gives mashing nothing, with or without the safety net', () => {
    for (const mash of [0.1, 0.2]) {
      const hammer: Hands = { sigma: 0, mash };
      expect(perform('neon-overprint', 'easy', hammer).failed).toBe(true);
      const safe = perform('neon-overprint', 'hard', hammer, { noFail: true });
      expect(safe.tally.score).toBeLessThan(SONG_POINTS.hard * 0.05);
      expect(gradeOf(safe.tally)).toBe('D');
    }
  });

  it('walks the crowd out on someone who only half turns up', () => {
    expect(
      perform('tidewater', 'normal', { sigma: 0.04, skip: 0.8 }).failed
    ).toBe(true);
    expect(
      perform('tidewater', 'normal', { sigma: 0.04, skip: 1 }, { noFail: true })
        .failed
    ).toBe(false);
  });
});

describe('the endless mix', () => {
  it('keeps building for as long as it is played', () => {
    const remix = new Remix(SONGS, 'normal', 5);
    const notes = [...remix.next(), ...remix.next()];
    const run = new Performance({
      kind: 'endless',
      songId: 'remix',
      difficulty: 'normal',
      mods: DEFAULT_MODS,
      timeline: remix.timeline,
      notes,
      feed: () => {
        const more = remix.next();
        queue.push(...motions(more, regular, rng));
        return more;
      },
    });
    const rng = createRng(11);
    const queue = motions(notes, regular, rng);
    let frames = 0;
    drive(run, queue, () => ++frames > 240 * 60);

    expect(run.failed).toBe(false);
    expect(run.blocks).toBeGreaterThan(8);
    expect(accuracy(run.tally)).toBeGreaterThan(84);
    // Each new stretch begins where the last one ended.
    const sections = remix.timeline.sections;
    sections.slice(1).forEach((s, i) => {
      expect(s.start).toBeCloseTo(sections[i].end, 6);
    });
  });
});

import { compileChart } from '../chart/compile';
import {
  DIFFICULTIES,
  handOf,
  laneAt,
  type ChartNote,
  type Difficulty,
} from '../chart/types';
import { compileSong } from '../content/compile';
import { SONGS } from '../content/songs';
import type { SongDef } from '../content/types';

const chartFor = (song: SongDef, difficulty: Difficulty) =>
  compileChart(compileSong(song), difficulty, {
    lanes: span => song.sections[span.id].lanes?.[difficulty],
  });

const MIN_JACK: Record<Difficulty, number> = {
  easy: 0.5,
  normal: 0.28,
  hard: 0.16,
};

/** Every moment a hand is asked for something, as lane + time span. */
const grips = (note: ChartNote) => {
  const stops = [{ t: note.t, lane: note.lane }, ...note.path];
  return stops.map((stop, i) => ({
    lane: stop.lane,
    from: stop.t,
    to: stops[i + 1]?.t ?? note.end,
    id: note.id,
  }));
};

describe('charts', () => {
  describe.each(SONGS.map(s => [s.id, s] as const))('%s', (_id, song) => {
    const timeline = compileSong(song);
    const charts = Object.fromEntries(
      DIFFICULTIES.map(d => [d, chartFor(song, d)])
    ) as Record<Difficulty, ChartNote[]>;

    it('gets harder with each difficulty', () => {
      const { easy, normal, hard } = charts;
      expect(easy.length).toBeGreaterThan(40);
      expect(normal.length).toBeGreaterThan(easy.length * 1.2);
      expect(hard.length).toBeGreaterThan(normal.length * 1.2);
      expect(easy.length / timeline.end).toBeLessThan(2.1);
      expect(hard.length / timeline.end).toBeLessThan(6.5);
    });

    it('only asks for strikes where the song has a note or a drum', () => {
      const onsets = new Set(timeline.events.map(e => Math.round(e.t * 1000)));
      for (const note of Object.values(charts).flat()) {
        expect(onsets).toContain(Math.round(note.t * 1000));
      }
    });

    it.each(DIFFICULTIES)('is fair to two hands on %s', difficulty => {
      const notes = charts[difficulty];
      const all = notes.flatMap(grips);
      const problems: string[] = [];
      notes.forEach((note, i) => {
        if (note.lane < 0 || note.lane > 3) problems.push('lane');
        if (i && note.t < notes[i - 1].t) problems.push('order');
        if (note.kind !== 'tap' && note.end <= note.t + 0.25) {
          problems.push(`short hold at ${note.t}`);
        }
      });
      for (const a of all) {
        for (const b of all) {
          if (a === b || a.id === b.id || b.from < a.from) continue;
          if (handOf(a.lane) === handOf(b.lane) && b.from < a.to + 0.001) {
            problems.push(`hand ${handOf(a.lane)} doubled at ${b.from}`);
          }
          if (
            a.lane === b.lane &&
            b.from - a.to < MIN_JACK[difficulty] - 0.001
          ) {
            problems.push(`jack in lane ${a.lane} at ${b.from.toFixed(2)}`);
          }
          if (difficulty === 'easy' && b.from > a.from && b.from < a.to) {
            problems.push(`tap under a hold at ${b.from}`);
          }
        }
      }
      expect(problems.slice(0, 5)).toEqual([]);
    });

    it('uses every lane on every difficulty', () => {
      for (const difficulty of DIFFICULTIES) {
        expect(new Set(charts[difficulty].map(n => n.lane)).size).toBe(4);
      }
    });
  });

  it('asks for holds everywhere, chords and slides beyond easy', () => {
    const all = (d: Difficulty) => SONGS.flatMap(s => chartFor(s, d));
    for (const d of DIFFICULTIES) {
      expect(all(d).some(n => n.kind === 'hold')).toBe(true);
    }
    expect(all('easy').some(n => n.kind === 'slide')).toBe(false);
    for (const d of ['normal', 'hard'] as const) {
      expect(all(d).some(n => n.kind === 'slide')).toBe(true);
      expect(all(d).some(n => n.chord)).toBe(true);
    }
  });

  it('charts a repeated chorus the same way both times', () => {
    const song = SONGS[0];
    const timeline = compileSong(song);
    const notes = chartFor(song, 'normal');
    const [first, second] = timeline.sections.filter(s => s.id === 'chorus');
    const shape = (from: number, to: number) =>
      notes
        .filter(n => n.t >= from + 1 && n.t < to - 1)
        .map(n => `${(n.t - from).toFixed(2)}:${laneAt(n, n.t)}`);
    expect(shape(second.start, second.end)).toEqual(
      shape(first.start, first.end)
    );
  });
});

import { compileSong } from '../content/compile';
import { SONGS } from '../content/songs';
import { pitchClass, SCALES } from '../content/theory';

describe('songs', () => {
  it('has at least eight, in clearly different styles and tempos', () => {
    expect(SONGS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(SONGS.map(s => s.style)).size).toBe(SONGS.length);
    expect(new Set(SONGS.map(s => s.bpm)).size).toBe(SONGS.length);
    expect(new Set(SONGS.map(s => s.id)).size).toBe(SONGS.length);
  });

  describe.each(SONGS.map(s => [s.id, s] as const))('%s', (_id, song) => {
    const timeline = compileSong(song);

    it('runs 75 to 120 seconds with a full form', () => {
      expect(timeline.end).toBeGreaterThanOrEqual(75);
      expect(timeline.end).toBeLessThanOrEqual(120);
      const kinds = new Set(timeline.sections.map(s => s.kind));
      for (const kind of ['intro', 'bridge', 'outro']) {
        expect(kinds).toContain(kind);
      }
      expect(kinds.has('chorus') || kinds.has('drop')).toBe(true);
    });

    it('has melody, bass, drums and at least one fill', () => {
      const voices = new Set(
        timeline.events.map(e => (e.type === 'note' ? e.voice : e.kind))
      );
      for (const voice of ['lead', 'bass', 'kick']) {
        expect(voices).toContain(voice);
      }
      expect(timeline.events.some(e => e.type === 'drum' && e.fill)).toBe(true);
    });

    it('keeps the melody inside the key or the chord of its bar', () => {
      const scale = new Set(
        SCALES[song.mode].map(i => (i + pitchClass(song.key)) % 12)
      );
      const strays = timeline.events.flatMap(e => {
        if (e.type !== 'note' || e.voice !== 'lead') return [];
        const bar = [...timeline.bars].reverse().find(b => b.t <= e.t + 1e-6)!;
        const pc = e.midi % 12;
        const inChord = bar.chord.intervals.some(
          i => (bar.chord.root + i) % 12 === pc
        );
        return scale.has(pc) || inChord
          ? []
          : [`bar ${timeline.bars.indexOf(bar) + 1} ${bar.chord.name}: ${pc}`];
      });
      expect(strays).toEqual([]);
    });

    it('keeps every event inside the song', () => {
      for (const e of timeline.events) {
        expect(e.t).toBeGreaterThanOrEqual(0);
        expect(e.t).toBeLessThan(timeline.end);
      }
    });
  });
});

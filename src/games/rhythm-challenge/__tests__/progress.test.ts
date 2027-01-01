import { SONGS } from '../content/songs';
import { DEFAULT_KEYS, parseSettings } from '../state/device';
import {
  freshProgress,
  parseProgress,
  recordSong,
  songUnlocked,
  venueUnlocked,
} from '../state/progress';
import { calibrate } from '../systems/calibration';

const result = (songId: string, score: number, accuracy = 91) => ({
  songId,
  difficulty: 'easy' as const,
  score,
  accuracy,
  grade: 'A' as const,
  fullCombo: false,
});

describe('the save', () => {
  it('survives anything it might be handed', () => {
    const damaged: unknown[] = [
      null,
      undefined,
      7,
      'records',
      [],
      { records: null, tour: 'x', fans: -3, stock: 'kraft' },
      { records: { 'paper-lantern:easy': 'gold', nonsense: {} } },
      { fans: Infinity, endlessBest: NaN, difficulty: 'brutal' },
    ];
    for (const raw of damaged) {
      const out = parseProgress(raw);
      expect(out).toMatchObject({ fans: 0, stock: 'song', records: {} });
      expect(out.difficulty).toBe('easy');
    }
    const half = parseProgress({
      records: { 'paper-lantern:hard': { score: 12.7, grade: 99 } },
    });
    expect(half.records['paper-lantern:hard']).toEqual({
      score: 13,
      accuracy: 0,
      grade: 5,
      fullCombo: false,
    });
  });

  it('comes back from storage as it went in, keeping the best', () => {
    const p = freshProgress();
    recordSong(p, result('tidewater', 8000, 93));
    const again = recordSong(p, result('tidewater', 5000, 70));
    expect(again.newBest).toBe(false);
    expect(p.records['tidewater:easy']).toMatchObject({
      score: 8000,
      accuracy: 93,
    });
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('calls nothing a new best until there is a score', () => {
    const p = freshProgress();
    expect(recordSong(p, result('tidewater', 0, 0)).newBest).toBe(false);
    expect(recordSong(p, result('tidewater', 0, 0)).newBest).toBe(false);
    expect(recordSong(p, result('tidewater', 10, 1)).newBest).toBe(true);
  });

  it('opens the headline records after three songs', () => {
    const p = freshProgress();
    const headline = SONGS[SONGS.length - 1].id;
    expect(songUnlocked(p, headline)).toBe(false);
    expect(venueUnlocked(p, 1)).toBe(false);
    recordSong(p, result(SONGS[0].id, 100));
    recordSong(p, result(SONGS[1].id, 100));
    const reward = recordSong(p, result(SONGS[2].id, 100));
    expect(songUnlocked(p, headline)).toBe(true);
    expect(reward.unlocked.join()).toContain('New record');
  });
});

describe('this machine’s settings', () => {
  it('refuses key sets that would trap the player', () => {
    for (const keys of [
      ['KeyA', 'KeyA', 'KeyB', 'KeyC'],
      ['Escape', 'KeyF', 'KeyJ', 'KeyK'],
      ['KeyA'],
      'DFJK',
    ]) {
      expect(parseSettings({ keys }).keys).toEqual(DEFAULT_KEYS);
    }
    expect(
      parseSettings({ speed: 99, inputOffset: 4, visualOffset: 'x' })
    ).toMatchObject({ speed: 10, inputOffset: 0.35, visualOffset: 0 });
  });

  it('reads a steady habit out of uneven taps and ignores wild ones', () => {
    const taps = [
      0.08, 0.09, 0.07, 0.085, 0.075, 0.08, 0.095, 0.065, 0.4, -0.3,
    ];
    expect(calibrate(taps)?.offset).toBeCloseTo(0.08, 2);
    expect(calibrate(taps)?.used).toBe(8);
    expect(calibrate(taps.slice(0, 5))).toBeNull();
  });
});

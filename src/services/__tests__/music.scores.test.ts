// The games' written music: that every score can be read, belongs to one game,
// stays in tune with its own chords, and costs no more than the music it replaced.

import { ensemble, pluck, struck } from '@/services/music/dsp';
import { TRACK_LEVELS } from '@/services/music/levels';
import { parseChord, writeRound, type Round, type Score } from '@/services/music/notation';
import { SCENE_MUSIC, THEMES, type Theme } from '@/services/music/themes';
import { DRUMS, VOICES } from '@/services/music/voices';
import { GAME_TRACK_MAPPING, TRACK_DEFINITIONS } from '@/services/ProceduralMusicEngine';
import { AVAILABLE_GAMES } from '@/data/Games';

const themes = Object.entries(THEMES as Record<string, Theme>);
const seconds = (round: Round, score: Score) => (round.beats * 60) / score.bpm;

describe('game themes', () => {
  it('gives each game music no other game has', () => {
    const primaries = AVAILABLE_GAMES.map(game => GAME_TRACK_MAPPING[game.id]?.primary);
    expect(primaries.every(name => name && TRACK_DEFINITIONS[name])).toBe(true);
    expect(new Set(primaries).size).toBe(AVAILABLE_GAMES.length);
  });

  it('keeps every name a player may have saved', () => {
    const saved = [
      'hub_sb32_intro', 'hub_welcome', 'hub_ambient', 'hub_energetic', 'action_intense', 'action_chase',
      'puzzle_focus', 'puzzle_discovery', 'arcade_retro', 'arcade_bounce', 'casual_chill', 'casual_playful',
      'epic_heroic', 'epic_tension', 'sports_competitive', 'sports_victory', 'rhythm_beat', 'rhythm_groove',
      'space_exploration', 'space_battle',
    ];
    for (const name of saved) {
      expect(TRACK_DEFINITIONS[name]).toBeDefined();
      expect(TRACK_DEFINITIONS[name].score).toBeUndefined();
    }
  });

  it('only sends scenes to music that exists', () => {
    for (const [game, names] of Object.entries(SCENE_MUSIC)) {
      expect(GAME_TRACK_MAPPING[game]).toBeDefined();
      for (const [asked, given] of Object.entries(names)) {
        expect(TRACK_DEFINITIONS[asked]).toBeDefined();
        expect(THEMES[given]).toBeDefined();
      }
    }
  });

  it('has a measured level for every track', () => {
    for (const name of Object.keys(TRACK_DEFINITIONS)) {
      expect({ name, level: typeof TRACK_LEVELS[name] }).toEqual({ name, level: 'number' });
    }
  });
});

describe.each(themes)('%s', (_id, { score }) => {
  const rounds = [0, 1, 2, 3].map(index => writeRound(score, index));

  it('fills its bars evenly and only uses instruments that exist', () => {
    for (const section of Object.values(score.sections)) {
      const bars = section.chords.split('|').length;
      for (const [part, line] of Object.entries(section.parts)) {
        expect(score.parts[part]).toBeDefined();
        expect({ part, spare: bars % line.split('|').length }).toEqual({ part, spare: 0 });
      }
    }
    for (const round of rounds) {
      expect(round.notes.every(note => note.voice in VOICES)).toBe(true);
      expect(round.hits.every(hit => hit.drum in DRUMS)).toBe(true);
      expect(round.notes.every(note => note.at >= 0 && note.at < round.beats && note.beats > 0)).toBe(true);
      expect(round.notes.every(note => note.midi >= 24 && note.midi <= 104)).toBe(true);
    }
  });

  it('goes somewhere: several sections, rests in the tune, and rounds that differ', () => {
    expect(Object.keys(score.sections).length).toBeGreaterThanOrEqual(3);
    expect(rounds[1].sections.map(s => s.name)).not.toEqual(rounds[0].sections.map(s => s.name));
    const together = seconds(rounds[0], score) + seconds(rounds[1], score);
    expect(together).toBeGreaterThan(60);
    const leads = rounds[0].notes.filter(note => score.parts[note.part].play === 'line');
    expect(leads.length).toBeGreaterThan(20);
    const silent = rounds[0].sections.filter(
      s => !leads.some(note => note.part === 'lead' && note.at >= s.at && note.at < s.at + s.beats)
    );
    expect(silent.length).toBeGreaterThan(0);
  });

  it('starts fewer sounds a second than the old tracks did', () => {
    // The old tracks for the same games averaged 26 sources a second.
    for (const round of rounds) {
      expect((round.notes.length + round.hits.length) / seconds(round, score)).toBeLessThan(27);
    }
  });
});

describe('notation', () => {
  const score: Score = {
    bpm: 120,
    key: 'C',
    scale: [0, 2, 4, 5, 7, 9, 11],
    parts: {
      lead: { play: 'line', voice: 'flute' },
      bass: { play: 'bass', voice: 'upright', gate: 1 },
      keys: { play: 'comp', voice: 'rhodes' },
    },
    sections: {
      a: { chords: 'C | G7/B', parts: { lead: "1 . 3 - | 5, #4 1' .", bass: 'R . . 5', keys: 'x . . .' } },
    },
    form: 'a, a -keys lead^',
    again: 'a',
  };

  it('reads degrees, holds, rests and marks', () => {
    const lead = writeRound(score, 0).notes.filter(note => note.part === 'lead' && note.at < 8);
    expect(lead.map(note => note.midi)).toEqual([60, 64, 55, 66, 72]);
    expect(lead.map(note => note.at)).toEqual([0, 2, 4, 5, 6]);
    expect(lead[0].beats).toBeCloseTo(2 * 0.96);
  });

  it('follows the chord in the bass, slash included', () => {
    const bass = writeRound(score, 0).notes.filter(note => note.part === 'bass' && note.at < 8);
    expect(bass.map(note => note.midi % 12)).toEqual([0, 7, 11, 2]);
  });

  it('mutes and lifts parts from the form', () => {
    const second = writeRound(score, 0).notes.filter(note => note.at >= 8);
    expect(second.some(note => note.part === 'keys')).toBe(false);
    expect(second.find(note => note.part === 'lead')?.midi).toBe(72);
  });

  it('refuses a chord it does not know', () => {
    expect(() => parseChord('H7')).toThrow('No such chord');
  });
});

describe('instruments', () => {
  const rate = 44100;
  const shapes = new WeakMap<Float32Array, Float32Array>();
  /** Strength of one frequency in the first two thirds of a second. */
  const at = (data: Float32Array, hz: number) => {
    let faded = shapes.get(data);
    if (!faded) {
      const n = Math.min(data.length, 30000);
      faded = data.slice(0, n).map((x, i) => x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)));
      shapes.set(data, faded);
    }
    const turn = 2 * Math.cos((2 * Math.PI * hz) / rate);
    let a = 0;
    let b = 0;
    for (let i = 0; i < faded.length; i++) {
      const next = faded[i] + turn * a - b;
      b = a;
      a = next;
    }
    return a * a + b * b - turn * a * b;
  };
  const cents = (hz: number, by: number) => hz * Math.pow(2, by / 1200);

  it.each([82.4, 220, 659.3, 1318.5])('plucks %p Hz in tune', hz => {
    const note = pluck(hz, rate, { ring: 2.5, bright: 0.6 });
    // True pitch beats its neighbours a few cents to either side.
    const centre = at(note, hz);
    expect(centre).toBeGreaterThan(at(note, cents(hz, 9)));
    expect(centre).toBeGreaterThan(at(note, cents(hz, -9)));
  });

  it('never clips and never goes silent', () => {
    for (const note of [
      pluck(110, rate, { ring: 1, bright: 0.3, body: 1 }),
      struck(440, rate, { modes: [[1, 1, 1]] }),
      ensemble(220, 24000, { spread: 12, harmonic: h => 1 / h }),
    ]) {
      let peak = 0;
      for (const x of note) peak = Math.max(peak, Math.abs(x));
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(1);
    }
  });
});

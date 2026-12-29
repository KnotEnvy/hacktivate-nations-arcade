/** Account progress (cloud-synced through GameSave) and what it unlocks. */
import { DIFFICULTIES, type Difficulty } from '../chart/types';
import { SONGS } from '../content/songs';
import { VENUES } from '../content/tour';
import { GRADES, type Grade } from '../systems/score';

export interface SongRecord {
  score: number;
  accuracy: number;
  /** Index into GRADES. */
  grade: number;
  fullCombo: boolean;
}

export interface Progress {
  version: 1;
  records: Record<string, SongRecord>;
  /** Stars 0-3 earned per venue and difficulty. */
  tour: Record<string, number>;
  fans: number;
  endlessBest: number;
  endlessBlocks: number;
  stock: string;
  notes: string;
  lastSong: string;
  difficulty: Difficulty;
}

export const recordKey = (songId: string, difficulty: Difficulty): string =>
  `${songId}:${difficulty}`;

export const tourKey = recordKey;

export interface Cosmetic {
  id: string;
  name: string;
  fans: number;
}

/** Paper the posters are printed on. */
export const STOCKS: readonly (Cosmetic & { paper: string | null })[] = [
  { id: 'song', name: 'Gig stock', fans: 0, paper: null },
  { id: 'newsprint', name: 'Newsprint', fans: 500, paper: '#dcdcd4' },
  { id: 'blush', name: 'Blush card', fans: 1500, paper: '#f3ded8' },
  { id: 'kraft', name: 'Brown kraft', fans: 3500, paper: '#d9bd90' },
];

export const NOTE_STYLES: readonly Cosmetic[] = [
  { id: 'solid', name: 'Solid ink', fans: 0 },
  { id: 'keyline', name: 'Keyline', fans: 1000 },
  { id: 'dots', name: 'Halftone', fans: 2500 },
  { id: 'stripe', name: 'Pinstripe', fans: 5000 },
];

export const freshProgress = (): Progress => ({
  version: 1,
  records: {},
  tour: {},
  fans: 0,
  endlessBest: 0,
  endlessBlocks: 0,
  stock: 'song',
  notes: 'solid',
  lastSong: SONGS[0].id,
  difficulty: 'easy',
});

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const count = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(max, v))
    : 0;

/** Accepts anything, returns a complete valid state. */
export function parseProgress(raw: unknown): Progress {
  const out = freshProgress();
  if (!isObject(raw)) return out;
  if (isObject(raw.records)) {
    for (const song of SONGS) {
      for (const difficulty of DIFFICULTIES) {
        const key = recordKey(song.id, difficulty);
        const r = raw.records[key];
        if (!isObject(r)) continue;
        out.records[key] = {
          score: Math.round(count(r.score)),
          accuracy: count(r.accuracy, 100),
          grade: Math.round(count(r.grade, GRADES.length - 1)),
          fullCombo: r.fullCombo === true,
        };
      }
    }
  }
  if (isObject(raw.tour)) {
    for (const venue of VENUES) {
      for (const difficulty of DIFFICULTIES) {
        const key = tourKey(venue.id, difficulty);
        const stars = Math.round(count(raw.tour[key], 3));
        if (stars) out.tour[key] = stars;
      }
    }
  }
  out.fans = Math.round(count(raw.fans));
  out.endlessBest = Math.round(count(raw.endlessBest));
  out.endlessBlocks = Math.round(count(raw.endlessBlocks));
  const stock = STOCKS.find(s => s.id === raw.stock);
  if (stock && stock.fans <= out.fans) out.stock = stock.id;
  const notes = NOTE_STYLES.find(s => s.id === raw.notes);
  if (notes && notes.fans <= out.fans) out.notes = notes.id;
  if (SONGS.some(s => s.id === raw.lastSong)) {
    out.lastSong = raw.lastSong as string;
  }
  if (DIFFICULTIES.includes(raw.difficulty as Difficulty)) {
    out.difficulty = raw.difficulty as Difficulty;
  }
  return out;
}

/** Songs finished on any difficulty. */
export function clearedSongs(p: Progress): Set<string> {
  return new Set(Object.keys(p.records).map(k => k.split(':')[0]));
}

export const venueCleared = (p: Progress, venueId: string): boolean =>
  DIFFICULTIES.some(d => (p.tour[tourKey(venueId, d)] ?? 0) > 0);

export const venuesCleared = (p: Progress): number =>
  VENUES.filter(v => venueCleared(p, v.id)).length;

export const venueUnlocked = (p: Progress, index: number): boolean =>
  index === 0 || venueCleared(p, VENUES[index - 1].id);

/** The headline songs open after three clears or the second venue. */
export const CLEARS_TO_UNLOCK = 3;

export function songUnlocked(p: Progress, songId: string): boolean {
  const venue = VENUES.findIndex(v => v.songs.includes(songId));
  if (venue < 2) return true;
  return venueUnlocked(p, 2) || clearedSongs(p).size >= CLEARS_TO_UNLOCK;
}

export interface SongResult {
  songId: string;
  difficulty: Difficulty;
  score: number;
  accuracy: number;
  grade: Grade;
  fullCombo: boolean;
}

export interface Reward {
  newBest: boolean;
  fans: number;
  unlocked: string[];
}

/** Record a finished (not failed) song and say what it earned. */
export function recordSong(p: Progress, result: SongResult): Reward {
  const before = snapshot(p);
  const key = recordKey(result.songId, result.difficulty);
  const old = p.records[key];
  const grade = GRADES.indexOf(result.grade);
  const newBest = !old || result.score > old.score;
  p.records[key] = {
    score: Math.max(old?.score ?? 0, result.score),
    accuracy: Math.max(old?.accuracy ?? 0, result.accuracy),
    grade: Math.max(old?.grade ?? 0, grade),
    fullCombo: (old?.fullCombo ?? false) || result.fullCombo,
  };
  const fans = Math.round((result.score / 200) * (1 + grade / 5));
  p.fans += fans;
  return { newBest, fans, unlocked: unlockedSince(p, before) };
}

interface Snapshot {
  songs: Set<string>;
  fans: number;
  venues: number;
}

export const snapshot = (p: Progress): Snapshot => ({
  songs: new Set(SONGS.filter(s => songUnlocked(p, s.id)).map(s => s.id)),
  fans: p.fans,
  venues: VENUES.filter((_, i) => venueUnlocked(p, i)).length,
});

export function unlockedSince(p: Progress, before: Snapshot): string[] {
  const out: string[] = [];
  for (const song of SONGS) {
    if (!before.songs.has(song.id) && songUnlocked(p, song.id)) {
      out.push(`New record: ${song.title}`);
    }
  }
  VENUES.forEach((venue, i) => {
    if (i >= before.venues && venueUnlocked(p, i)) {
      out.push(`Venue booked: ${venue.name}`);
    }
  });
  for (const stock of STOCKS) {
    if (stock.fans > before.fans && stock.fans <= p.fans) {
      out.push(`Paper stock: ${stock.name}`);
    }
  }
  for (const style of NOTE_STYLES) {
    if (style.fans > before.fans && style.fans <= p.fans) {
      out.push(`Note style: ${style.name}`);
    }
  }
  return out;
}

/** 1-3 stars for a finished set, from its average accuracy. */
export const starsFor = (accuracy: number): number =>
  accuracy >= 93 ? 3 : accuracy >= 82 ? 2 : 1;

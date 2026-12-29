// Job orders: one goal at a time, carried between runs until it is done.

export type JobKind = 'floors' | 'streak' | 'garden' | 'steel' | 'glass';

export interface Job {
  text: string;
  kind: JobKind;
  target: number;
  bonus: number;
}

const JOBS: readonly Job[] = [
  { text: 'Build 8 floors', kind: 'floors', target: 8, bonus: 300 },
  { text: '3 perfects in a row', kind: 'streak', target: 3, bonus: 400 },
  { text: 'Reach the clouds', kind: 'floors', target: 14, bonus: 500 },
  { text: 'Land 2 steel floors', kind: 'steel', target: 2, bonus: 500 },
  { text: 'Plant 2 gardens', kind: 'garden', target: 2, bonus: 600 },
  { text: 'Build into the storm', kind: 'floors', target: 22, bonus: 700 },
  { text: '5 perfects in a row', kind: 'streak', target: 5, bonus: 800 },
  { text: 'Land 3 glass floors', kind: 'glass', target: 3, bonus: 800 },
  { text: 'Break the stratosphere', kind: 'floors', target: 30, bonus: 1000 },
  { text: '8 perfects in a row', kind: 'streak', target: 8, bonus: 1200 },
  { text: 'Touch the stars', kind: 'floors', target: 40, bonus: 1500 },
];

export function jobAt(index: number): Job {
  if (index < JOBS.length) return JOBS[index];
  // Overtime: ever taller towers.
  const target = 45 + (index - JOBS.length) * 5;
  return {
    text: `Overtime: ${target} floors`,
    kind: 'floors',
    target,
    bonus: 1500,
  };
}

// Ten kinds of sector, flown in order and then again, harder.
export type WaveKind =
  | 'field'
  | 'shower'
  | 'patrol'
  | 'monolith'
  | 'crystal'
  | 'mines'
  | 'well'
  | 'swarm'
  | 'mothership';

export interface WaveDef {
  kind: WaveKind;
  title: string;
  brief: string;
}

export const CYCLE: WaveDef[] = [
  { kind: 'field', title: 'ROCK FIELD', brief: 'BREAK EVERYTHING' },
  { kind: 'field', title: 'DENSE FIELD', brief: 'WATCH YOUR DRIFT' },
  { kind: 'shower', title: 'METEOR STREAM', brief: 'CROSS IT IF YOU DARE' },
  { kind: 'patrol', title: 'SAUCER PATROL', brief: 'THEY SHOOT BACK' },
  { kind: 'monolith', title: 'THE MONOLITH', brief: 'CHIP IT APART' },
  { kind: 'crystal', title: 'CRYSTAL BELT', brief: 'SPLINTERS FLY FAST' },
  { kind: 'mines', title: 'MINEFIELD', brief: 'MINES CHAIN WHEN SHOT' },
  { kind: 'well', title: 'GRAVITY WELL', brief: 'DO NOT FALL IN' },
  { kind: 'swarm', title: 'GRAVEL SWARM', brief: 'SMALL, FAST, MANY' },
  { kind: 'mothership', title: 'MOTHERSHIP', brief: 'SHIELD NODES FIRST' },
];

export const waveDef = (wave: number): WaveDef =>
  CYCLE[(wave - 1) % CYCLE.length];

/** How many times the whole cycle has been flown. */
export const loopOf = (wave: number): number =>
  Math.floor((wave - 1) / CYCLE.length);

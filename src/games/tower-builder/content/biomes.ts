// The city by altitude. Sky colours blend continuously between entries.

export interface Biome {
  name: string;
  /** First floor count inside this band. */
  from: number;
  top: string;
  bottom: string;
}

export const BIOMES: readonly Biome[] = [
  { name: 'STREET', from: 0, top: '#6fb0d6', bottom: '#f8dfb6' },
  { name: 'ROOFTOPS', from: 7, top: '#5d8fcc', bottom: '#f6c49b' },
  { name: 'CLOUDS', from: 14, top: '#4f7fc6', bottom: '#cfe4f0' },
  { name: 'STORM', from: 22, top: '#242842', bottom: '#687089' },
  { name: 'STRATOSPHERE', from: 30, top: '#0f1740', bottom: '#5683bd' },
  { name: 'STARS', from: 40, top: '#05071a', bottom: '#262257' },
];

export function biomeIndex(floors: number): number {
  let i = 0;
  while (i + 1 < BIOMES.length && floors >= BIOMES[i + 1].from) i++;
  return i;
}

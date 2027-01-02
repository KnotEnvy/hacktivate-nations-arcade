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
  { name: 'ROOFTOPS', from: 7, top: '#6a67b4', bottom: '#ff9f72' },
  { name: 'CLOUDS', from: 14, top: '#2b73cf', bottom: '#d9f1ff' },
  { name: 'STORM', from: 22, top: '#242842', bottom: '#687089' },
  { name: 'STRATOSPHERE', from: 30, top: '#121446', bottom: '#7668c4' },
  { name: 'STARS', from: 40, top: '#05071a', bottom: '#262257' },
];

export function biomeIndex(floors: number): number {
  let i = 0;
  while (i + 1 < BIOMES.length && floors >= BIOMES[i + 1].from) i++;
  return i;
}

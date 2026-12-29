export const ELEMENTS = [
  'ember',
  'tide',
  'bough',
  'stone',
  'wind',
  'moon',
] as const;

export type Element = (typeof ELEMENTS)[number];

export const isElement = (v: unknown): v is Element =>
  typeof v === 'string' && (ELEMENTS as readonly string[]).includes(v);

export const ELEMENT_INFO: Record<
  Element,
  { name: string; letter: string; color: string; deep: string }
> = {
  ember: { name: 'Ember', letter: 'E', color: '#ff7a4d', deep: '#8c2f1b' },
  tide: { name: 'Tide', letter: 'T', color: '#62b8e8', deep: '#1d4a78' },
  bough: { name: 'Bough', letter: 'B', color: '#8fd07a', deep: '#2c5c34' },
  stone: { name: 'Stone', letter: 'S', color: '#d8cbb0', deep: '#5d5446' },
  wind: { name: 'Wind', letter: 'W', color: '#7fe0c8', deep: '#1f6258' },
  moon: { name: 'Moon', letter: 'M', color: '#c4a8ff', deep: '#4a3488' },
};

export interface ChapterDef {
  number: 1 | 2 | 3 | 4;
  title: string;
  numeral: string;
  blurb: string;
  boss: string;
  enemies: string[];
  /** Page colours for the map. */
  ground: string;
  accent: string;
}

export const CHAPTERS: ChapterDef[] = [
  {
    number: 1,
    numeral: 'I',
    title: 'The Margins',
    blurb: 'The beasts have crawled out of the borders.',
    boss: 'prior',
    enemies: ['snail', 'hare', 'cat', 'ape'],
    ground: '#e8d9b0',
    accent: '#2f6b46',
  },
  {
    number: 2,
    numeral: 'II',
    title: 'The Bestiary',
    blurb: 'Every creature here is described, and hungry.',
    boss: 'basilisk',
    enemies: ['ox', 'amphisbaena', 'cockatrice', 'gryphon'],
    ground: '#e6cfa6',
    accent: '#9c3b23',
  },
  {
    number: 3,
    numeral: 'III',
    title: 'The Portolan',
    blurb: 'A sea chart, and the things drawn where it ends.',
    boss: 'leviathan',
    enemies: ['sciapod', 'siren', 'octopus', 'seabishop'],
    ground: '#d8d6bd',
    accent: '#1f4f8a',
  },
  {
    number: 4,
    numeral: 'IV',
    title: 'The Apocrypha',
    blurb: 'The pages that were never meant to be read.',
    boss: 'blot',
    enemies: ['blemmye', 'grotesque', 'wraith', 'salamander'],
    ground: '#d3bd93',
    accent: '#5b2a6e',
  },
];

export const chapterDef = (n: number): ChapterDef =>
  CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, n - 1))];

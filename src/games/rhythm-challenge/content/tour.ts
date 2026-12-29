export interface Venue {
  id: string;
  name: string;
  blurb: string;
  songs: [string, string, string];
}

export const VENUES: readonly Venue[] = [
  {
    id: 'stairwell',
    name: 'The Stairwell',
    blurb: 'Twelve people and a kettle. Start here.',
    songs: ['paper-lantern', 'tidewater', 'neon-overprint'],
  },
  {
    id: 'canal-shed',
    name: 'Canal Shed',
    blurb: 'A real floor. They came to dance.',
    songs: ['velvet-staircase', 'copper-kettle', 'harvest-reel'],
  },
  {
    id: 'print-works',
    name: 'The Print Works',
    blurb: 'Headline night. Everything runs hot.',
    songs: ['pixel-parade', 'static-bloom', 'night-courier'],
  },
];

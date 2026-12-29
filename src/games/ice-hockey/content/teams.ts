// The eight clubs of the Quayside Winter League. Every name, crest and colour
// here is original, and none is a real professional club's.
//
// A club's `id` is what saves hold, so it stays as first written even where the
// club has since been renamed.

export type CrestId =
  | 'curlew'
  | 'walrus'
  | 'stoat'
  | 'angler'
  | 'flame'
  | 'anvil'
  | 'gannet'
  | 'pennant';

export type TeamStyle =
  | 'possession'
  | 'bruisers'
  | 'speed'
  | 'trap'
  | 'gunners'
  | 'snipers'
  | 'forecheck'
  | 'balanced';

/** 1 (poor) to 5 (elite). */
export interface Ratings {
  spd: number;
  sht: number;
  pas: number;
  str: number;
  hnd: number;
}

export interface SkaterProfile {
  name: string;
  number: number;
  ratings: Ratings;
  star?: boolean;
}

export interface GoalieProfile {
  name: string;
  number: number;
  /** Reflexes: how soon a shot is read. */
  ref: number;
  /** Rebound control: how often a save is held. */
  reb: number;
  /** Positioning: how well the angle is played. */
  pos: number;
}

export interface Team {
  id: string;
  name: string;
  short: string;
  crest: CrestId;
  primary: string;
  secondary: string;
  style: TeamStyle;
  styleLabel: string;
  blurb: string;
  /** What to watch for when playing them. */
  tell: string;
  /** Six skaters: the first three are the top line. */
  skaters: SkaterProfile[];
  goalie: GoalieProfile;
}

const p = (
  name: string,
  number: number,
  spd: number,
  sht: number,
  pas: number,
  str: number,
  hnd: number,
  star = false
): SkaterProfile => ({
  name,
  number,
  ratings: { spd, sht, pas, str, hnd },
  ...(star ? { star: true } : {}),
});

export const TEAMS: readonly Team[] = [
  {
    id: 'herons',
    name: 'Saltmarsh Curlews',
    short: 'SAL',
    crest: 'curlew',
    primary: '#2274d4',
    secondary: '#eaf4ff',
    style: 'possession',
    styleLabel: 'Possession',
    blurb: 'Keep the puck. Make you chase.',
    tell: 'They cycle low. Stay home.',
    skaters: [
      p('Wren Calloway', 14, 4, 3, 5, 2.5, 4.5, true),
      p('Ansel Pike', 7, 3.5, 3.5, 4, 3, 3.5),
      p('Marit Solheim', 27, 3.5, 3, 4, 3.5, 3),
      p('Cass Ortolani', 18, 3, 2.5, 3.5, 3, 3),
      p('Bo Henriksen', 4, 3, 3, 3, 3.5, 2.5),
      p('Ivo Marsh', 33, 3.5, 2.5, 3, 2.5, 3),
    ],
    goalie: { name: 'Petra Quill', number: 30, ref: 3.5, reb: 3.5, pos: 3.5 },
  },
  {
    id: 'bulls',
    name: 'Breakwater Walruses',
    short: 'BRK',
    crest: 'walrus',
    primary: '#17804a',
    secondary: '#f4ead0',
    style: 'bruisers',
    styleLabel: 'Bruisers',
    blurb: 'Heavy hits. No apologies.',
    tell: 'They crash the net. Clear it.',
    skaters: [
      p('Tor Magnusen', 44, 3, 4, 2.5, 5, 3, true),
      p('Hattie Grimsby', 6, 3, 3, 3, 4.5, 3),
      p('Ruben Ashcombe', 19, 3.5, 3, 3, 4, 2.5),
      p('Odo Keel', 55, 2.5, 3, 2.5, 4.5, 2.5),
      p('Nils Brannock', 22, 3, 2.5, 3, 4, 2.5),
      p('Sunny Varga', 8, 3.5, 2.5, 3, 3.5, 3),
    ],
    goalie: { name: 'Gus Harrow', number: 1, ref: 3, reb: 3.5, pos: 3.5 },
  },
  {
    id: 'foxes',
    name: 'Lantern Row Stoats',
    short: 'LAN',
    crest: 'stoat',
    primary: '#7a3cc4',
    secondary: '#f1e5ff',
    style: 'speed',
    styleLabel: 'Fast break',
    blurb: 'Gone before you turn.',
    tell: 'Long passes. Hang back.',
    skaters: [
      p('Juno Vesper', 11, 5, 3.5, 3.5, 2, 4.5, true),
      p('Teo Lindqvist', 17, 4.5, 3, 3, 2.5, 3.5),
      p('Ama Brightwell', 24, 4, 3, 3.5, 2.5, 3.5),
      p('Kit Ferrant', 9, 4, 2.5, 3, 2.5, 3),
      p('Lio Sandoval', 72, 4, 2.5, 2.5, 3, 3),
      p('Mags Holloway', 3, 3.5, 2.5, 3, 3, 2.5),
    ],
    goalie: { name: 'Ren Takeda', number: 35, ref: 3.5, reb: 2.5, pos: 3 },
  },
  {
    id: 'kraken',
    name: 'Cold Quay Anglers',
    short: 'CQA',
    crest: 'angler',
    primary: '#0b7d80',
    secondary: '#7ff0da',
    style: 'trap',
    styleLabel: 'Neutral trap',
    blurb: 'They lurk, then snap.',
    tell: 'Their wall sits at centre.',
    skaters: [
      p('Elin Drabble', 21, 3.5, 3.5, 3.5, 3.5, 3.5),
      p('Casimir Holt', 5, 3, 3, 3.5, 4, 3),
      p('Dee Okonjo', 13, 3.5, 3, 3.5, 3.5, 3),
      p('Sig Larkham', 42, 3, 2.5, 3, 4, 2.5),
      p('Paz Winterbourne', 28, 3, 3, 3, 3, 3),
      p('Emrys Toft', 2, 3, 2.5, 3, 3.5, 2.5),
    ],
    goalie: {
      name: 'Odile Barrow',
      number: 31,
      ref: 4.5,
      reb: 4.5,
      pos: 4.5,
    },
  },
  {
    id: 'stokers',
    name: 'Cinder Dock Stokers',
    short: 'CIN',
    crest: 'flame',
    primary: '#d4461f',
    secondary: '#20161a',
    style: 'gunners',
    styleLabel: 'Run and gun',
    blurb: 'Shoot first. Defend later.',
    tell: 'Point shots through traffic.',
    skaters: [
      p('Dax Ferreira', 88, 4, 4.5, 3, 3, 4, true),
      p('Roux Delacourt', 26, 4, 4, 2.5, 3, 3),
      p('Bett Nakamura', 16, 3.5, 3.5, 3, 3.5, 3),
      p('Vic Amaro', 61, 3.5, 3.5, 2.5, 3.5, 2.5),
      p('Tamsin Coyle', 10, 3.5, 3, 3, 3, 3),
      p('Jory Flint', 47, 3, 3.5, 2.5, 4, 2.5),
    ],
    goalie: { name: 'Mo Castellan', number: 29, ref: 3, reb: 2.5, pos: 2.5 },
  },
  {
    id: 'anvils',
    name: 'Ironpier Anvils',
    short: 'IRN',
    crest: 'anvil',
    primary: '#343a48',
    secondary: '#d5dde8',
    style: 'snipers',
    styleLabel: 'Snipers',
    blurb: 'One clean look is enough.',
    tell: 'Cut the cross-ice pass.',
    skaters: [
      p('Rusk Hadley', 99, 3.5, 5, 3.5, 3.5, 4, true),
      p('Ingrid Vasko', 15, 3.5, 4.5, 3.5, 3, 3.5),
      p('Owen Stroud', 34, 3, 4, 3.5, 4, 3),
      p('Lark Penhallow', 12, 3.5, 3.5, 3, 3, 3),
      p('Dmitri Cole', 40, 3, 3.5, 3, 3.5, 3),
      p('Fern Abara', 25, 3.5, 3, 3.5, 3, 3),
    ],
    goalie: { name: 'Hal Overby', number: 50, ref: 3.5, reb: 4, pos: 4 },
  },
  {
    id: 'gannets',
    name: 'Tidewatch Gannets',
    short: 'TID',
    crest: 'gannet',
    primary: '#1a2a6c',
    secondary: '#9adcff',
    style: 'forecheck',
    styleLabel: 'Forecheck',
    blurb: 'Two on the puck, all night.',
    tell: 'Pass early. They hunt.',
    skaters: [
      p('Isla Moreau', 20, 4, 3.5, 3.5, 3.5, 3.5, true),
      p('Fenn Ikande', 36, 4, 3, 3, 3.5, 3),
      p('Aurel Biro', 45, 3.5, 3, 3, 3.5, 3),
      p('Ness Garrity', 23, 3.5, 2.5, 3, 3.5, 2.5),
      p('Colm Yardley', 58, 3.5, 2.5, 2.5, 4, 2.5),
      p('Suki Roth', 32, 4, 2.5, 3, 2.5, 3),
    ],
    goalie: { name: 'Anouk Sorel', number: 39, ref: 3, reb: 3, pos: 3 },
  },
  {
    id: 'comets',
    name: 'Signal Hill Pennants',
    short: 'SIG',
    crest: 'pennant',
    primary: '#c22c78',
    secondary: '#ffdcee',
    style: 'balanced',
    styleLabel: 'All-round',
    blurb: 'Young and a bit reckless.',
    tell: 'A bit of everything.',
    skaters: [
      p('Noor Vance', 71, 4, 3.5, 3.5, 2.5, 4, true),
      p('Arlo Quist', 63, 3.5, 3, 3, 3, 3),
      p('Bibi Rahman', 37, 3, 3, 3, 3, 3),
      p('Zev Hartigan', 46, 3, 2.5, 3, 3, 2.5),
      p('Poppy Lanigan', 53, 3.5, 2.5, 2.5, 2.5, 3),
      p('Gil Matheson', 64, 3, 2.5, 2.5, 3.5, 2.5),
    ],
    goalie: { name: 'Lux Aurand', number: 70, ref: 3, reb: 2.5, pos: 3 },
  },
];

export const teamById = (id: string): Team =>
  TEAMS.find(t => t.id === id) ?? TEAMS[0];

export const isTeamId = (id: unknown): id is string =>
  typeof id === 'string' && TEAMS.some(t => t.id === id);

const skaterScore = (r: Ratings): number =>
  (r.spd * 1.2 + r.sht * 1.1 + r.pas + r.str * 0.8 + r.hnd) / 5.1;

/** Overall strength, about 2.8 to 3.6. */
export function teamRating(team: Team): number {
  const avg = (list: SkaterProfile[]) =>
    list.reduce((sum, s) => sum + skaterScore(s.ratings), 0) / list.length;
  const g = team.goalie;
  const goalie = (g.ref + g.reb + g.pos) / 3;
  return (
    avg(team.skaters.slice(0, 3)) * 0.45 +
    avg(team.skaters.slice(3)) * 0.25 +
    goalie * 0.3
  );
}

/** One to five pips for the menus. */
export const ratingPips = (team: Team): number =>
  Math.max(1, Math.min(5, Math.round((teamRating(team) - 2.6) * 4.6)));

export const starOf = (team: Team): SkaterProfile =>
  team.skaters.find(s => s.star) ?? team.skaters[0];

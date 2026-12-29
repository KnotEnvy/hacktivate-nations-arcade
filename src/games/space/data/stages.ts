import type { BossKind, EnemyKind, Formation } from '../sim/types';

export interface Squad {
  kind: EnemyKind;
  count: number;
  form: Formation;
  /** Seconds after the previous squad, if the sky is still busy. */
  wait: number;
}

export interface Wave {
  title: string;
  squads: Squad[];
  storm?: boolean;
}

export type BackdropId = 'picket' | 'graveyard' | 'storm' | 'gate';

export interface Stage {
  name: string;
  backdrop: BackdropId;
  boss: BossKind;
  bossName: string;
  waves: Wave[];
}

const squad = (
  kind: EnemyKind,
  count: number,
  form: Formation,
  wait = 2.6
): Squad => ({ kind, count, form, wait });

export const STAGES: Stage[] = [
  {
    name: 'The Picket Line',
    backdrop: 'picket',
    boss: 'ironclad',
    bossName: 'IRONCLAD',
    waves: [
      {
        title: 'Scouts',
        squads: [
          squad('basic', 5, 'v', 0),
          squad('basic', 4, 'column'),
          squad('basic', 6, 'arc'),
          squad('basic', 6, 'pincer'),
          squad('freighter', 1, 'sweep', 1.5),
          squad('basic', 7, 'v'),
        ],
      },
      {
        title: 'Weavers',
        squads: [
          squad('sine', 4, 'column', 0),
          squad('basic', 6, 'line'),
          squad('sine', 5, 'arc'),
          squad('basic', 6, 'v', 2.2),
          squad('sine', 5, 'column'),
        ],
      },
      {
        title: 'Pincer',
        squads: [
          squad('diver', 2, 'pincer', 0),
          squad('basic', 8, 'pincer'),
          squad('diver', 3, 'line', 2.4),
          squad('sine', 4, 'line'),
          squad('diver', 4, 'pincer'),
          squad('basic', 7, 'arc'),
        ],
      },
      {
        title: 'Gun Line',
        squads: [
          squad('shooter', 2, 'line', 0),
          squad('basic', 6, 'column'),
          squad('shooter', 2, 'pincer', 3.4),
          squad('sine', 5, 'v'),
          squad('tanker', 1, 'line', 3),
        ],
      },
      {
        title: 'The Spearhead',
        squads: [
          squad('spinner', 2, 'line', 0),
          squad('basic', 8, 'v'),
          squad('shooter', 3, 'arc', 3.4),
          squad('diver', 4, 'pincer'),
          squad('freighter', 1, 'sweep', 1.5),
          squad('sine', 6, 'column'),
        ],
      },
    ],
  },
  {
    name: 'The Graveyard',
    backdrop: 'graveyard',
    boss: 'queen',
    bossName: 'CARRION QUEEN',
    waves: [
      {
        title: 'Scavengers',
        squads: [
          squad('drone', 6, 'pincer', 0),
          squad('sine', 5, 'column'),
          squad('basic', 8, 'arc'),
          squad('drone', 8, 'random', 2.2),
          squad('shooter', 2, 'line'),
        ],
      },
      {
        title: 'Buzzsaws',
        squads: [
          squad('spinner', 2, 'line', 0),
          squad('basic', 7, 'v'),
          squad('spinner', 2, 'pincer', 3.4),
          squad('diver', 4, 'line'),
          squad('freighter', 1, 'sweep', 1.5),
          squad('sine', 6, 'arc'),
        ],
      },
      {
        title: 'The Dead Flagship',
        squads: [
          squad('turret', 4, 'hulk', 0),
          squad('drone', 6, 'pincer', 3),
          squad('basic', 6, 'column', 3),
          squad('drone', 8, 'random', 3),
          squad('shooter', 2, 'pincer', 3),
        ],
      },
      {
        title: 'Ambush',
        squads: [
          squad('diver', 4, 'pincer', 0),
          squad('tanker', 2, 'line', 2),
          squad('sine', 6, 'column'),
          squad('diver', 5, 'arc', 2.4),
          squad('shooter', 3, 'line', 3),
        ],
      },
      {
        title: 'Salvage Fleet',
        squads: [
          squad('tanker', 2, 'pincer', 0),
          squad('spinner', 3, 'arc', 3),
          squad('drone', 10, 'random'),
          squad('shooter', 3, 'line', 3),
          squad('diver', 5, 'pincer'),
          squad('freighter', 1, 'sweep', 1),
        ],
      },
    ],
  },
  {
    name: 'Stormfront',
    backdrop: 'storm',
    boss: 'stormwhale',
    bossName: 'STORMWHALE',
    waves: [
      {
        title: 'Cloud Tops',
        squads: [
          squad('sine', 6, 'v', 0),
          squad('basic', 8, 'pincer'),
          squad('shooter', 3, 'line', 3),
          squad('sine', 6, 'column'),
          squad('diver', 4, 'random'),
        ],
      },
      {
        title: 'Ion Storm',
        storm: true,
        squads: [
          squad('sine', 5, 'column', 0),
          squad('basic', 8, 'arc', 3),
          squad('spinner', 2, 'line', 3),
          squad('sine', 6, 'pincer', 3),
          squad('freighter', 1, 'sweep', 2),
          squad('drone', 9, 'random'),
        ],
      },
      {
        title: 'Heavy Weather',
        squads: [
          squad('tanker', 2, 'line', 0),
          squad('diver', 5, 'pincer'),
          squad('tanker', 1, 'arc', 3.5),
          squad('shooter', 4, 'arc', 3),
          squad('basic', 9, 'v'),
        ],
      },
      {
        title: 'Squall Line',
        storm: true,
        squads: [
          squad('diver', 4, 'line', 0),
          squad('shooter', 2, 'pincer', 3),
          squad('sine', 8, 'column', 3),
          squad('spinner', 3, 'arc', 3),
          squad('diver', 6, 'pincer'),
        ],
      },
      {
        title: 'Eye Wall',
        storm: true,
        squads: [
          squad('spinner', 3, 'line', 0),
          squad('drone', 10, 'pincer'),
          squad('tanker', 2, 'pincer', 3.5),
          squad('shooter', 3, 'arc', 3),
          squad('freighter', 1, 'sweep', 1),
          squad('diver', 6, 'random'),
        ],
      },
    ],
  },
  {
    name: 'The Red Gate',
    backdrop: 'gate',
    boss: 'gatekeeper',
    bossName: 'GATEKEEPER',
    waves: [
      {
        title: 'Outer Ward',
        squads: [
          squad('mine', 8, 'random', 0),
          squad('shooter', 3, 'line', 2),
          squad('basic', 9, 'v'),
          squad('mine', 8, 'arc', 3),
          squad('diver', 5, 'pincer'),
        ],
      },
      {
        title: 'Honour Guard',
        squads: [
          squad('tanker', 2, 'pincer', 0),
          squad('spinner', 3, 'arc', 3),
          squad('sine', 8, 'column'),
          squad('shooter', 4, 'arc', 3),
          squad('freighter', 1, 'sweep', 1.5),
          squad('diver', 6, 'line'),
        ],
      },
      {
        title: 'Minefield',
        squads: [
          squad('mine', 10, 'random', 0),
          squad('spinner', 2, 'line', 3),
          squad('mine', 10, 'random', 3),
          squad('drone', 10, 'pincer', 3),
          squad('spinner', 2, 'pincer', 3),
        ],
      },
      {
        title: 'Bastion',
        squads: [
          squad('turret', 4, 'hulk', 0),
          squad('diver', 5, 'pincer', 3),
          squad('shooter', 3, 'line', 4),
          squad('sine', 8, 'column', 3),
        ],
      },
      {
        title: 'Last Stand',
        squads: [
          squad('tanker', 3, 'line', 0),
          squad('shooter', 4, 'arc', 3),
          squad('diver', 6, 'pincer'),
          squad('spinner', 3, 'arc', 3),
          squad('freighter', 1, 'sweep', 1),
          squad('mine', 8, 'random'),
          squad('basic', 10, 'v'),
        ],
      },
    ],
  },
];

export const WAVES_PER_STAGE = 5;

/** Stage numbers start at 1 and the campaign repeats, harder, after four. */
export const stageFor = (stage: number): Stage =>
  STAGES[(stage - 1) % STAGES.length];

export const tourOf = (stage: number): number =>
  Math.floor((stage - 1) / STAGES.length);

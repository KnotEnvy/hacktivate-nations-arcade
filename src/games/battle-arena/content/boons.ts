// Twenty-five boons in five schools. Three from one school wakes its oath.

import type { Fighter } from '../sim/types';

export type School = 'ember' | 'stone' | 'wind' | 'mirror' | 'drum';

export interface Boon {
  id: string;
  name: string;
  school: School;
  text: string;
  max: number;
}

export const SCHOOLS: Record<
  School,
  { name: string; color: string; oath: Boon }
> = {
  ember: {
    name: 'Ember',
    color: '#e4572e',
    oath: {
      id: 'wildfire',
      name: 'Wildfire',
      school: 'ember',
      text: 'Your fires burn twice as hot and leap between rivals.',
      max: 1,
    },
  },
  stone: {
    name: 'Stone',
    color: '#a58a70',
    oath: {
      id: 'mountain',
      name: 'Mountain',
      school: 'stone',
      text: 'Nothing interrupts your heavy blow.',
      max: 1,
    },
  },
  wind: {
    name: 'Wind',
    color: '#35b6a8',
    oath: {
      id: 'gale',
      name: 'Gale',
      school: 'wind',
      text: 'Dodging through a rival bowls them over.',
      max: 1,
    },
  },
  mirror: {
    name: 'Mirror',
    color: '#7d8df0',
    oath: {
      id: 'looking-glass',
      name: 'Looking Glass',
      school: 'mirror',
      text: 'Your parry turns even red attacks.',
      max: 1,
    },
  },
  drum: {
    name: 'Drum',
    color: '#d45d9c',
    oath: {
      id: 'legend',
      name: 'Legend',
      school: 'drum',
      text: 'While the crowd roars, your signature hits twice as hard.',
      max: 1,
    },
  },
};

const b = (
  school: School,
  id: string,
  name: string,
  text: string,
  max = 1
): Boon => ({ id, name, school, text, max });

export const BOONS: Boon[] = [
  b('ember', 'keen-edge', 'Keen Edge', '+15% damage with everything.', 3),
  b('ember', 'long-reach', 'Long Reach', 'Every swing reaches 16% further.', 2),
  b('ember', 'finisher', "Finisher's Due", 'The last hit of a string: +50%.'),
  b('ember', 'kindling', 'Kindling', 'Every fourth hit sets them alight.'),
  b('ember', 'second-strike', 'Echo Blow', 'Blows sometimes land twice.'),
  b('stone', 'thick-hide', 'Thick Hide', 'Take 15% less damage.', 3),
  b('stone', 'breaker', 'Breaker', 'Heavy blows: +35% harm and stagger.', 2),
  b('stone', 'quake-step', 'Quake Step', 'Heavy blows burst outward.'),
  b('stone', 'unshaken', 'Unshaken', 'Shrug off one hit every six seconds.'),
  b(
    'stone',
    'second-wind',
    'Second Wind',
    'Once a bout, rally when near fall.'
  ),
  b('wind', 'featherfoot', 'Featherfoot', 'One more dodge in reserve.', 2),
  b('wind', 'fleet', 'Fleet', 'Move 13% faster.', 2),
  b('wind', 'dust-trail', 'Dust Trail', 'Dodging kicks up a stinging cloud.'),
  b('wind', 'riposte-step', 'Matador', 'A perfect dodge heals you.'),
  b('wind', 'slipstream', 'Slipstream', 'Strike out of a dodge for +60%.'),
  b('mirror', 'wide-guard', 'Wide Guard', 'A far longer parry window.', 2),
  b('mirror', 'thunderclap', 'Thunderclap', 'Parrying blasts rivals back.'),
  b('mirror', 'counterweight', 'Counterweight', 'Ripostes hit for triple.'),
  b('mirror', 'reflect', 'Sting Back', 'Whoever you parry is hurt for it.'),
  b('mirror', 'steady', 'Steady Heart', 'Each parry heals you.'),
  b('drum', 'showboat', 'Showboat', 'The crowd warms 40% faster.', 2),
  b('drum', 'war-drum', 'War Drum', 'Begin bouts with signature half full.', 2),
  b('drum', 'encore', 'Encore', 'Your signature costs a quarter less.'),
  b('drum', 'adored', 'Adored', 'Heal while the crowd roars.', 2),
  b('drum', 'victory-lap', 'Victory Lap', 'Each fall you cause restores you.'),
];

const ALL = new Map<string, Boon>(
  [...BOONS, ...Object.values(SCHOOLS).map(s => s.oath)].map(x => [x.id, x])
);

export const boonById = (id: string): Boon | undefined => ALL.get(id);

export function schoolCount(owned: string[], school: School): number {
  return owned.filter(id => {
    const boon = ALL.get(id);
    return boon?.school === school && boon.id !== SCHOOLS[school].oath.id;
  }).length;
}

/** Three cards from different boons, leaning toward a build already begun. */
export function draftBoons(
  owned: string[],
  rng: () => number,
  count = 3
): Boon[] {
  const pool = BOONS.filter(
    boon => owned.filter(id => id === boon.id).length < boon.max
  );
  const picked: Boon[] = [];
  while (picked.length < count && pool.length) {
    const weights = pool.map(boon => {
      const same = schoolCount(owned, boon.school);
      const offered = picked.some(p => p.school === boon.school);
      return (1 + Math.min(2, same) * 0.6) * (offered ? 0.35 : 1);
    });
    let roll = rng() * weights.reduce((s, x) => s + x, 0);
    let index = 0;
    while (index < pool.length - 1 && roll > weights[index]) {
      roll -= weights[index];
      index++;
    }
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}

/** Writes owned boons onto a freshly spawned fighter. */
export function applyBoons(f: Fighter, owned: string[]): void {
  f.boons = new Map();
  for (const id of owned) f.boons.set(id, (f.boons.get(id) ?? 0) + 1);
  for (const school of Object.keys(SCHOOLS) as School[]) {
    if (schoolCount(owned, school) >= 3) {
      f.boons.set(SCHOOLS[school].oath.id, 1);
    }
  }
  f.stats.charges += f.boons.get('featherfoot') ?? 0;
  f.charges = f.stats.charges;
  f.stats.poise *= f.boons.has('unshaken') ? 1.3 : 1;
  f.poise = f.stats.poise;
  f.sig = Math.min(100, 45 * (f.boons.get('war-drum') ?? 0));
}

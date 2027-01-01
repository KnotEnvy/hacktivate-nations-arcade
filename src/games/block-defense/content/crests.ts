// Six straight blocks fuse into a bastion. Every bastion toughens its towers;
// the crest chosen when it forms decides what else it does.

import type { Crest } from '../sim/types';

export const BASTION_DAMAGE = 1.25;
export const BASTION_RANGE = 0.5;

export const CRESTS: Record<
  Crest,
  { name: string; note: string; color: string }
> = {
  gears: {
    name: 'Overdrive',
    note: 'Its towers fire 30% faster',
    color: '#e8c34a',
  },
  tacks: {
    name: 'Tack Wall',
    note: 'Pricks everything walking past',
    color: '#e5625a',
  },
  bell: {
    name: 'Bell Tower',
    note: 'Rings: stuns walkers beside it',
    color: '#7fd1d8',
  },
  lookout: {
    name: 'Lookout',
    note: 'Sees hidden toys, +1.2 range',
    color: '#b48ce0',
  },
  mint: {
    name: 'Penny Mint',
    note: 'Its towers earn +50% cogs',
    color: '#f0b429',
  },
  varnish: {
    name: 'Varnish Moat',
    note: 'Slows walkers beside it 30%',
    color: '#86c56a',
  },
};

export const STARTING_CRESTS: readonly Crest[] = ['gears', 'tacks', 'bell'];

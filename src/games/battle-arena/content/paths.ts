// Each fighter's own road through the gauntlet: an old rival at the first
// gate, three short scenes, a champion who is personal, and an ending.

import type { BossId, KindId, PersonaId } from '../sim/types';

export interface Scene {
  speaker: string;
  kind: KindId;
  /** Set when the speaker is the champion, to draw them as such. */
  champion?: BossId;
  lines: [string, string];
}

export interface Path {
  rival: { name: string; kind: KindId; persona: PersonaId };
  nemesis: BossId;
  opening: Scene;
  middle: Scene;
  last: Scene;
  ending: { title: string; lines: [string, string, string] };
}

export const PATHS: Record<KindId, Path> = {
  vela: {
    rival: { name: 'Dorran', kind: 'brugg', persona: 'bully' },
    nemesis: 'sunqueen',
    opening: {
      speaker: 'Dorran',
      kind: 'brugg',
      lines: ['Your old school is ash.', 'Show me what you kept.'],
    },
    middle: {
      speaker: 'Dorran',
      kind: 'brugg',
      lines: ['Solenne asked after you.', 'She was not smiling.'],
    },
    last: {
      speaker: 'Solenne',
      kind: 'oryx',
      champion: 'sunqueen',
      lines: ['I taught you to wait.', 'Now wait for me.'],
    },
    ending: {
      title: 'NOON IS YOURS',
      lines: [
        'The sun crown breaks in two.',
        'Dorran takes one half.',
        'The old school opens again.',
      ],
    },
  },
  brugg: {
    rival: { name: 'Ilka', kind: 'juno', persona: 'duelist' },
    nemesis: 'quarrylord',
    opening: {
      speaker: 'Ilka',
      kind: 'juno',
      lines: ['Still hauling that stone?', 'It slowed you last time.'],
    },
    middle: {
      speaker: 'Ilka',
      kind: 'juno',
      lines: ['Harrow owns the crowd now.', 'Go and take it back.'],
    },
    last: {
      speaker: 'Harrow',
      kind: 'brugg',
      champion: 'quarrylord',
      lines: ['I broke your quarry.', 'I can break its last son.'],
    },
    ending: {
      title: 'STONE STANDS',
      lines: [
        'Harrow kneels in his own rubble.',
        'You carry the keystone home.',
        'The quarry sings again.',
      ],
    },
  },
  sable: {
    rival: { name: 'Noor', kind: 'pell', persona: 'opportunist' },
    nemesis: 'palefox',
    opening: {
      speaker: 'Noor',
      kind: 'pell',
      lines: ['You owe me a purse.', 'I will take it in bruises.'],
    },
    middle: {
      speaker: 'Noor',
      kind: 'pell',
      lines: ['The Fox is watching you.', 'She never watches anyone.'],
    },
    last: {
      speaker: 'The Pale Fox',
      kind: 'sable',
      champion: 'palefox',
      lines: ['Every trick you know is mine.', 'Except the last.'],
    },
    ending: {
      title: 'THE LAST TRICK',
      lines: [
        'The Fox drops her mask.',
        'Under it, a tired teacher.',
        'You are gone before dawn.',
      ],
    },
  },
  oryx: {
    rival: { name: 'Rusk', kind: 'oryx', persona: 'duelist' },
    nemesis: 'firstspear',
    opening: {
      speaker: 'Rusk',
      kind: 'oryx',
      lines: ['Our house says you fled.', 'Come and prove otherwise.'],
    },
    middle: {
      speaker: 'Rusk',
      kind: 'oryx',
      lines: ['Kesh has come down to watch.', 'With the old spear.'],
    },
    last: {
      speaker: 'Kesh',
      kind: 'oryx',
      champion: 'firstspear',
      lines: ['A spear is a promise.', 'You broke yours.'],
    },
    ending: {
      title: 'FIRST SPEAR',
      lines: [
        'Kesh lays the old spear down.',
        'You do not pick it up.',
        'You already have your own.',
      ],
    },
  },
  juno: {
    rival: { name: 'Mabry', kind: 'pell', persona: 'showman' },
    nemesis: 'breakwater',
    opening: {
      speaker: 'Mabry',
      kind: 'pell',
      lines: ['Dock rats win no crowns.', 'Prove me wrong, Anchor.'],
    },
    middle: {
      speaker: 'Mabry',
      kind: 'pell',
      lines: ['Rook pressed your whole crew.', 'Win, and they sail home.'],
    },
    last: {
      speaker: 'Rook',
      kind: 'juno',
      champion: 'breakwater',
      lines: ['I taught you that chain.', 'Not all of it.'],
    },
    ending: {
      title: 'HARBOUR HELD',
      lines: [
        'Rook salutes from the sand.',
        'The tide bell rings twice.',
        'Your crew is free to sail.',
      ],
    },
  },
  pell: {
    rival: { name: 'Teodric', kind: 'vela', persona: 'showman' },
    nemesis: 'oldthunder',
    opening: {
      speaker: 'Teodric',
      kind: 'vela',
      lines: ['You drum like a child.', 'Faster, or go home.'],
    },
    middle: {
      speaker: 'Teodric',
      kind: 'vela',
      lines: ['Old Thunder heard you.', 'He is tuning his skins.'],
    },
    last: {
      speaker: 'Old Thunder',
      kind: 'pell',
      champion: 'oldthunder',
      lines: ['I beat the first drum.', 'Let me hear yours.'],
    },
    ending: {
      title: 'NEW THUNDER',
      lines: [
        'Old Thunder hands you the sticks.',
        'The whole terrace stamps.',
        'It is your beat now.',
      ],
    },
  },
};

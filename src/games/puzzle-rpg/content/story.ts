// The Unlit Road. Few lines, each doing work: the lanterns that guide the
// dead have been put out, and the one who put them out is their keeper.

import type { HeroId } from './heroes';

export type Speaker = HeroId | 'mei' | 'ysolde' | 'none';

export const SPEAKER_NAME: Record<Speaker, string> = {
  none: '',
  wren: 'Wren',
  bao: 'Bao',
  ilse: 'Ilse',
  tamsin: 'Tamsin',
  kite: 'Kite',
  orrin: 'Orrin',
  mei: 'Aunt Mei',
  ysolde: 'Keeper Ysolde',
};

export type Line = readonly [Speaker, string];

export interface Scene {
  lines: readonly Line[];
  /** A recruit who walks on when the scene ends. */
  joins?: HeroId;
  dawn?: boolean;
}

export const SCENES: Record<string, Scene> = {
  prologue: {
    lines: [
      [
        'none',
        'In Hollow Vale we light the mountain road at dusk, so the dead can find their way over.',
      ],
      [
        'none',
        'Thirty nights ago the lanterns went out, from the summit down. The sun has not come back since.',
      ],
      [
        'mei',
        'Somebody has to walk up there and light them again. I would, but my knees have opinions.',
      ],
      ['wren', 'I will go.'],
      ['mei', 'Take Bao. He will not say much. That is the point of him.'],
    ],
  },
  'r1-intro': {
    lines: [
      ['wren', 'The ink is deep here. It moves as if it were looking for something.'],
      ['bao', 'Draw your brush through the runes. I will hold the wall.'],
    ],
  },
  ilse: {
    joins: 'ilse',
    lines: [
      [
        'ilse',
        'You are walking into the marsh with a lantern and no bandages? Move over.',
      ],
      ['wren', 'Is that a yes?'],
      ['ilse', 'It is a tourniquet with opinions. Yes.'],
    ],
  },
  'heron-before': {
    lines: [
      [
        'none',
        'A heron stands in the black water. It has stood here since before there was a road.',
      ],
      ['wren', 'It does not want to be disturbed.'],
      ['bao', 'Then it should not be standing on the beacon.'],
    ],
  },
  'heron-after': {
    joins: 'tamsin',
    lines: [
      ['none', 'The first beacon takes the flame. The marsh remembers its own shape.'],
      [
        'tamsin',
        'You lit it. I have been poling blind for a month. I am coming. Do not argue with a woman holding a pole.',
      ],
    ],
  },
  'r2-intro': {
    lines: [
      [
        'ilse',
        'This was Keeper Ysolde’s orchard. She used to give us pears on our way to school.',
      ],
      ['wren', 'Us?'],
      ['ilse', 'You, me, and her boy. Pim.'],
      ['wren', '…Come on. It is still smoking.'],
    ],
  },
  orchard: {
    lines: [
      [
        'ilse',
        'These were not struck by lightning. Somebody cut them, all in one night.',
      ],
      ['tamsin', 'Angry hands.'],
      ['bao', 'Or cold ones, wanting a fire.'],
    ],
  },
  'stag-before': {
    lines: [
      [
        'none',
        'Something with antlers like burnt branches lifts its head. There is nothing behind its eyes but wind.',
      ],
    ],
  },
  'stag-after': {
    joins: 'kite',
    lines: [
      [
        'kite',
        'I saw it, the night the lamps died. One little light going up the mountain. Just one.',
      ],
      ['wren', 'Going up, or being carried?'],
      ['kite', 'Come on. I am faster than you and I want to know too.'],
    ],
  },
  'r3-intro': {
    lines: [
      [
        'bao',
        'My quarry. Each bell carries the name of someone who crossed, so they are not forgotten.',
      ],
      ['tamsin', 'Why are they all silent?'],
      ['bao', 'Somebody tied the clappers.'],
    ],
  },
  bells: {
    lines: [
      ['kite', 'This one is tied tighter than the others. Red thread, round and round.'],
      ['wren', 'Leave it.'],
      ['kite', 'You have not even read the name.'],
      ['wren', 'I said leave it.'],
    ],
  },
  'warden-before': {
    lines: [
      [
        'none',
        'The Bell Warden turns. Around its neck hangs the smallest bell in the quarry, bound in red.',
      ],
    ],
  },
  'warden-after': {
    joins: 'orrin',
    lines: [
      ['none', 'The thread parts. The little bell rings once. It says: Pim.'],
      [
        'wren',
        'We were out past lamp time. My oil ran low. I said go on, it is only down the hill. And I went home.',
      ],
      ['bao', 'You were nine.'],
      [
        'none',
        'Folded in the clapper is a note in a careful hand: If there is no light, he cannot leave.',
      ],
      [
        'orrin',
        'I watched her put them out. I told myself grief was hers to keep. I was wrong to call that kindness.',
      ],
      ['wren', 'No monster did this. His mother did.'],
    ],
  },
  'r4-intro': {
    lines: [
      [
        'orrin',
        'Without the lamps they cannot find the pass. They gather wherever the wind drops them.',
      ],
      ['ilse', 'Moths.'],
      ['orrin', 'Neighbours.'],
    ],
  },
  moths: {
    lines: [
      ['tamsin', 'My father is up here somewhere, is he not?'],
      ['orrin', 'Very likely.'],
      ['tamsin', 'Then stop talking and climb.'],
    ],
  },
  'mother-before': {
    lines: [
      [
        'none',
        'The Mother of Moths has gathered every lost one under her wings. She will not let them go back into the dark.',
      ],
    ],
  },
  'mother-after': {
    lines: [
      ['none', 'Four beacons burn. The moths rise and turn, all together, toward the summit.'],
      ['kite', 'They know the way.'],
      ['wren', 'They only need the last lamp.'],
    ],
  },
  'r5-intro': {
    lines: [
      [
        'ysolde',
        'Go down, Wren. You left him on a dark road once. I will not have you do it again by lighting him away.',
      ],
      ['wren', 'I did leave him.'],
    ],
  },
  stair: {
    lines: [
      ['wren', 'I cannot undo that night.'],
      ['bao', 'No.'],
      ['wren', 'I can light it properly this time, and walk with him as far as I am let.'],
      ['bao', 'Then I will carry the oil.'],
    ],
  },
  'keeper-before': {
    lines: [
      [
        'ysolde',
        'Forty years I lit that road for other people’s children. It can stay dark for mine.',
      ],
      ['wren', 'He is not safe here, Keeper. He is only here.'],
    ],
  },
  ending: {
    dawn: true,
    lines: [
      ['ysolde', 'He will be cold.'],
      ['wren', 'Then light it warm.'],
      [
        'none',
        'Keeper Ysolde lights the last lantern herself. Her hand shakes. The flame does not.',
      ],
      ['none', 'A small light goes up the pass. Once, near the top, it stops and waits.'],
      ['wren', 'Go on. It is only over the hill. I will watch you all the way.'],
      ['none', 'By morning there is a morning.'],
      [
        'mei',
        'The dead do not stop arriving because you are tired. There is a stair above the summit. Somebody has to keep it lit.',
      ],
    ],
  },
};

export const MEI_TIPS: readonly string[] = [
  'Three or four of one colour in a row beats a little of everything.',
  'Run your colours in blocks. The second block lands harder for following the first.',
  'Draw your stroke all the way round and back beside its start. A ring strikes every foe.',
  'A straight line goes through armour. A zigzag cuts three times.',
  'Turn a sharp corner and your whole party raises its guard.',
  'Watch the little runes above the board. They are what falls next.',
  'Stuck in a puzzle? Ask for a hint. Nobody up here keeps score of that.',
];

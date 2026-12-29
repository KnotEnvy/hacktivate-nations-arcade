export interface Outcome {
  text: string;
  florins?: number;
  /** Negative is a wound; wounds here never kill. */
  hp?: number;
  maxHp?: number;
  relic?: boolean;
  spell?: boolean;
}

export interface EventChoice {
  label: string;
  /** What it costs or risks, shown on the button. */
  hint: string;
  needsFlorins?: number;
  outcome: Outcome;
  /** With this chance the outcome happens, otherwise `other`. */
  chance?: number;
  other?: Outcome;
}

export interface EventDef {
  id: string;
  title: string;
  lines: [string, string];
  choices: EventChoice[];
}

export const EVENTS: EventDef[] = [
  {
    id: 'inkwell',
    title: 'The Sleeping Scribe',
    lines: [
      'A scribe snores over a brimming inkwell.',
      'The page beneath him is still wet with a spell.',
    ],
    choices: [
      { label: 'Copy the spell', hint: 'Learn a spell, lose 8 health', outcome: { text: 'The ink bites, but the words stay with you.', spell: true, hp: -8 } },
      { label: 'Empty his purse', hint: '+35 florins', outcome: { text: 'He will blame the ape. Everyone does.', florins: 35 } },
    ],
  },
  {
    id: 'joust',
    title: 'Knight Against Snail',
    lines: [
      'A knight in full plate faces a snail of equal size.',
      'Both look to you. Neither is winning.',
    ],
    choices: [
      { label: 'Aid the knight', hint: 'Gain a relic, lose 10 health', outcome: { text: 'He rewards you with something he found lying about.', relic: true, hp: -10 } },
      { label: 'Aid the snail', hint: '+8 maximum health', outcome: { text: 'The snail teaches you patience. It takes a while.', maxHp: 8, hp: 8 } },
    ],
  },
  {
    id: 'torn',
    title: 'A Torn Leaf',
    lines: [
      'A page hangs from the binding by a thread.',
      'Gold leaf glints along the tear.',
    ],
    choices: [
      { label: 'Stitch it', hint: 'Pay 40 florins, gain a relic', needsFlorins: 40, outcome: { text: 'The book remembers who was kind to it.', florins: -40, relic: true } },
      { label: 'Peel the gold', hint: '+45 florins, lose 6 health', outcome: { text: 'The page shrieks. You pretend not to hear.', florins: 45, hp: -6 } },
    ],
  },
  {
    id: 'choir',
    title: 'Angels at Practice',
    lines: [
      'Small angels rehearse in the lower margin.',
      'They are flat, and they know it.',
    ],
    choices: [
      { label: 'Sit and listen', hint: 'Restore 22 health', outcome: { text: 'Flat, but sincere. You feel better.', hp: 22 } },
      { label: 'Give them the note', hint: 'Learn a spell', outcome: { text: 'In thanks they sing you something useful.', spell: true } },
    ],
  },
  {
    id: 'dice',
    title: 'The Ape’s Wager',
    lines: [
      'A marginal ape rattles a dice cup at you.',
      'It has the face of a very honest animal.',
    ],
    choices: [
      { label: 'Wager 30', hint: 'Even odds: 90 florins', needsFlorins: 30, chance: 0.5, outcome: { text: 'Sixes! The ape is furious.', florins: 60 }, other: { text: 'The dice were its own.', florins: -30 } },
      { label: 'Keep walking', hint: 'Nothing ventured', outcome: { text: 'It makes a rude gesture, beautifully drawn.' } },
    ],
  },
  {
    id: 'reliquary',
    title: 'A Locked Reliquary',
    lines: [
      'A jewelled box sits in a niche of painted stone.',
      'The lock is shaped like a mouth.',
    ],
    choices: [
      { label: 'Force it', hint: 'Likely a relic, or 14 damage', chance: 0.65, outcome: { text: 'The lock gives. Something wonderful inside.', relic: true }, other: { text: 'The lock was also a mouth.', hp: -14 } },
      { label: 'Say a prayer', hint: '+5 maximum health', outcome: { text: 'The mouth smiles. You stand a little taller.', maxHp: 5, hp: 5 } },
    ],
  },
  {
    id: 'hive',
    title: 'Bees in the Initial',
    lines: [
      'A swarm has nested inside a great letter B.',
      'Honey drips down the vertical stroke.',
    ],
    choices: [
      { label: 'Take the comb', hint: 'Restore 30, lose 15 florins', outcome: { text: 'You leave a few coins. It seemed polite.', hp: 30, florins: -15 } },
      { label: 'Smoke them out', hint: '+30 florins, lose 5 health', outcome: { text: 'The wax sells well. The stings do not.', florins: 30, hp: -5 } },
    ],
  },
  {
    id: 'hares',
    title: 'The Hares’ Tribunal',
    lines: [
      'Hares in judges’ hoods have a hunter on trial.',
      'They ask you to speak for one side.',
    ],
    choices: [
      { label: 'For the hares', hint: '+40 florins', outcome: { text: 'Justice pays in coin, apparently.', florins: 40 } },
      { label: 'For the hunter', hint: 'Gain a relic, lose 12 health', outcome: { text: 'He slips you an heirloom. The hares throw things.', relic: true, hp: -12 } },
    ],
  },
];

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(
  EVENTS.map(event => [event.id, event])
);

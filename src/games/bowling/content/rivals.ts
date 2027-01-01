// The league ladder: six bowlers, each with a house, an oil pattern and a way
// of talking about it.

import type { PatternId } from '../logic/oil';
import type { Bowler } from '../logic/rival';
import type { BallId } from './balls';
import type { VenueId } from './venues';

export interface Portrait {
  skin: string;
  hair: string;
  shirt: string;
  collar: string;
  style: 'bouffant' | 'slick' | 'twin' | 'bald' | 'bun' | 'pompadour';
  extra: 'glasses' | 'moustache' | 'headband' | 'shades' | 'pearls' | 'none';
}

export interface Rival {
  id: string;
  name: string;
  nickname: string;
  /** For the scoreboard. */
  short: string;
  venue: VenueId;
  pattern: PatternId;
  /** Their ball, their line and how straight they hold it. */
  bowler: Bowler;
  style: string;
  intro: string;
  cheer: string;
  groan: string;
  lose: string;
  win: string;
  /** Ball won by beating them, if any. */
  reward: BallId | null;
  portrait: Portrait;
}

/** Each rival's favourite first ball on their own oil, in board numbers. */
const LINES = {
  shelly: { stance: 12, target: 9, hook: 3, power: 0.46 },
  duke: { stance: 11, target: 12, hook: 2, power: 0.92 },
  yuki: { stance: 16, target: 14, hook: 3, power: 0.61 },
  lou: { stance: 20, target: 16, hook: 5, power: 0.8 },
  odette: { stance: 21, target: 19, hook: 1, power: 0.64 },
  vance: { stance: 21, target: 15, hook: 5, power: 0.66 },
};

export const RIVALS: Rival[] = [
  {
    id: 'shelly', name: 'Shelly Marlowe', nickname: 'Snacks', short: 'SHELLY', venue: 'maple', pattern: 'house',
    style: 'Friendly, hungry, inconsistent', intro: "Loser buys the nachos. I'm very motivated.", cheer: 'Did you see that?!',
    bowler: { ball: 'atomic', line: LINES.shelly, stray: { rack: 4.1, spare: 1.1 } },
    groan: 'Cheese on my fingers.', lose: 'Fine. Extra jalapenos, though.', win: 'Nachos! You, wallet. Now.', reward: 'atomic',
    portrait: { skin: '#f0c19a', hair: '#b5462c', shirt: '#d9b44a', collar: '#7d8a35', style: 'bouffant', extra: 'headband' },
  },
  {
    id: 'duke', name: 'Duke Pettaway', nickname: 'The Rocket', short: 'DUKE', venue: 'atomic', pattern: 'short',
    style: 'Throws everything flat out', intro: 'Speed is a lifestyle, pal.', cheer: 'BOOM! Re-entry!',
    bowler: { ball: 'sledge', line: LINES.duke, stray: { rack: 1.49, spare: 0.95 } },
    groan: 'Houston, we have a split.', lose: 'My thrusters were cold.', win: 'Lift off without you.', reward: 'sledge',
    portrait: { skin: '#8d5a3a', hair: '#20140f', shirt: '#62d3c5', collar: '#ff8a3d', style: 'slick', extra: 'moustache' },
  },
  {
    id: 'yuki', name: 'Yuki Tanabe', nickname: 'Stardust', short: 'YUKI', venue: 'starlite', pattern: 'house',
    style: 'Cool under blacklight', intro: 'The lights go down. My average goes up.', cheer: 'Cosmic.',
    bowler: { ball: 'comet', line: LINES.yuki, stray: { rack: 1.3, spare: 0.93 } },
    groan: 'Mercury is in retrograde.', lose: 'You glow tonight.', win: 'Written in the stars.', reward: 'comet',
    portrait: { skin: '#efc7a2', hair: '#2b2050', shirt: '#b260ff', collar: '#3fe0e8', style: 'twin', extra: 'none' },
  },
  {
    id: 'lou', name: 'Big Lou Ferrante', nickname: 'Thunder Gut', short: 'LOU', venue: 'sunset', pattern: 'long',
    style: 'Raw power, soft heart', intro: 'Thirty years on these lanes, kid.', cheer: "That's how Nonna did it!",
    bowler: { ball: 'owl', line: LINES.lou, stray: { rack: 0.9, spare: 0.89 } },
    groan: 'Ten pin! Always the ten pin!', lose: 'You bowl like you mean it.', win: 'Come back after some spaghetti.', reward: 'owl',
    portrait: { skin: '#dfa878', hair: '#3a2a22', shirt: '#ef4f43', collar: '#ffd25a', style: 'bald', extra: 'moustache' },
  },
  {
    id: 'odette', name: 'Odette Finch', nickname: 'The Professor', short: 'ODETTE', venue: 'reading', pattern: 'sport',
    style: 'Never misses a spare', intro: 'I have read your scorecard. Twice.', cheer: 'Precisely as calculated.',
    bowler: { ball: 'house', line: LINES.odette, stray: { rack: 0.35, spare: 0.15 } },
    groan: 'An anomaly. Note it.', lose: 'I shall revise my thesis.', win: 'Class dismissed.', reward: null,
    portrait: { skin: '#c98d66', hair: '#d9d4cc', shirt: '#2f6b4f', collar: '#f0e7cc', style: 'bun', extra: 'glasses' },
  },
  {
    id: 'vance', name: 'Vance Valentine', nickname: 'The Velvet Thunder', short: 'VANCE', venue: 'velvet', pattern: 'champion',
    style: 'Twelve-time league champion', intro: 'Sweetheart, the trophy already has my name on it.',
    bowler: { ball: 'crown', line: LINES.vance, stray: { rack: 0.47, spare: 0.27 } },
    cheer: 'Velvet. Thunder.', groan: 'Somebody bumped my aura.', lose: 'Take the crown. Polish it weekly.',
    win: 'Autographs are two dollars.', reward: 'crown',
    portrait: { skin: '#e9b48b', hair: '#f2c14e', shirt: '#6e0f27', collar: '#ffe08a', style: 'pompadour', extra: 'shades' },
  },
];

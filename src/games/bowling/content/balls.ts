// The ball rack. Each ball trades something for something.

export type BallId = 'house' | 'spare' | 'atomic' | 'sledge' | 'comet' | 'owl' | 'crown';

export interface BowlingBallSpec {
  id: BallId;
  name: string;
  pounds: number;
  /** Sideways bite when spinning. */
  hook: number;
  /** How much dry lane it takes before the hook is spent. */
  skid: number;
  /** Share of friction left on oil. */
  grip: number;
  /** Speed multiplier for the same swing. */
  pace: number;
  colors: [string, string, string];
  blurb: string;
  /** Three bars for the rack card, 1..5. */
  bars: { power: number; hook: number; control: number };
  unlock: string;
}

export const BALLS: Record<BallId, BowlingBallSpec> = {
  house: {
    id: 'house', name: 'Maple Swirl', pounds: 14, hook: 1, skid: 1, grip: 0.14, pace: 1,
    colors: ['#c8702d', '#7a3310', '#f4c27a'], blurb: 'The alley standard. Does what you ask.',
    bars: { power: 3, hook: 3, control: 4 }, unlock: 'Yours from the start',
  },
  spare: {
    id: 'spare', name: 'Pearl Plastic', pounds: 14, hook: 0.16, skid: 0.6, grip: 0.08, pace: 1.02,
    colors: ['#f3efe2', '#b9b4a4', '#ffffff'], blurb: 'Barely hooks. Made for picking up spares.',
    bars: { power: 2, hook: 1, control: 5 }, unlock: 'Yours from the start',
  },
  atomic: {
    id: 'atomic', name: 'Atomic Teal', pounds: 15, hook: 1.3, skid: 1.05, grip: 0.12, pace: 0.99,
    colors: ['#1fa39a', '#0b514f', '#a5f0dd'], blurb: 'Reactive cover: a sharper, later turn.',
    bars: { power: 4, hook: 4, control: 3 }, unlock: 'Beat Shelly',
  },
  sledge: {
    id: 'sledge', name: 'The Sledge', pounds: 16, hook: 0.8, skid: 1, grip: 0.14, pace: 0.95,
    colors: ['#3a3f4a', '#14161c', '#9aa3b5'], blurb: 'Heavy. Drives straight through the deck.',
    bars: { power: 5, hook: 2, control: 4 }, unlock: 'Beat Duke',
  },
  comet: {
    id: 'comet', name: 'Cherry Comet', pounds: 12, hook: 1.45, skid: 0.9, grip: 0.16, pace: 1.07,
    colors: ['#d92f55', '#7b0f2c', '#ffc2cf'], blurb: 'Light and fast, hooks hard, deflects more.',
    bars: { power: 2, hook: 5, control: 2 }, unlock: 'Beat Yuki',
  },
  owl: {
    id: 'owl', name: 'Night Owl', pounds: 15, hook: 1.65, skid: 0.95, grip: 0.06, pace: 0.98,
    colors: ['#4b2f8f', '#1b0f3d', '#ffd36b'], blurb: 'Skids long, then snaps left. For the bold.',
    bars: { power: 4, hook: 5, control: 1 }, unlock: 'Beat Big Lou',
  },
  crown: {
    id: 'crown', name: 'Gold Crown', pounds: 16, hook: 1.2, skid: 1.05, grip: 0.11, pace: 1,
    colors: ['#f2b93b', '#94630c', '#fff0b3'], blurb: "The champion's ball. Power and poise.",
    bars: { power: 5, hook: 4, control: 4 }, unlock: 'Win the league',
  },
};

export const BALL_ORDER: BallId[] = ['house', 'spare', 'atomic', 'sledge', 'comet', 'owl', 'crown'];

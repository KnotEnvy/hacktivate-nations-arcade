import type { Shot } from './bot';

const shot = (angle: number, power: number, wait = 0.5): Shot => ({ angle, power, wait });

// Found by the bot in bot.ts, one route a hole, all inside par.
export const SOLUTIONS: Shot[][] = [
  [shot(0, 76)],
  [shot(12, 100), shot(0, 36)],
  [shot(0, 96), shot(0, 12)],
  [shot(340, 92, 2.9)],
  [shot(44, 92)],
  [shot(248, 92), shot(0, 8)],
  [shot(332, 76), shot(56, 20)],
  [shot(332, 88), shot(0, 8)],
  [shot(312, 100), shot(40, 32)],
];

import type { GameDefinition } from '@/games/shared/definition';

// The game reads taps, holds and clicks itself, so it needs no touch pad.
//
// Scoring limits, from the rules in MinesweeperGame and Board:
//   * 10 per safe tile opened (at most 220, on hard), a clear bonus of
//     300 / 1,000 / 2,000 and 10 per second under par (60 / 200 / 300 s).
//     The most one field can pay is hard: 2,200 + 2,000 + 3,000 = 7,200.
//     A new field starts again from zero.
//   * The first press's opening scores only if the field is cleared, so a
//     blind press pays nothing. A clear then scores it at once, and a flood
//     can open much of a field, so the whole of the maximum is allowed as
//     grace and the rate hardly matters.
//   * pickups are the flags standing on a clear: at most 60 mines.
export const definition: GameDefinition = {
  id: 'minesweeper',
  ownTitle: true,
  // A taller field window and thumb controls on an upright phone.
  upright: true,
  // Every row has touch wording: the pause menu shows these on a phone.
  controls: [
    { action: 'Open a tile', keys: 'Click, or arrows and Space', touch: 'Tap' },
    { action: 'Flag', keys: 'Right-click, hold or F', touch: 'Hold, or FLAG' },
    { action: 'Open around a number', keys: 'Click it', touch: 'Tap it' },
    { action: 'Field size', keys: '1, 2, 3', touch: 'Tap a size' },
    { action: 'Show a safe square and why', keys: 'H', touch: 'HINT' },
  ],
  touch: 'native',
  // X on a standard pad: flag. A already sends Space, the d-pad the arrows.
  gamepad: { 2: 'KeyF' },
  // Weighted to flags, paid only on a clear: random clicking scores too.
  payout: { scorePerCoin: 12, coinsPerPickup: 34, maxCoinsPerMinute: 360 },
  scoring: {
    maxScore: 10_000,
    maxScorePerSecond: 100,
    scoreGrace: 8_000,
    maxPickups: 100,
    metrics: {
      cells_cleared: 400,
      games_won: 1,
      fast_win: 60,
      flags_used: 400,
    },
  },
};

// How to answer oil that has moved: roll the chosen line on the lane as it is
// and on a freshly oiled one, and if wear has carried it out of the pocket, find
// the smallest change of feet or hook that brings it back.

import type { BallId } from '../content/balls';
import { BOARD, boardOf, boardX } from './boards';
import { HEAD_Z, LANE_HALF, OilLane } from './oil';
import { launch, stepBall, type Throw } from './physics';

/** Boards of movement at the pins before it is worth saying anything. */
const MOVED = 3;
/** Where a ball should arrive, counted from the side the hook comes back from. */
const POCKET: [number, number] = [16.5, 23.5];
const FARTHEST_STEP = 6;

/** The board, fractional, on which this throw reaches the pins. */
export function arrivalBoard(oil: OilLane, t: Throw, ball: BallId): number {
  const rolling = launch(t, ball);
  while (!rolling.done && rolling.z < HEAD_Z - 6) stepBall(rolling, oil, []);
  return (LANE_HALF - rolling.x) / BOARD + 0.5;
}

/** A sentence to show before a first ball, or null while the line still works. */
export function oilAdvice(oil: OilLane, t: Throw, ball: BallId): string | null {
  const now = arrivalBoard(oil, t, ball);
  if (Math.abs(now - arrivalBoard(new OilLane(oil.pattern), t, ball)) < MOVED)
    return null;
  // A right-hander's pocket, mirrored for a ball hooking the other way
  const side = (board: number) => (t.hook < 0 ? 40 - board : board);
  const inPocket = (board: number) =>
    side(board) >= POCKET[0] && side(board) <= POCKET[1];
  if (inPocket(now)) return null;

  const stance = boardOf(t.stance);
  for (let step = 1; step <= FARTHEST_STEP; step++) {
    for (const way of [1, -1]) {
      const board = stance + way * step;
      if (board < 3 || board > 37) continue;
      if (inPocket(arrivalBoard(oil, { ...t, stance: boardX(board) }, ball))) {
        return `Oil has worn: stand ${step} ${step === 1 ? 'board' : 'boards'} ${way > 0 ? 'left' : 'right'}`;
      }
    }
  }
  if (
    t.hook !== 0 &&
    inPocket(
      arrivalBoard(oil, { ...t, hook: t.hook - Math.sign(t.hook) }, ball)
    )
  ) {
    return 'Oil has worn: take off one HOOK';
  }
  return 'Oil has worn: move your aim';
}

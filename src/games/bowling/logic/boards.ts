// Bowlers count the 39 boards of a lane from the right.

import { LANE_HALF } from './oil';

export const BOARD = (LANE_HALF * 2) / 39;
/** Centre of board n. */
export const boardX = (n: number): number => LANE_HALF - (n - 0.5) * BOARD;
export const boardOf = (x: number): number => Math.round((LANE_HALF - x) / BOARD + 0.5);

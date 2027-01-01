/** The crossing's grid on the 800x600 picture, bottom row last. */
export const WIDTH = 800;
export const HEIGHT = 600;
export const HUD_H = 44;
export const CELL = 44;

/** Row centres: goal coves, five water rows, median, four road rows, start. */
export const ROW_Y = [82, 130, 174, 218, 262, 306, 350, 394, 438, 482, 526, 574] as const;

export const GOAL_ROW = 0;
export const MEDIAN_ROW = 6;
export const START_ROW = 11;
export const RIVER_ROWS = [1, 2, 3, 4, 5] as const;
export const ROAD_ROWS = [7, 8, 9, 10] as const;

export const isRiver = (row: number): boolean => row >= 1 && row <= 5;
export const isRoad = (row: number): boolean => row >= 7 && row <= 10;

export const PAD_X = [80, 240, 400, 560, 720] as const;
/** How far off a cove's centre a hop may aim and still land in it. */
export const PAD_REACH = 40;

export const FROG_HALF = 13;
export const HOP_TIME = 0.13;
export const FAST_HOP_TIME = 0.09;
export const START_X = WIDTH / 2;

/** Turning a handful of taps along to a click into a latency offset. */
export const CALIBRATION_BPM = 100;
export const LISTEN_BEATS = 4;
export const TAP_BEATS = 16;

export interface Calibration {
  /** Seconds the player's strikes read late. */
  offset: number;
  /** Typical distance of a tap from their own middle. */
  spread: number;
  used: number;
}

export const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * `errors` are tap time minus beat time, in seconds. Wild taps are dropped;
 * null when too few are left to mean anything.
 */
export function calibrate(errors: number[]): Calibration | null {
  if (errors.length < 8) return null;
  const middle = median(errors);
  const kept = errors.filter(e => Math.abs(e - middle) < 0.12);
  if (kept.length < 8) return null;
  const offset = median(kept);
  return {
    offset: Math.max(-0.25, Math.min(0.35, offset)),
    spread: median(kept.map(e => Math.abs(e - offset))),
    used: kept.length,
  };
}

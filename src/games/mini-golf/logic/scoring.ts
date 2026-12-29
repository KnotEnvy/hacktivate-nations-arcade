// Par, medals, coins and the run's totals.

export const STROKE_LIMIT = 8;

export type Medal = 0 | 1 | 2 | 3;
export const MEDAL_NAMES = ['', 'Bronze', 'Silver', 'Gold'] as const;

/** Gold is under par, silver par, bronze one over. */
export function medalFor(strokes: number, par: number): Medal {
  if (strokes <= 0) return 0;
  if (strokes < par) return 3;
  if (strokes === par) return 2;
  return strokes === par + 1 ? 1 : 0;
}

export function holeName(strokes: number, par: number): string {
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  if (d <= -2) return 'Eagle!';
  if (d === -1) return 'Birdie!';
  if (d === 0) return 'Par';
  if (d === 1) return 'Bogey';
  if (d === 2) return 'Double bogey';
  return `${d} over`;
}

/** Coin pickups for a hole. The shell pays ten coins a pickup. */
export function holePickups(strokes: number, par: number): number {
  if (strokes === 1) return 100;
  const d = strokes - par;
  if (d <= -2) return 50;
  if (d === -1) return 25;
  if (d === 0) return 10;
  if (d === 1) return 5;
  if (d === 2) return 2;
  return 1;
}

/** The server pays no more than this for one run, so never promise more. */
export const COIN_CAP = 5000;

/** What the shell will pay for these pickups and score. */
export const paidCoins = (pickups: number, score = 0): number =>
  Math.min(COIN_CAP, Math.floor(score / 100) + pickups * 10);

/** Extra pickups for finishing the round under par. */
export const underParPickups = (totalStrokes: number, totalPar: number): number =>
  totalStrokes < totalPar ? (totalPar - totalStrokes) * 20 : 0;

export interface RoundTotals {
  holes: number;
  strokes: number;
  par: number;
  holeInOnes: number;
  birdies: number;
  golds: number;
  medalPoints: number;
}

export function totals(card: readonly number[], pars: readonly number[]): RoundTotals {
  const out: RoundTotals = {
    holes: card.length,
    strokes: 0,
    par: 0,
    holeInOnes: 0,
    birdies: 0,
    golds: 0,
    medalPoints: 0,
  };
  card.forEach((strokes, i) => {
    out.strokes += strokes;
    out.par += pars[i];
    if (strokes === 1) out.holeInOnes++;
    if (strokes < pars[i]) out.birdies++;
    const medal = medalFor(strokes, pars[i]);
    if (medal === 3) out.golds++;
    out.medalPoints += medal;
  });
  return out;
}

export const relative = (diff: number): string =>
  diff === 0 ? 'E' : diff > 0 ? `+${diff}` : `${diff}`;

/** The leaderboard score: fewer strokes and more style score higher. */
export const roundScore = (card: readonly number[], pars: readonly number[], pickups: number): number => {
  const t = totals(card, pars);
  return Math.max(0, t.par * 100 - t.strokes * 10 + pickups);
};

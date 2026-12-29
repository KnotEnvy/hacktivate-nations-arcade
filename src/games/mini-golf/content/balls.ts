// Cosmetic balls, earned with medals. They all roll the same.

export interface BallSkin {
  id: string;
  name: string;
  /** Medal points (best medal per hole, 3 for gold) needed. */
  needs: number;
  base: string;
  shade: string;
  mark: string;
  pattern: 'dimple' | 'stripe' | 'star' | 'swirl' | 'eight';
}

export const BALL_SKINS: BallSkin[] = [
  { id: 'classic', name: 'Classic', needs: 0, base: '#fbfaf4', shade: '#b9bcc4', mark: '#c9ccd4', pattern: 'dimple' },
  { id: 'tangerine', name: 'Tangerine', needs: 5, base: '#ff9d2e', shade: '#b4540a', mark: '#fff0d6', pattern: 'stripe' },
  { id: 'skipper', name: 'Skipper', needs: 11, base: '#2f7de1', shade: '#123f86', mark: '#ffffff', pattern: 'star' },
  { id: 'marble', name: 'Marble', needs: 17, base: '#57c7a8', shade: '#1d6f66', mark: '#f3fff9', pattern: 'swirl' },
  { id: 'eight', name: 'Lucky Eight', needs: 23, base: '#2b2a31', shade: '#0c0c10', mark: '#ffffff', pattern: 'eight' },
];

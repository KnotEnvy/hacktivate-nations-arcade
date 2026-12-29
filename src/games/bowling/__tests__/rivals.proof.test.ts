// Each rival's average over many games of real balls. Slow, so only with PROOF=1:
//   PROOF=1 npx jest --config jest.dev.config.js src/games/bowling/__tests__/rivals.proof

import { createRng } from '@/games/shared/fx/juice';
import { RIVALS } from '../content/rivals';
import { finalScore, newMatch } from '../logic/match';
import { RivalTurn } from '../state/rivalTurn';

const GAMES = 250;
/** What the ladder averaged when rival balls were drawn from odds. */
const AVERAGES = [119.6, 142.1, 157.5, 169.3, 180.4, 196.8];
const proof = process.env.PROOF === '1' ? it : it.skip;

describe('the ladder averages', () => {
  proof(
    'holds with real balls on the lane',
    () => {
      const rng = createRng(77);
      const found = RIVALS.map(rival => {
        const turn = new RivalTurn(rng);
        let total = 0;
        for (let game = 0; game < GAMES; game++) {
          const match = newMatch();
          turn.open(rival);
          while (match.rivalState.frame < 10) {
            turn.begin(match);
            turn.finish(match);
          }
          total += finalScore(match.rivalRolls);
        }
        return Math.round((total / GAMES) * 10) / 10;
      });
      process.stdout.write(`Rival averages over ${GAMES} games: ${found.join(', ')}\n`);
      found.forEach((average, i) => expect(Math.abs(average - AVERAGES[i])).toBeLessThan(5));
    },
    1_800_000
  );
});

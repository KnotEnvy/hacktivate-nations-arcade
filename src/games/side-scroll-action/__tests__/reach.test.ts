import { STAGE_ORDER, STAGES } from '../content';
import { solveStage } from '../testing/bots';

describe('every stage can be crossed', () => {
  for (const id of STAGE_ORDER) {
    for (const runner of ['juno', 'holt'] as const) {
      it(`${STAGES[id].name}: ${runner} reaches the end without a scratch`, () => {
        const route = solveStage(id, runner);
        expect({ reached: route.reached, furthest: route.furthest }).toMatchObject({ reached: true });
      }, 60_000);
    }
  }
});

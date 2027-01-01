// The whole game played through its own loop with everything switched on, by a
// pilot with human limits. Takes many minutes, so it runs only when asked:
//   PROOF=1 npx jest --config jest.dev.config.js src/games/side-scroll-action/__tests__/proof
// Add -t to pick one part, for example -t "juno on Standard".

import { STAGE_ORDER } from '../content';
import { RUSH } from '../meta/run';
import { CLUMSY, COMPETENT } from '../testing/pilot';
import { cabinet, playCampaign, summarise, type StageLog } from '../testing/playthrough';

const proof = process.env.PROOF ? describe : describe.skip;
const LONG = 3_000_000;
const report = (title: string, logs: StageLog[]) =>
  process.stdout.write(`${title}\n${logs.map(summarise).join('\n')}\n`);

proof('proof of play', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it.each(['juno', 'holt'] as const)(
    '%s on Standard clears all four stages with no upgrades',
    runner => {
      const { stages, cab } = playCampaign(runner, 'standard', COMPETENT, { patience: 0, limit: 600 });
      report(`${runner}, Standard`, stages);
      expect(stages.filter(s => s.cleared).map(s => s.stage)).toEqual(STAGE_ORDER);
      cab.game.destroy();
    },
    LONG
  );

  it.each(['juno', 'holt'] as const)(
    'a clumsy %s on Rookie with assists clears the first two stages',
    runner => {
      const { stages, cab } = playCampaign(runner, 'rookie', CLUMSY, {
        stages: 2,
        patience: 1,
        limit: 900,
        extraHealth: true,
        autoFire: true,
      });
      report(`${runner}, clumsy Rookie`, stages);
      expect(stages.filter(s => s.cleared).map(s => s.stage)).toEqual(['yard', 'train']);
      cab.game.destroy();
    },
    LONG
  );

  it(
    'campaign, score attack and boss rush are saved and survive a reload',
    () => {
      const { stages, cab } = playCampaign('juno', 'standard', COMPETENT, { patience: 1, limit: 600 });
      report('campaign', stages);
      // The last tally offers only the workshop and the way out.
      cab.press('Space');
      expect(cab.game.isGameOver()).toBe(true);

      // Play again comes back to the briefing; step out to the title from there.
      const again = () => {
        cab.game.restart();
        cab.run(30);
        cab.press('KeyC');
        cab.press('KeyC');
      };
      again();
      for (const code of ['ArrowDown', 'Space', 'Space', 'Space']) cab.press(code);
      const attack = cab.playStage(COMPETENT, 21, 600);
      report('score attack', [attack]);
      cab.run(60);
      cab.press('Space');
      expect(cab.game.isGameOver()).toBe(true);

      again();
      for (const code of ['ArrowDown', 'ArrowDown', 'Space', 'Space']) cab.press(code);
      const bosses: StageLog[] = [];
      while (cab.view() === 'play') {
        bosses.push(cab.playStage(COMPETENT, 31 + bosses.length, 600));
        cab.run(60);
        if (!bosses[bosses.length - 1].cleared || bosses.length === RUSH.length) break;
        cab.press('Space');
      }
      report('boss rush', bosses);
      const saved = cab.game.snapshot().save;
      cab.game.destroy();

      const reloaded = cabinet();
      expect(reloaded.game.snapshot().save).toEqual(saved);
      expect(saved.cleared).toEqual(STAGE_ORDER);
      expect(saved.bestScore.yard).toBeGreaterThan(0);
      expect(saved.scrap).toBeGreaterThan(0);
      expect(bosses.filter(b => b.cleared)).toHaveLength(RUSH.length);
      expect(saved.rushBest).toBeGreaterThan(0);
      reloaded.game.destroy();
    },
    LONG
  );
});

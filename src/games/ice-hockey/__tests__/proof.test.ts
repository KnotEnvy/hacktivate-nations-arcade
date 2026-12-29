/**
 * Long runs: a whole season through the menus, and balance. Skipped unless
 * asked:
 *   PROOF=1 npx jest --config jest.dev.config.js src/games/ice-hockey/__tests__/proof
 */
import { makeCanvas } from '@/games/shared/gameTestHarness';
import { DIFFICULTY_IDS } from '../content/rules';
import { TEAMS } from '../content/teams';
import { profileStore } from '../season/save';
import { Bot, SKILLS } from '../testing/bot';
import { Driver } from '../testing/driver';
import { marginLine, styleLine, type PlayerKind } from '../testing/margins';
import { quietCanvases } from '../testing/quiet';
import { startSeason, withinLimits } from '../testing/runs';

quietCanvases();

const proof = process.env.PROOF ? describe : describe.skip;
const PLAYERS: PlayerKind[] = ['beginner', 'average', 'expert', 'precise'];
const say = (line: string) => process.stdout.write(`${line}\n`);

proof('proof', () => {
  it('plays a season to the cup through menus, matches and play again', () => {
    localStorage.clear();
    const d = new Driver(makeCanvas(), 7);
    startSeason(d);
    const bot = new Bot(SKILLS.expert, 3);
    const sent = new Set<string>();
    let matches = 0;
    while (profileStore.load().season?.stage !== 'done' && matches < 12) {
      d.click('play');
      d.playOut(bot);
      expect(d.screenName).toBe('ResultScreen');
      d.frames(60);
      d.click('continue');
      expect(d.game.isGameOver()).toBe(true);
      matches++;
      for (const key of withinLimits(d)) sent.add(key);
      const last = d.screen as unknown as { summary: { score: number[] } };
      say(`match ${matches}: ${last.summary.score.join('-')}`);
      d.game.restart();
      expect(d.game.getScore().score).toBe(0);
    }
    const profile = profileStore.load();
    say(
      `season: ${matches} matches, champion ${profile.season?.champion}, career ${profile.career.wins}-${profile.career.losses}-${profile.career.ties}, metrics ${[...sent].join(' ')}`
    );
    expect(profile.season?.stage).toBe('done');
    expect(profile.season?.champion).toBe('comets');
    expect(profile.career.titles).toBe(1);
    // Seven league rounds, a semi-final and at least two finals.
    expect(matches).toBeGreaterThanOrEqual(10);
    expect([...sent]).toEqual(
      expect.arrayContaining(['ih_wins', 'ih_playoffs', 'ih_championships'])
    );
  }, 600000);

  it('clubs play differently', () => {
    for (const team of TEAMS) say(styleLine(team.id, 24));
  }, 600000);

  it('margins', () => {
    for (const [home, away, training] of [
      ['comets', 'comets', 0],
      ['anvils', 'stokers', 2],
    ] as const) {
      for (const difficulty of DIFFICULTY_IDS) {
        for (const player of PLAYERS) {
          say(
            marginLine({
              home,
              away,
              training,
              difficulty,
              player,
              games: 16,
            })
          );
        }
      }
    }
  }, 1800000);
});

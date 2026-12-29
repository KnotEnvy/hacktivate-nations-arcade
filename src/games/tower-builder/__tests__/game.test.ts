import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { currentSaveOwner, gameSaveKey } from '@/games/shared/save/GameSave';
import type { TowerRun } from '../core/run';
import { definition } from '../definition';
import { createBot, SKILLS } from '../testing/bot';
import { TowerBuilderGame } from '../TowerBuilderGame';

const runOf = (h: Harness) => (h.game as unknown as { run: TowerRun }).run;

/** Play with a bot pressing Space until it reaches `floors`, then miss. */
function playRun(h: Harness, floors: number): void {
  const press = createBot(SKILLS.expert, 3);
  let down = false;
  jest
    .mocked(h.services.input.isKeyPressed)
    .mockImplementation(code => down && code === 'Space');
  for (let i = 0; i < 40_000 && !h.game.isGameOver?.(); i++) {
    const run = runOf(h);
    if (down) down = false;
    else if (run.phase === 'swing') {
      const off = Math.abs(run.trolleyX - run.topX);
      down = run.height < floors ? press(run, 1 / 60) : off > 215;
    }
    step(h, 1);
  }
}

beforeEach(() => localStorage.clear());

describe('a whole run', () => {
  it('builds, fails, pays out and remembers the crew', () => {
    const h = initGame(new TowerBuilderGame());
    playRun(h, 16);

    expect(h.game.isGameOver?.()).toBe(true);
    const result = h.game.getScore?.() as unknown as Record<string, number>;
    expect(result.height_reached).toBeGreaterThanOrEqual(10);
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThanOrEqual(definition.scoring!.maxScore);
    expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);

    const saved = JSON.parse(
      localStorage.getItem(
        gameSaveKey('tower-builder', currentSaveOwner())
      ) as string
    );
    expect(saved.best).toBe(result.height_reached);
    expect(saved.xp).toBeGreaterThanOrEqual(result.height_reached);
  });

  it('starts clean after a restart', () => {
    const h = initGame(new TowerBuilderGame());
    playRun(h, 6);
    h.game.restart?.();
    step(h, 2);
    expect(h.game.isGameOver?.()).toBe(false);
    expect(runOf(h).height).toBe(0);
    expect(h.game.getScore?.()).toMatchObject({
      score: 0,
      pickups: 0,
      height_reached: 0,
      total_perfects: 0,
    });
  });

  it('ignores a key still held from the Start button', () => {
    const h = initGame(new TowerBuilderGame());
    jest
      .mocked(h.services.input.isKeyPressed)
      .mockImplementation(code => code === 'Enter');
    step(h, 30);
    expect(runOf(h).phase).toBe('swing');
    expect(runOf(h).height).toBe(0);
  });
});

it('sends every metric its achievements and limits name', () => {
  const h = initGame(new TowerBuilderGame());
  const sent = Object.keys(h.game.getScore?.() ?? {});
  for (const { requirement } of definition.achievements ?? []) {
    expect(sent).toContain(requirement.type);
  }
  for (const metric of Object.keys(definition.scoring?.metrics ?? {})) {
    expect(sent).toContain(metric);
  }
});

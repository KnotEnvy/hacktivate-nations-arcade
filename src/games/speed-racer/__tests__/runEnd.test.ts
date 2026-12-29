// A finished run stays finished, and the next one starts from nothing. The
// playtest reported Space driving a dead run on; it was "Play again" starting a
// new one, which these pin down.

import { initGame } from '@/games/shared/gameTestHarness';
import { Race } from '@/games/speed-racer/sim/race';
import { SpeedRacerGame } from '@/games/speed-racer/SpeedRacerGame';

it('a run that is over does not move, score or count on, whatever is pressed', () => {
  const h = initGame(new SpeedRacerGame({ seed: 3 }));
  const held = new Set<string>();
  const input = h.services.input as unknown as { isKeyPressed: jest.Mock };
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  const race = (h.game as unknown as { race: Race }).race;
  for (let i = 0; i < 600; i++) h.game.update(1 / 60);

  race.phase = 'over';
  h.game.update(1 / 60);
  expect(h.game.isGameOver?.()).toBe(true);
  const ended = JSON.stringify([h.game.getScore!(), race.stats]);

  held.add('Space');
  held.add('ArrowUp');
  for (let i = 0; i < 600; i++) h.game.update(1 / 60);
  expect(JSON.stringify([h.game.getScore!(), race.stats])).toBe(ended);
  expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);
});

it('play again starts a new race from zero', () => {
  const h = initGame(new SpeedRacerGame({ seed: 3 }));
  const internals = h.game as unknown as { race: Race };
  for (let i = 0; i < 1200; i++) h.game.update(1 / 60);
  const first = internals.race;
  expect(first.stats.distance).toBeGreaterThan(500);
  first.phase = 'over';
  h.game.update(1 / 60);

  h.game.restart?.();
  expect(internals.race).not.toBe(first);
  expect(h.game.getScore!()).toMatchObject({
    score: 0,
    pickups: 0,
    timePlayedMs: 0,
    distance: 0,
    pacifist_distance: 0,
    shots_fired: 0,
    max_speed: 0,
    enemies_destroyed: 0,
  });
  expect(internals.race.lives).toBe(new Race(() => 0.5).lives);
});

it('the pacifist mile is the longest quiet stretch on either side of a shot', () => {
  type Driver = { travel(metres: number): void; fire(dt: number, input: object): void };
  const quiet = { steer: 0, throttle: false, brake: false, drift: false, fire: false, boost: false, weapon: false };
  const race = new Race(() => 0.5);
  const driver = race as unknown as Driver;
  race.phase = 'race';
  const shoot = () => {
    driver.fire(1, { ...quiet, fire: true });
  };

  driver.travel(600);
  shoot();
  driver.travel(600);
  expect(race.stats.distance).toBe(1200);
  expect(race.stats.pacifist_distance).toBe(600); // 1.2 km driven, no quiet kilometre

  shoot();
  driver.travel(1100); // a quiet stretch after a shot counts
  shoot();
  driver.travel(100);
  expect(race.stats.shots_fired).toBe(3);
  expect(race.stats.pacifist_distance).toBe(1100); // and a later shot does not take it back
});

/**
 * The laws of the rink, the league and the payouts.
 */
import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  tacticsForStyle,
} from '../content/rules';
import { TEAMS, teamById } from '../content/teams';
import { payoutMultiplier } from '../season/payout';
import { parseProfile } from '../season/save';
import {
  finalists,
  newSeason,
  nextFixture,
  playoffTeams,
  recordResult,
  ROUNDS,
  schedule,
  standings,
} from '../season/season';
import { gainPuck, pass } from '../sim/actions';
import { goalieSkill, PULLED_AFTER } from '../sim/goalie';
import { autoSwitch, manualSwitch } from '../sim/control';
import {
  createMatch,
  isDecided,
  scoreGoal,
  stepMatch,
  strength,
} from '../sim/match';
import { boardContact, CY, PUCK_R, RINK_H, RINK_W } from '../sim/rink';
import { restoreSnapshot, takeSnapshot } from '../sim/snapshot';
import { idleCommand, type Match } from '../sim/types';

const match = (suddenDeath = false, human = true, seed = 4): Match => {
  const home = teamById('herons');
  const away = teamById('anvils');
  const m = createMatch({
    home,
    away,
    difficulty: DIFFICULTIES.pro,
    assists: DEFAULT_ASSISTS,
    periodSeconds: 45,
    suddenDeath,
    tactics: [tacticsForStyle(home.style), tacticsForStyle(away.style)],
    training: null,
    human,
    seed,
  });
  m.phase = 'play';
  return m;
};

describe('the ice', () => {
  it('keeps the puck and every skater inside the boards for a whole match', () => {
    const m = match(false, false, 9);
    m.phase = 'faceoff' as Match['phase'];
    // One assertion at the end: thousands of them are what makes a test slow.
    let strays = 0;
    for (let i = 0; i < 60 * 400 && m.phase !== 'over'; i++) {
      stepMatch(m, 1 / 60, null);
      m.events.length = 0;
      const { puck } = m;
      if (boardContact(puck.x, puck.y, PUCK_R - 2)) strays++;
      for (const s of m.skaters) {
        if (!s.active) continue;
        if (s.x <= 0 || s.x >= RINK_W || s.y <= 0 || s.y >= RINK_H) strays++;
      }
    }
    expect(strays).toBe(0);
    expect(m.phase).toBe('over');
    expect(m.score[0] + m.stats[1].saves).toBeGreaterThan(0);
  });

  it('frees the man in the box when the power play scores', () => {
    const m = match();
    m.penalties.push({ skater: 4, side: 1, left: 20, reason: 'Tripping' });
    m.skaters[4].active = false;
    expect(strength(m, 1)).toBe(2);
    gainPuck(m, m.skaters[0]);
    scoreGoal(m, 0);
    expect(m.goals[0].powerPlay).toBe(true);
    expect(strength(m, 1)).toBe(3);
  });

  it('sends in a sharper keeper once five have gone in', () => {
    const m = match();
    const before = goalieSkill(m, 1);
    m.score[0] = PULLED_AFTER;
    expect(goalieSkill(m, 1).delay).toBeLessThan(before.delay);
    expect(goalieSkill(m, 1).speed).toBeGreaterThan(before.speed);
    expect(goalieSkill(m, 0).delay).toBeGreaterThan(goalieSkill(m, 1).delay);
  });

  it('calls overtime decided the moment someone scores', () => {
    const m = match(true);
    m.period = 4;
    expect(isDecided(m)).toBe(false);
    scoreGoal(m, 1);
    expect(isDecided(m)).toBe(true);
  });
});

describe('control', () => {
  it('goes with the pass to the man it is meant for', () => {
    const m = match();
    const [a, b] = m.skaters;
    a.x = 200;
    a.y = CY;
    b.x = 360;
    b.y = CY - 60;
    m.skaters[2].x = 120;
    m.skaters[2].y = CY + 150;
    m.controlled = 0;
    gainPuck(m, a);
    pass(m, a, 1, -1);
    autoSwitch(m);
    expect(m.controlled).toBe(1);
    expect(m.puck.passTo).toBe(1);
  });

  it('follows your own carrier and respects a manual change', () => {
    const m = match();
    m.skaters.slice(0, 3).forEach((s, i) => {
      s.x = 100 + i * 200;
      s.y = CY;
    });
    gainPuck(m, m.skaters[2]);
    m.controlled = 0;
    autoSwitch(m);
    expect(m.controlled).toBe(2);

    // Loose puck by skater 0: asking for another player sticks for a while.
    m.puck.owner = -1;
    m.puck.x = 110;
    m.puck.y = CY;
    m.puck.vx = m.puck.vy = 0;
    m.controlled = 0;
    manualSwitch(m);
    const chosen = m.controlled;
    expect(chosen).not.toBe(0);
    m.sinceSwitch = 1;
    m.sinceManual = 1;
    autoSwitch(m);
    expect(m.controlled).toBe(chosen);
  });

  it('never hands you a man in the box', () => {
    const m = match();
    m.controlled = 0;
    m.skaters[0].active = false;
    m.puck.x = m.skaters[0].x;
    m.puck.y = m.skaters[0].y;
    autoSwitch(m);
    expect(m.skaters[m.controlled].active).toBe(true);
    expect(m.skaters[m.controlled].side).toBe(0);
  });

  it('drives the skater with the command it is given', () => {
    const m = match();
    m.controlled = 0;
    const s = m.skaters[0];
    s.x = 300;
    s.y = CY;
    m.puck.x = 600;
    // The rest stand clear: this is about the command, not who is in the way.
    for (const other of m.skaters.slice(1)) {
      other.x = 100 + other.id * 90;
      other.y = CY + 150;
    }
    const command = { ...idleCommand(), mx: 1 };
    for (let i = 0; i < 30; i++) {
      m.sinceManual = 0;
      stepMatch(m, 1 / 60, command);
    }
    expect(s.x).toBeGreaterThan(330);
  });
});

describe('the league', () => {
  it('has every club meet every other once', () => {
    const pairs = schedule(3)
      .flat()
      .map(p => [...p].sort().join('-'));
    expect(pairs).toHaveLength((TEAMS.length * (TEAMS.length - 1)) / 2);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('runs rounds, playoffs and a best-of-three final', () => {
    const s = newSeason(5, 'foxes', 'pro');
    for (let i = 0; i < ROUNDS; i++) recordResult(s, 6, 0, false);
    expect(s.stage).toBe('semi');
    expect(playoffTeams(s)[0]).toBe('foxes');
    expect(standings(s)[0].points).toBe(ROUNDS * 2);
    recordResult(s, 3, 1, false);
    expect(s.stage).toBe('final');
    expect(finalists(s)).toContain('foxes');
    recordResult(s, 1, 2, true);
    recordResult(s, 2, 1, true);
    expect(s.stage).toBe('final');
    recordResult(s, 4, 2, false);
    expect(s.stage).toBe('done');
    expect(s.champion).toBe('foxes');
    expect(nextFixture(s)).toBeNull();
  });

  it('crowns somebody else once you are out', () => {
    const s = newSeason(8, 'comets', 'pro');
    for (let i = 0; i < ROUNDS; i++) recordResult(s, 0, 7, false);
    expect(s.stage).toBe('done');
    expect(s.champion).not.toBeNull();
    expect(s.champion).not.toBe('comets');
  });
});

describe('payouts', () => {
  const base = {
    occasion: 'exhibition' as const,
    difficulty: 'pro' as const,
    team: 'anvils',
    opponent: 'comets',
    length: 'normal' as const,
    assists: DEFAULT_ASSISTS,
    repeats: 0,
  };

  it('pays less for weak opponents, friendlies and replays', () => {
    const weak = payoutMultiplier(base);
    const strong = payoutMultiplier({
      ...base,
      team: 'comets',
      opponent: 'anvils',
    });
    expect(weak).toBeLessThan(strong);
    expect(weak).toBeLessThan(
      payoutMultiplier({ ...base, occasion: 'regular' })
    );
    expect(payoutMultiplier({ ...base, repeats: 30 })).toBeLessThan(weak * 0.2);
  });
});

describe('saves', () => {
  it.each([
    null,
    12,
    'junk',
    [],
    {
      settings: { difficulty: 'nightmare', assists: 4 },
      season: { team: 'x' },
    },
    { season: { team: 'herons', difficulty: 'pro', stage: 'final' } },
    {
      career: { wins: -5, goals: 'many' },
      paid: { a: 'b' },
      season: {
        team: 'herons',
        difficulty: 'pro',
        results: [{ home: 'nobody' }, null],
        suspended: { score: 'x', stamina: 3, penalties: [null], goals: [7] },
      },
    },
  ])('rebuilds a whole profile from %j', raw => {
    const profile = parseProfile(raw);
    expect(parseProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
    expect(profile.settings.difficulty).toBe('rookie');
    expect(profile.career.wins).toBeGreaterThanOrEqual(0);
    if (profile.season) expect(nextFixture(profile.season)).not.toBeNull();
    const m = match();
    if (profile.season?.suspended) {
      restoreSnapshot(m, profile.season.suspended);
      expect(m.phase).toBe('faceoff');
    }
  });

  it('carries a match across a save', () => {
    const m = match();
    gainPuck(m, m.skaters[1]);
    scoreGoal(m, 0);
    m.period = 2;
    m.clock = 17.5;
    m.stats[0].shots = 9;
    m.teams[0].stamina[4] = 40;
    m.penalties.push({ skater: 3, side: 1, left: 9, reason: 'Boarding' });

    const season = newSeason(2, 'herons', 'pro');
    season.suspended = takeSnapshot(m);
    const loaded = parseProfile(JSON.parse(JSON.stringify({ season })));

    const next = match();
    restoreSnapshot(next, loaded.season!.suspended!);
    expect(next.score).toEqual([1, 0]);
    expect(next.period).toBe(2);
    expect(next.clock).toBe(17.5);
    expect(next.stats[0].shots).toBe(9);
    expect(next.teams[0].stamina[4]).toBe(40);
    expect(next.goals[0].number).toBe(m.goals[0].number);
    expect(strength(next, 1)).toBe(2);
  });
});

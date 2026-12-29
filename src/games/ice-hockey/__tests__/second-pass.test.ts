/**
 * The chasing opponent, set plays, screens, club names and the camera.
 */
import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  tacticsForStyle,
} from '../content/rules';
import { TEAMS, teamById } from '../content/teams';
import { Camera, toScreenX, toScreenY, zoomFor } from '../render/view';
import { parseProfile } from '../season/save';
import { gainPuck } from '../sim/actions';
import { screened } from '../sim/goalie';
import { createMatch, scoreGoal, setSurge, stepMatch } from '../sim/match';
import { playSpots, stepPlays } from '../sim/plays';
import { CY, RINK_H, RINK_W } from '../sim/rink';
import { tune } from '../sim/tuning';
import type { Match } from '../sim/types';

const match = (home = 'herons', away = 'anvils', human = true): Match => {
  const a = teamById(home);
  const b = teamById(away);
  const m = createMatch({
    home: a,
    away: b,
    difficulty: DIFFICULTIES.rookie,
    assists: DEFAULT_ASSISTS,
    periodSeconds: 60,
    suddenDeath: false,
    tactics: [tacticsForStyle(a.style), tacticsForStyle(b.style)],
    training: null,
    human,
    seed: 12,
  });
  m.phase = 'play';
  return m;
};

const goals = (m: Match, side: 0 | 1, count: number): void => {
  for (let i = 0; i < count; i++) {
    gainPuck(m, m.skaters[side === 0 ? 0 : 3]);
    scoreGoal(m, side);
    m.phase = 'play';
  }
};

describe('the chasing side', () => {
  it('is left as chosen while the match is close or you are behind', () => {
    const m = match();
    goals(m, 0, 1);
    expect(m.tuning).toBe(DIFFICULTIES.rookie);
    goals(m, 1, 3);
    expect(m.surge).toBe(0);
    expect(tune(DIFFICULTIES.rookie, 0)).toBe(DIFFICULTIES.rookie);
  });

  it('raises its game as you pull away, says so once, and settles again', () => {
    const m = match();
    goals(m, 0, 2);
    const two = m.tuning;
    goals(m, 0, 2);
    expect(two.speed).toBeGreaterThan(DIFFICULTIES.rookie.speed);
    expect(m.tuning.speed).toBeGreaterThan(two.speed);
    expect(m.tuning.error).toBeLessThan(two.error);
    expect(m.events.filter(e => e.type === 'roused')).toHaveLength(1);
    goals(m, 1, 3);
    expect(m.tuning).toBe(DIFFICULTIES.rookie);
  });

  it('never stirs when the computer plays both sides', () => {
    const m = match('herons', 'anvils', false);
    m.score[0] = 6;
    setSurge(m);
    expect(m.surge).toBe(0);
  });
});

describe('set plays', () => {
  it('calls a play for the side with the puck and keeps it on the ice', () => {
    const m = match();
    gainPuck(m, m.skaters[0]);
    stepPlays(m, 1 / 60);
    expect(m.plays[0]).not.toBeNull();
    expect(m.plays[1]).toBeNull();
    for (const kind of [
      'cycle',
      'crash',
      'screen',
      'oneTimer',
      'point',
      'rush',
    ] as const) {
      for (const side of [0, 1] as const) {
        const spots = playSpots(m, side, { kind, ttl: 1, wing: 1 });
        for (const at of [spots.net, spots.help, spots.carry]) {
          expect(at.x > 0 && at.x < RINK_W && at.y > 0 && at.y < RINK_H).toBe(
            true
          );
        }
      }
    }
  });

  it('sends team-mates to wait for the one-timer', () => {
    let waiting = 0;
    for (const home of ['gannets', 'herons', 'stokers']) {
      const m = match(home, 'comets', false);
      m.phase = 'faceoff';
      for (let i = 0; i < 60 * 60; i++) {
        stepMatch(m, 1 / 60, null);
        m.events.length = 0;
        waiting += m.skaters.filter(s => s.plan.kind === 'set').length;
      }
    }
    expect(waiting).toBeGreaterThan(0);
  });

  it('counts a body in front of the keeper as a screen', () => {
    const m = match();
    const g = m.goalies[1];
    m.puck.x = g.x - 160;
    m.puck.y = g.y;
    for (const s of m.skaters) {
      s.x = 100;
      s.y = CY;
    }
    expect(screened(m, g, 0)).toBe(false);
    m.skaters[1].x = g.x - 28;
    m.skaters[1].y = g.y;
    expect(screened(m, g, 0)).toBe(true);
  });
});

describe('the clubs', () => {
  it('keeps the saved ids under the new names', () => {
    expect(TEAMS.map(t => t.id)).toEqual([
      'herons',
      'bulls',
      'foxes',
      'kraken',
      'stokers',
      'anvils',
      'gannets',
      'comets',
    ]);
    expect(TEAMS.map(t => t.name).join(' ')).not.toMatch(/kraken/i);
    const loaded = parseProfile({
      season: { team: 'kraken', difficulty: 'pro' },
    });
    expect(loaded.season!.team).toBe('kraken');
    expect(teamById('kraken').name).toBe('Cold Quay Anglers');
  });
});

describe('the camera', () => {
  it('keeps the puck in the picture and under no sign, wherever it goes', () => {
    let worst = 0;
    for (const zoom of [zoomFor('auto', false), zoomFor('close', true)]) {
      const camera = new Camera();
      for (let i = 0; i < 900; i++) {
        // Faster than any shot, corner to corner.
        const x = 40 + (RINK_W - 80) * Math.abs(((i / 40) % 2) - 1);
        const y = 40 + (RINK_H - 80) * Math.abs(((i / 27) % 2) - 1);
        const view = camera.follow(
          1 / 60,
          zoom,
          { x, y, vx: 900, vy: -900, lead: 1 },
          { x: 100, y: 100 }
        );
        const sx = toScreenX(view, x);
        const sy = toScreenY(view, y);
        worst = Math.max(worst, 30 - sx, sx - 770, 80 - sy, sy - 580);
      }
    }
    expect(worst).toBeLessThanOrEqual(0);
  });

  it('offers the whole sheet as a setting', () => {
    const view = new Camera().follow(
      1 / 60,
      zoomFor('rink', true),
      { x: 700, y: 400, vx: 0, vy: 0, lead: 0 },
      null
    );
    expect(view.zoom).toBe(1);
    expect(toScreenX(view, 0)).toBeGreaterThanOrEqual(0);
    expect(toScreenX(view, RINK_W)).toBeLessThanOrEqual(800);
  });
});

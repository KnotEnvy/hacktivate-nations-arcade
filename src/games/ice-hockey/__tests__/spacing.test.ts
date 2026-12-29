import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  noTraining,
  tacticsForStyle,
} from '../content/rules';
import { TEAMS } from '../content/teams';
import { definition } from '../definition';
import { createMatch, stepMatch } from '../sim/match';
import type { Skater } from '../sim/types';

const gap = (a: Skater, b: Skater) => Math.hypot(a.x - b.x, a.y - b.y);

/** Share of moments two of a side's skaters are on top of each other. */
function bunching(games: number) {
  const seen = { attack: 0, attackClose: 0, defence: 0, defenceClose: 0 };
  for (let g = 0; g < games; g++) {
    const home = TEAMS[g % TEAMS.length];
    const away = TEAMS[(g + 3) % TEAMS.length];
    const m = createMatch({
      home,
      away,
      difficulty: DIFFICULTIES.pro,
      assists: DEFAULT_ASSISTS,
      periodSeconds: 60,
      suddenDeath: false,
      tactics: [tacticsForStyle(home.style), tacticsForStyle(away.style)],
      training: noTraining(),
      human: false,
      seed: 101 + g * 37,
    });
    for (let f = 0; f < 60 * 400 && m.phase !== 'over'; f++) {
      stepMatch(m, 1 / 60, null);
      m.events.length = 0;
      if (f % 6 || m.phase !== 'play' || m.puck.owner < 0) continue;
      for (const side of [0, 1]) {
        const mine = m.skaters.filter(s => s.side === side && s.active);
        let closest = Infinity;
        mine.forEach((a, i) =>
          mine
            .slice(i + 1)
            .forEach(b => (closest = Math.min(closest, gap(a, b))))
        );
        if (m.skaters[m.puck.owner].side === side) {
          seen.attack++;
          if (closest < 90) seen.attackClose++;
        } else {
          seen.defence++;
          if (closest < 70) seen.defenceClose++;
        }
      }
    }
  }
  return {
    attack: seen.attackClose / seen.attack,
    defence: seen.defenceClose / seen.defence,
  };
}

describe('skaters off the puck', () => {
  it('hold ice instead of bunching', () => {
    const { attack, defence } = bunching(6);
    // Before this was 0.58 and 0.49 over 64 matches; now 0.41 and 0.28
    expect(attack).toBeLessThan(0.48);
    expect(defence).toBeLessThan(0.36);
  }, 120000);
});

describe('the phone pad', () => {
  it('names both jobs of the two buttons that work the menus', () => {
    const label = (code: string) =>
      (definition.touch !== 'native' &&
        definition.touch?.buttons.find(b => b.code === code)?.label) ||
      '';
    expect(label('Space')).toBe('Shoot · OK');
    expect(label('KeyX')).toBe('Pass · Back');
  });
});

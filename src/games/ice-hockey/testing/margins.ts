// How far apart matches finish, for each kind of player at each difficulty.

import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  noTraining,
  tacticsForStyle,
  type DifficultyId,
} from '../content/rules';
import { teamById } from '../content/teams';
import { createMatch, stepMatch } from '../sim/match';
import { CY, RINK_W } from '../sim/rink';
import { Bot, SKILLS } from './bot';
import { PreciseBot } from './precise';

export type PlayerKind = 'beginner' | 'average' | 'expert' | 'precise';

export interface MarginSetup {
  home: string;
  away: string;
  /** Training level on every track for the home side. */
  training: number;
  difficulty: DifficultyId;
  player: PlayerKind;
  games: number;
}

export function marginLine(setup: MarginSetup): string {
  const { home, away, training, difficulty, player, games } = setup;
  const margins: number[] = [];
  let gf = 0;
  let ga = 0;
  let sf = 0;
  let sa = 0;
  for (let i = 0; i < games; i++) {
    const a = teamById(home);
    const b = teamById(away);
    const seed = 11 + i * 101;
    const levels = noTraining();
    for (const k of Object.keys(levels) as Array<keyof typeof levels>) {
      levels[k] = training;
    }
    const m = createMatch({
      home: a,
      away: b,
      difficulty: DIFFICULTIES[difficulty],
      assists: DEFAULT_ASSISTS,
      periodSeconds: 60,
      suddenDeath: false,
      tactics: [tacticsForStyle(a.style), tacticsForStyle(b.style)],
      training: levels,
      human: true,
      seed,
    });
    const bot =
      player === 'precise'
        ? new PreciseBot()
        : new Bot(SKILLS[player], seed * 31 + 7);
    for (let k = 0; k < 60 * 900 && m.phase !== 'over'; k++) {
      stepMatch(m, 1 / 60, bot.play(m, 1 / 60));
      m.events.length = 0;
    }
    margins.push(m.score[0] - m.score[1]);
    gf += m.score[0];
    ga += m.score[1];
    sf += m.stats[0].shots;
    sa += m.stats[1].shots;
  }
  const sorted = [...margins].sort((x, y) => x - y);
  const wins = margins.filter(x => x > 0).length;
  const losses = margins.filter(x => x < 0).length;
  const per = (v: number) => (v / games).toFixed(1);
  return `${difficulty.padEnd(6)} ${player.padEnd(8)} ${home}+${training} v ${away}: W${wins} L${losses} T${games - wins - losses}, goals ${per(gf)}-${per(ga)}, margin mean ${per(gf - ga)} range ${sorted[0]}..${sorted[games - 1]}, won by 5+ ${margins.filter(x => x >= 5).length}/${games}, shots ${per(sf)}-${per(sa)}`;
}

/** How a club plays when the computer runs both sides. */
export function styleLine(id: string, games: number): string {
  const team = teamById(id);
  const other = teamById('comets');
  let shots = 0;
  let passes = 0;
  let checks = 0;
  let oneTimers = 0;
  let distance = 0;
  let gf = 0;
  let ga = 0;
  for (let i = 0; i < games; i++) {
    const m = createMatch({
      home: team,
      away: other,
      difficulty: DIFFICULTIES.pro,
      assists: DEFAULT_ASSISTS,
      periodSeconds: 60,
      suddenDeath: false,
      tactics: [tacticsForStyle(team.style), tacticsForStyle(other.style)],
      training: null,
      human: false,
      seed: 23 + i * 97,
    });
    for (let k = 0; k < 60 * 900 && m.phase !== 'over'; k++) {
      stepMatch(m, 1 / 60, null);
      for (const e of m.events) {
        if (e.type === 'shot' && e.side === 0) {
          shots++;
          distance += Math.hypot(RINK_W - 50 - e.x, CY - e.y);
          if (e.oneTimer) oneTimers++;
        }
        if (e.type === 'pass' && e.side === 0) passes++;
        if (e.type === 'check' && m.skaters[e.hitter].side === 0) checks++;
      }
      m.events.length = 0;
    }
    gf += m.score[0];
    ga += m.score[1];
  }
  const per = (v: number) => (v / games).toFixed(1);
  return `${team.style.padEnd(10)} goals ${per(gf)}-${per(ga)}, shots ${per(shots)} from ${(distance / Math.max(1, shots)).toFixed(0)}, one-timers ${per(oneTimers)}, passes ${per(passes)}, hits ${per(checks)}`;
}

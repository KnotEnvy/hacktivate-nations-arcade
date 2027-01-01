// Freezing a league match so it can be picked up again at the next draw.

import type { Snapshot } from '../season/season';
import { CX, CY, type Side } from './rink';
import { setSurge, setupFaceoff } from './match';
import type { Match } from './types';

export function takeSnapshot(m: Match): Snapshot {
  const rosterOf = (side: Side, number: number) =>
    Math.max(
      0,
      m.teams[side].team.skaters.findIndex(s => s.number === number)
    );
  return {
    score: [m.score[0], m.score[1]],
    shots: [m.stats[0].shots, m.stats[1].shots],
    saves: [m.stats[0].saves, m.stats[1].saves],
    hits: [m.stats[0].hits, m.stats[1].hits],
    period: m.period,
    clock: Math.max(1, Math.round(m.clock * 10) / 10),
    stamina: [
      m.teams[0].stamina.map(Math.round),
      m.teams[1].stamina.map(Math.round),
    ],
    lines: [m.teams[0].line, m.teams[1].line],
    penalties: m.penalties.map(p => ({
      side: p.side,
      slot: m.skaters[p.skater].slot,
      left: Math.max(1, Math.round(p.left)),
    })),
    goals: m.goals.map(g => ({
      side: g.side,
      roster: rosterOf(g.side, g.number),
      oneTimer: g.oneTimer,
      powerPlay: g.powerPlay,
    })),
    seed: m.config.seed,
  };
}

export function restoreSnapshot(m: Match, snap: Snapshot): void {
  m.score = [snap.score[0], snap.score[1]];
  setSurge(m);
  m.period = snap.period;
  m.clock = Math.min(snap.clock, m.config.periodSeconds);
  for (const side of [0, 1] as const) {
    const team = m.teams[side];
    const stats = m.stats[side];
    stats.shots = snap.shots[side];
    stats.saves = snap.saves[side];
    stats.hits = snap.hits[side];
    team.stamina = team.team.skaters.map(
      (_, i) => snap.stamina[side][i] ?? 100
    );
    team.line = snap.lines[side];
    for (const s of m.skaters) {
      if (s.side !== side) continue;
      s.roster = team.line * 3 + s.slot;
      s.profile = team.team.skaters[s.roster];
      s.stamina = team.stamina[s.roster];
    }
  }
  m.goals = snap.goals.map(g => {
    const scorer = m.teams[g.side].team.skaters[g.roster];
    if (g.oneTimer) m.stats[g.side].oneTimerGoals++;
    if (g.powerPlay) m.stats[g.side].powerPlayGoals++;
    return {
      side: g.side,
      scorer: g.side * 3 + (g.roster % 3),
      scorerName: scorer.name,
      number: scorer.number,
      assistName: null,
      period: 1,
      clock: 0,
      oneTimer: g.oneTimer,
      powerPlay: g.powerPlay,
    };
  });
  for (const p of snap.penalties) {
    if (m.penalties.some(q => q.side === p.side)) continue;
    const s = m.skaters[p.side * 3 + p.slot];
    s.active = false;
    s.x = CX + (p.side === 0 ? -26 : 26);
    s.y = CY * 2 + 16;
    m.penalties.push({
      skater: s.id,
      side: p.side,
      left: p.left,
      reason: 'Interference',
    });
  }
  setupFaceoff(m, CX, CY, 2.2);
}

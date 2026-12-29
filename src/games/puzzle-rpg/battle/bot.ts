// Stand-in players for the balance sim and the depth check: one that
// scribbles, one that grabs the most power, one that reads the foes first.

import {
  canExtend,
  inkLimit,
  intentDamage,
  intentOf,
  isValidPath,
  livingFoes,
  planStroke,
  previewStroke,
  random,
  skillReady,
  takeTurn,
  castSkill,
} from './engine';
import { CELLS, neighbours } from './path';
import type { BattleState } from './types';

export type Policy = 'scribble' | 'casual' | 'greedy' | 'planner';

function scribble(s: BattleState, dice: { rng: number }): number[] {
  for (let tries = 0; tries < 40; tries++) {
    const path: number[] = [];
    let at = Math.floor(random(dice) * CELLS);
    if (!canExtend(s, path, at)) continue;
    path.push(at);
    for (;;) {
      const open = neighbours(at).filter(n => canExtend(s, path, n));
      if (!open.length) break;
      at = open[Math.floor(random(dice) * open.length)];
      path.push(at);
    }
    if (path.length >= 2) return path;
  }
  return [];
}

/**
 * A player who looks around for a moment: follows one colour while it lasts,
 * tries a dozen such strokes and takes the strongest.
 */
function casual(s: BattleState, dice: { rng: number }): number[] {
  let best: number[] = [];
  let bestValue = -1;
  for (let tries = 0; tries < 14; tries++) {
    let at = Math.floor(random(dice) * CELLS);
    if (!canExtend(s, [], at)) continue;
    const path = [at];
    for (;;) {
      const open = neighbours(at).filter(n => canExtend(s, path, n));
      if (!open.length) break;
      const like = open.filter(
        n => s.tiles[n].e === s.tiles[at].e || s.tiles[n].k === 'lamp'
      );
      const from = like.length && random(dice) < 0.85 ? like : open;
      at = from[Math.floor(random(dice) * from.length)];
      path.push(at);
    }
    if (path.length < 2) continue;
    const v = planStroke(s, path).order.reduce(
      (n, o) => n + (o.wakes ? o.power : 0),
      0
    );
    if (v > bestValue) {
      bestValue = v;
      best = path;
    }
  }
  return best;
}

/** Beam search over strokes; returns the most promising few of each length. */
export function candidates(s: BattleState, width: number): number[][] {
  const worth = (path: number[]) => {
    const plan = planStroke(s, path);
    let v = 0;
    for (const o of plan.order) v += o.wakes ? o.power : o.runes;
    if (plan.shapes.line) v *= 1.15;
    if (plan.shapes.hook) v *= 1.15;
    if (plan.shapes.zigzag) v *= 1.1;
    v *= 1 + plan.shapes.ring.length * 0.1 + (plan.shapes.ring.length ? 0.2 : 0);
    // Cinders are worth picking up before they burst.
    for (const c of path) if (s.tiles[c].k === 'cinder') v += 8;
    return v;
  };
  let frontier: Array<{ path: number[]; v: number }> = [];
  for (let i = 0; i < CELLS; i++) {
    if (canExtend(s, [], i)) frontier.push({ path: [i], v: 0 });
  }
  const kept: number[][] = [];
  const limit = inkLimit(s);
  for (let len = 2; len <= limit; len++) {
    const next: Array<{ path: number[]; v: number }> = [];
    for (const { path } of frontier) {
      for (const n of neighbours(path[path.length - 1])) {
        if (!canExtend(s, path, n)) continue;
        const grown = [...path, n];
        next.push({ path: grown, v: worth(grown) });
      }
    }
    next.sort((a, b) => b.v - a.v);
    frontier = next.slice(0, width);
    if (len >= 4 || len === limit) {
      kept.push(...frontier.slice(0, 8).map(f => f.path));
    }
    if (!frontier.length) break;
  }
  return kept;
}

function value(s: BattleState, path: number[]): number {
  const { state: after, events } = previewStroke(s, path);
  let v = 0;
  for (const foe of s.foes) {
    if (foe.hp <= 0) continue;
    const later = after.foes.find(f => f.uid === foe.uid);
    const lost = foe.hp - (later?.hp ?? 0);
    const threat = 1 + intentDamage(s, foe) / 40;
    v += lost * threat;
    if (!later || later.hp <= 0) v += 40 * threat;
    if (later) v += (foe.shield - later.shield) * 0.5 + (foe.veil - later.veil) * 8;
  }
  // Only the protection that will actually be used is worth anything.
  s.heroes.forEach((hero, i) => {
    if (hero.hp <= 0) return;
    let incoming = 0;
    for (const foe of after.foes) {
      if (foe.hp <= 0 || foe.wait > (foe.held ? 0 : 1)) continue;
      const kind = intentOf(foe).kind;
      if (kind === 'sweep' || (kind === 'strike' && foe.aim === i)) {
        incoming += intentDamage(after, foe);
      }
    }
    const now = after.heroes[i];
    const missing = hero.maxHp - hero.hp;
    const healed = Math.min(now.hp - hero.hp, missing);
    const danger = hero.hp < hero.maxHp * 0.45 ? 2 : 1;
    v += healed * 0.8 * danger;
    v += Math.min(now.shield, incoming) * danger;
    if (incoming - now.shield >= now.hp) v -= 80;
  });
  for (const ev of events) if (ev.t === 'hold') v += 14;
  for (const c of path) {
    if (s.tiles[c].k === 'cinder') v += 7;
    if (s.tiles[c].k === 'chain') v += 4;
  }
  return v;
}

function chooseTarget(s: BattleState): void {
  const living = livingFoes(s);
  // Finish what hits soonest and hardest for the least work.
  const rank = (f: (typeof living)[number]) =>
    f.hp / (8 + intentDamage(s, f) + (intentOf(f).kind === 'mend' ? 25 : 0));
  s.target = [...living].sort((a, b) => rank(a) - rank(b))[0].uid;
}

function spendSkills(s: BattleState): void {
  s.heroes.forEach((h, i) => {
    if (!skillReady(s, i)) return;
    if (h.id === 'bao') {
      const foul = s.tiles.filter(t => t.k === 'blot' || t.k === 'chain').length;
      if (foul >= 3 || h.hp < h.maxHp * 0.6) castSkill(s, i);
    } else if (h.id === 'kite') {
      castSkill(s, i);
    } else {
      // Aim at the cell that yields the strongest follow-up.
      let best = 0;
      let bestCell = -1;
      for (let cell = 0; cell < CELLS; cell += 1) {
        const trial = JSON.parse(JSON.stringify(s)) as BattleState;
        castSkill(trial, i, cell);
        const top = candidates(trial, 12)
          .map(p =>
            planStroke(trial, p).order.reduce(
              (n, o) => n + (o.wakes ? o.power : 0),
              0
            )
          )
          .reduce((a, b) => Math.max(a, b), 0);
        if (top > best) {
          best = top;
          bestCell = cell;
        }
      }
      if (bestCell >= 0) castSkill(s, i, bestCell);
    }
  });
}

/** Choose and play one turn. */
export function botTurn(
  s: BattleState,
  policy: Policy,
  dice: { rng: number },
  width = 40
): number[] {
  let path: number[] = [];
  if (policy === 'scribble') {
    path = scribble(s, dice);
  } else if (policy === 'casual') {
    path = casual(s, dice);
  } else if (policy === 'greedy') {
    let best = -1;
    for (const p of candidates(s, width)) {
      const v = planStroke(s, p).order.reduce(
        (n, o) => n + (o.wakes ? o.power : 0),
        0
      );
      if (v > best) {
        best = v;
        path = p;
      }
    }
  } else {
    chooseTarget(s);
    spendSkills(s);
    let best = -Infinity;
    for (const p of candidates(s, width)) {
      const v = value(s, p);
      if (v > best) {
        best = v;
        path = p;
      }
    }
  }
  if (!isValidPath(s, path)) path = scribble(s, dice);
  takeTurn(s, path);
  return path;
}

export interface Bout {
  result: 'win' | 'loss' | 'stall';
  turns: number;
  /** Share of party health left at the end. */
  health: number;
  xp: number;
  shapes: { line: number; hook: number; zigzag: number; ring: number };
}

export function playBattle(
  s: BattleState,
  policy: Policy,
  seed = 7,
  width = 40,
  maxTurns = 80
): Bout {
  const dice = { rng: seed };
  const shapes = { line: 0, hook: 0, zigzag: 0, ring: 0 };
  while (!s.result && s.turn <= maxTurns) {
    const before = JSON.parse(JSON.stringify(s)) as BattleState;
    const path = botTurn(s, policy, dice, width);
    if (!path.length) break;
    const found = planStroke(before, path).shapes;
    if (found.line) shapes.line++;
    if (found.hook) shapes.hook++;
    if (found.zigzag) shapes.zigzag++;
    if (found.ring.length) shapes.ring++;
  }
  const max = s.heroes.reduce((n, h) => n + h.maxHp, 0);
  return {
    result: s.result ?? 'stall',
    turns: s.turn,
    health: s.heroes.reduce((n, h) => n + h.hp, 0) / max,
    xp: s.xp,
    shapes,
  };
}

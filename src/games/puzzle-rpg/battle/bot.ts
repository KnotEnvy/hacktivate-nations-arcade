// Stand-in players for the balance sim and the depth check: one that
// scribbles, one that grabs the most power, one that reads the foes first.

import type { BossRule } from '../content/enemies';
import {
  affinity,
  bites,
  bossRule,
  canExtend,
  inkLimit,
  intentDamage,
  intentOf,
  isValidPath,
  livingFoes,
  opening,
  planStroke,
  previewStroke,
  random,
  skillReady,
  takeTurn,
  targetFoe,
  castSkill,
  type StrokePlan,
} from './engine';
import { cellAt, CELLS, COLS, neighbours, ROWS } from './path';
import type { BattleState } from './types';

/** 'mindful' is the casual player who also looks at what the foe fears. */
export type Policy = 'scribble' | 'casual' | 'mindful' | 'greedy' | 'planner';

/** Parts of good play switched off, to measure what each one is worth. */
export interface Blind {
  skills?: boolean;
  elements?: boolean;
  shapes?: boolean;
}

/** The rule of whichever great foe on the field has turned. */
const ruleNow = (s: BattleState): BossRule | null =>
  livingFoes(s).map(bossRule).find(Boolean) ?? null;

/** A stroke's strength, with or without an eye on the marked foe's element. */
function strength(s: BattleState, plan: StrokePlan, minding: boolean): number {
  const foe = minding ? targetFoe(s) : undefined;
  if (!foe) return plan.order.reduce((n, o) => n + (o.wakes ? o.power : 0), 0);
  const lead = opening(s, plan);
  return plan.order.reduce(
    (n, o) =>
      n +
      (o.wakes
        ? o.power * affinity(foe, s.heroes[o.hero].element) * (o.hero === lead.hero ? 1 : lead.tone)
        : 0),
    0
  );
}

const lands = (s: BattleState, path: number[], rule: BossRule): boolean => {
  const plan = planStroke(s, path);
  return plan.order.some(o => o.wakes && bites(rule, plan.shapes, o.runes));
};

// The cells a hand would trace to make each shape, from a starting point.
const FIGURES: Partial<Record<BossRule, Array<Array<[number, number]>>>> = {
  line: [
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [1, 1], [2, 2], [3, 3]],
    [[0, 0], [1, -1], [2, -2], [3, -3]],
  ],
  hook: [
    [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
    [[0, 0], [-1, 0], [-2, 0], [-2, 1], [-2, 2]],
    [[0, 0], [0, -1], [0, -2], [1, -2], [2, -2]],
  ],
  zigzag: [
    [[0, 0], [1, 1], [2, 0], [3, 1], [4, 0]],
    [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
    [[0, 0], [-1, 0], [-1, 1], [-2, 1], [-2, 2]],
  ],
  ring: [[[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]]],
};

/** A deliberate shape somewhere on the board, if one can be traced there. */
function figure(s: BattleState, rule: BossRule, dice: { rng: number }): number[] {
  const shapes = FIGURES[rule];
  if (!shapes) return [];
  const shape = shapes[Math.floor(random(dice) * shapes.length)];
  const x = Math.floor(random(dice) * COLS);
  const y = Math.floor(random(dice) * ROWS);
  const path: number[] = [];
  for (const [dx, dy] of shape) {
    if (x + dx < 0 || x + dx >= COLS || y + dy < 0 || y + dy >= ROWS) return [];
    const cell = cellAt(x + dx, y + dy);
    if (!canExtend(s, path, cell)) return [];
    path.push(cell);
  }
  return path;
}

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
 * tries a dozen such strokes and takes the strongest. Told that a foe only
 * feels one shape, draws that shape when they can find room for it.
 */
function casual(
  s: BattleState,
  dice: { rng: number },
  minding = false
): number[] {
  const rule = ruleNow(s);
  let best: number[] = [];
  let bestValue = -1;
  let mark = s.target;
  const foes = minding ? livingFoes(s).map(f => f.uid) : [s.target];
  const weigh = (path: number[]) => {
    if (path.length < 2) return;
    for (const uid of foes) {
      s.target = uid;
      let v = strength(s, planStroke(s, path), minding);
      if (rule && lands(s, path, rule)) v = v * 2 + 200;
      if (v > bestValue) {
        bestValue = v;
        best = path;
        mark = uid;
      }
    }
  };
  const follow = (start: number[]) => {
    const path = [...start];
    let at = path[path.length - 1];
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
    return path;
  };
  for (let tries = 0; tries < 14; tries++) {
    const at = Math.floor(random(dice) * CELLS);
    if (canExtend(s, [], at)) weigh(follow([at]));
  }
  if (rule) {
    for (let tries = 0; tries < 24; tries++) {
      const shape = figure(s, rule, dice);
      if (!shape.length) continue;
      weigh(shape);
      weigh(follow(shape));
    }
  }
  s.target = mark;
  return best;
}

/** Beam search over strokes; returns the most promising few of each length. */
export function candidates(
  s: BattleState,
  width: number,
  minding = false
): number[][] {
  const rule = ruleNow(s);
  const foe = minding ? targetFoe(s) : undefined;
  const worth = (path: number[]) => {
    const plan = planStroke(s, path);
    const lead = foe ? opening(s, plan) : null;
    let v = 0;
    for (const o of plan.order) {
      const bite = foe
        ? affinity(foe, s.heroes[o.hero].element) * (o.hero === lead!.hero ? 1 : lead!.tone)
        : 1;
      v += o.wakes ? o.power * bite : o.runes;
    }
    if (plan.shapes.line) v *= 1.15;
    if (plan.shapes.hook) v *= 1.15;
    if (plan.shapes.zigzag) v *= 1.1;
    v *= 1 + plan.shapes.ring.length * 0.1 + (plan.shapes.ring.length ? 0.2 : 0);
    if (rule && plan.order.some(o => o.wakes && bites(rule, plan.shapes, o.runes))) v *= 2.5;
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
  if (rule) {
    // A beam grown on power rarely stumbles on a shape; lay some down on purpose.
    const dice = { rng: s.turn * 977 };
    for (let tries = 0; tries < 60; tries++) {
      const shape = figure(s, rule, dice);
      if (shape.length) kept.push(shape);
    }
  }
  return kept;
}

function value(s: BattleState, path: number[], blind: Blind): number {
  const { state: after, events } = previewStroke(s, path);
  let v = 0;
  for (const foe of s.foes) {
    if (foe.hp <= 0) continue;
    const later = after.foes.find(f => f.uid === foe.uid);
    let lost = foe.hp - (later?.hp ?? 0);
    if (blind.elements) {
      // Judge the blows as if weakness and resistance did not exist.
      lost = 0;
      const lead = opening(s, planStroke(s, path));
      for (const ev of events) {
        if (ev.t !== 'hit' || ev.foe !== foe.uid) continue;
        const tone = ev.hero === lead.hero ? 1 : lead.tone;
        lost += ev.dmg / (affinity(foe, s.heroes[ev.hero].element) * tone);
      }
    }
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

export interface Cast {
  hero: number;
  cell?: number;
}

/** Someone who skims: casts a full lantern now and then, wherever. */
export function idleSkills(s: BattleState, dice: { rng: number }): Cast[] {
  const casts: Cast[] = [];
  s.heroes.forEach((_, i) => {
    if (skillReady(s, i) && random(dice) < 0.6) {
      const cell = Math.floor(random(dice) * CELLS);
      castSkill(s, i, cell);
      casts.push({ hero: i, cell });
    }
  });
  return casts;
}

export function chooseTarget(s: BattleState): void {
  const living = livingFoes(s);
  // Finish what hits soonest and hardest for the least work.
  const rank = (f: (typeof living)[number]) =>
    f.hp / (8 + intentDamage(s, f) + (intentOf(f).kind === 'mend' ? 25 : 0));
  s.target = [...living].sort((a, b) => rank(a) - rank(b))[0].uid;
}

export function spendSkills(s: BattleState): Cast[] {
  const casts: Cast[] = [];
  const cast = (hero: number, cell?: number) => {
    castSkill(s, hero, cell);
    casts.push({ hero, cell });
  };
  s.heroes.forEach((h, i) => {
    if (!skillReady(s, i)) return;
    if (h.id === 'bao') {
      const foul = s.tiles.filter(t => t.k === 'blot' || t.k === 'chain').length;
      if (foul >= 3 || h.hp < h.maxHp * 0.6) cast(i);
    } else if (h.id === 'kite') {
      cast(i);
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
      if (bestCell >= 0) cast(i, bestCell);
    }
  });
  return casts;
}

/** Choose and play one turn. */
export function botTurn(
  s: BattleState,
  policy: Policy,
  dice: { rng: number },
  width = 40,
  blind: Blind = {}
): number[] {
  let path: number[] = [];
  if (policy === 'scribble') {
    path = scribble(s, dice);
  } else if (policy === 'casual' || policy === 'mindful') {
    if (!blind.skills) idleSkills(s, dice);
    path = casual(s, dice, policy === 'mindful');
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
    if (!blind.skills) spendSkills(s);
    let best = -Infinity;
    for (const p of candidates(s, width, !blind.elements)) {
      if (blind.shapes) {
        const found = planStroke(s, p).shapes;
        if (found.hook || found.zigzag || found.ring.length) continue;
      }
      const v = value(s, p, blind);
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
  maxTurns = 80,
  blind: Blind = {}
): Bout {
  const dice = { rng: seed };
  const shapes = { line: 0, hook: 0, zigzag: 0, ring: 0 };
  while (!s.result && s.turn <= maxTurns) {
    const before = JSON.parse(JSON.stringify(s)) as BattleState;
    const path = botTurn(s, policy, dice, width, blind);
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

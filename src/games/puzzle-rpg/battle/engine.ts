// The rules of a battle. Everything here is plain data in, events out, so the
// same code plays on screen, resumes from a save and runs in the balance sim.

import { ELEMENTS, type Element } from '../content/elements';
import { ENEMIES, type BossRule, type EnemyLook, type Intent } from '../content/enemies';
import { BRUSHES } from '../content/gear';
import { HEROES, type HeroId, type Mods } from '../content/heroes';
import {
  adjacent,
  cellAt,
  CELLS,
  colOf,
  COLS,
  neighbours,
  readShapes,
  rowOf,
  ROWS,
  runPower,
  type Shapes,
} from './path';
import type {
  BattleEvent,
  BattleState,
  Difficulty,
  Fighter,
  Foe,
  Tile,
  TileKind,
} from './types';

export const DIFFICULTY: Record<
  Difficulty,
  { name: string; text: string; hp: number; dmg: number; ink: number; glance: number }
  // glance: share of a blow that lands on a foe whose rule the stroke ignores.
> = {
  story: {
    name: 'Story',
    text: 'Gentle foes and an extra drop of ink.',
    hp: 0.6,
    dmg: 0.3,
    ink: 1,
    glance: 0.8,
  },
  traveller: {
    name: 'Traveller',
    text: 'The road as it was meant.',
    hp: 1,
    dmg: 1,
    ink: 0,
    glance: 0.3,
  },
  adept: {
    name: 'Adept',
    text: 'Foes hit hard. Plan each stroke.',
    hp: 1.09,
    dmg: 1.05,
    ink: 0,
    glance: 0.3,
  },
};

export const BASE_INK = 8;
export const MAX_INK = 12;
const MAX_FOES = 4;
const CINDER_TURNS = 3;

export function random(state: { rng: number }): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const pick = <T>(state: { rng: number }, list: readonly T[]): T =>
  list[Math.floor(random(state) * list.length)];

export interface FighterSetup {
  id: HeroId;
  hp: number;
  power: number;
  mods: Mods;
}

export interface BattleSetup {
  heroes: FighterSetup[];
  foes: EnemyLook[];
  difficulty: Difficulty;
  brush: string;
  seed: number;
  hpScale?: number;
  dmgScale?: number;
}

const newElement = (s: BattleState): Element => pick(s, s.elements);

const newTile = (s: BattleState, e = newElement(s)): Tile => ({
  e,
  k: random(s) < 0.035 ? 'lamp' : 'plain',
  t: 0,
});

export const livingFoes = (s: BattleState): Foe[] =>
  s.foes.filter(f => f.hp > 0);
const standing = (s: BattleState): number[] =>
  s.heroes.map((_, i) => i).filter(i => s.heroes[i].hp > 0);

export function intentOf(foe: Foe): Intent {
  const pattern = ENEMIES[foe.id].pattern;
  return pattern[foe.step % pattern.length];
}

/** What a foe's next strike or sweep will do to each hero it touches. */
export function intentDamage(s: BattleState, foe: Foe): number {
  const intent = intentOf(foe);
  if (intent.kind !== 'strike' && intent.kind !== 'sweep') return 0;
  const rage = foe.id === 'stag' && foe.hp < foe.maxHp / 2 ? 1.25 : 1;
  return Math.round(intent.n * foe.dmgScale * rage);
}

function makeFoe(
  s: BattleState,
  id: EnemyLook,
  hpScale: number,
  dmgScale: number
): Foe {
  const def = ENEMIES[id];
  const hp = Math.round(def.hp * hpScale);
  const foe: Foe = {
    uid: ++s.uid,
    id,
    hp,
    maxHp: hp,
    wait: def.pace,
    step: 0,
    aim: 0,
    armor: def.armor ?? 0,
    shield: 0,
    veil: def.veil ?? 0,
    mark: 0,
    burn: 0,
    burnDmg: 0,
    held: false,
    phase: 1,
    dmgScale,
  };
  foe.aim = pick(s, standing(s));
  return foe;
}

export function createBattle(setup: BattleSetup): BattleState {
  const diff = DIFFICULTY[setup.difficulty];
  const heroes: Fighter[] = setup.heroes.map(h => {
    const def = HEROES[h.id];
    const need = Math.max(4, def.skill.charge - (h.mods.charge ?? 0));
    return {
      id: h.id,
      element: def.element,
      hp: h.hp,
      maxHp: h.hp,
      power: h.power,
      shield: h.mods.ward ?? 0,
      charge: Math.round(need * Math.min(1, h.mods.head ?? 0)),
      need,
      mods: h.mods,
    };
  });
  const partyInk = heroes.reduce((n, h) => n + (h.mods.ink ?? 0), 0);
  const state: BattleState = {
    tiles: [],
    next: [],
    elements: ELEMENTS.filter(e => heroes.some(h => h.element === e)),
    rng: setup.seed >>> 0,
    heroes,
    foes: [],
    target: 1,
    turn: 1,
    baseInk:
      BASE_INK + BRUSHES[setup.brush].ink + diff.ink + Math.min(2, partyInk),
    bonusInk: 0,
    brush: setup.brush,
    difficulty: setup.difficulty,
    gust: null,
    uid: 0,
    xp: 0,
    rings: 0,
    result: null,
  };
  for (let i = 0; i < CELLS; i++) state.tiles.push(newTile(state));
  for (let x = 0; x < COLS; x++) state.next.push(newElement(state));
  state.foes = setup.foes.map(id =>
    makeFoe(
      state,
      id,
      diff.hp * (setup.hpScale ?? 1),
      diff.dmg * (setup.dmgScale ?? 1)
    )
  );
  // Stagger the first blows so a fight never opens with everything at once.
  state.foes.forEach((f, i) => (f.wait += i % 2));
  state.target = state.foes[0].uid;
  return state;
}

export const inkLimit = (s: BattleState): number =>
  Math.min(MAX_INK, s.baseInk + s.bonusInk);

export function canExtend(
  s: BattleState,
  path: readonly number[],
  cell: number
): boolean {
  const tile = s.tiles[cell];
  if (!tile || tile.k === 'blot') return false;
  if (tile.k === 'chain' && path.length < 3) return false;
  if (path.includes(cell)) return false;
  if (path.length >= inkLimit(s)) return false;
  return path.length === 0 || adjacent(path[path.length - 1], cell);
}

export function isValidPath(s: BattleState, path: readonly number[]): boolean {
  return (
    path.length >= 2 &&
    path.every((cell, i) => canExtend(s, path.slice(0, i), cell))
  );
}

export interface HeroStroke {
  hero: number;
  runes: number;
  power: number;
  wakes: boolean;
  great: boolean;
}

export interface StrokePlan {
  shapes: Shapes;
  /** Heroes in the order their colour is first touched. */
  order: HeroStroke[];
  relays: number;
}

/** Who a stroke would wake and how hard, without changing anything. */
export function planStroke(
  s: BattleState,
  path: readonly number[]
): StrokePlan {
  const brush = BRUSHES[s.brush];
  const shapes = readShapes(path, brush.lineAt, brush.ringAt);

  // A lamp takes the colour of the run it joins (or the one it opens).
  const colours = path.map(cell =>
    s.tiles[cell].k === 'lamp' ? null : s.tiles[cell].e
  );
  for (let i = 1; i < colours.length; i++) colours[i] ??= colours[i - 1];
  for (let i = colours.length - 2; i >= 0; i--) colours[i] ??= colours[i + 1];

  const runs: Array<{ e: Element; n: number }> = [];
  for (const e of colours) {
    const colour = e ?? s.elements[0];
    const last = runs[runs.length - 1];
    if (last && last.e === colour) last.n++;
    else runs.push({ e: colour, n: 1 });
  }

  const tally = new Map<Element, { runes: number; power: number }>();
  const add = (e: Element, runes: number, power: number) => {
    const at = tally.get(e) ?? { runes: 0, power: 0 };
    at.runes += runes;
    at.power += power;
    tally.set(e, at);
  };
  let relays = 0;
  runs.forEach((run, i) => {
    const relayed = i > 0 && run.n >= 2 && runs[i - 1].n >= 2;
    if (relayed) relays++;
    add(run.e, run.n, runPower(run.n) * (relayed ? brush.relay : 1));
  });
  for (const cell of shapes.ring) {
    const tile = s.tiles[cell];
    if (tile.k !== 'blot' && tile.k !== 'lamp') add(tile.e, 1, 1);
  }

  const order: HeroStroke[] = [];
  for (const [element, at] of tally) {
    const hero = s.heroes.findIndex(h => h.element === element);
    if (hero < 0) continue;
    const fighter = s.heroes[hero];
    order.push({
      hero,
      runes: at.runes,
      power: at.power * fighter.power * brush.power,
      wakes: at.runes >= 2 && fighter.hp > 0,
      great: at.runes >= (fighter.mods.great ?? 5),
    });
  }
  return { shapes, order, relays };
}

const flagged = (h: Fighter, flag: string): boolean =>
  h.mods.flags?.includes(flag) ?? false;

export function targetFoe(s: BattleState): Foe | undefined {
  const living = livingFoes(s);
  return living.find(f => f.uid === s.target) ?? living[0];
}

/** What a great foe demands of a stroke just now, if anything. */
export function bossRule(foe: Foe): BossRule | null {
  const turning = ENEMIES[foe.id].turning;
  const turned = foe.phase >= (foe.id === 'keeper' ? 3 : 2);
  return turning && turned ? turning.rule : null;
}

/** Whether a stroke with these shapes, this many runes of a colour, gets through. */
export function bites(rule: BossRule, shapes: Shapes, runes: number): boolean {
  if (rule === 'long') return runes >= 4;
  if (rule === 'ring') return shapes.ring.length > 0;
  return shapes[rule];
}


/** What a colour is worth against a foe: its fear bites deep, its ward turns most of a blow. */
export const WEAK = 2;
export const RESIST = 0.4;
/** What the colour a stroke opens on does to every blow after it. */
export const OPEN = 2;
export const BLUNT = 0.5;

export function affinity(foe: Foe, element: Element): number {
  const def = ENEMIES[foe.id];
  return def.weak === element ? WEAK : def.resist === element ? RESIST : 1;
}

export interface Opening {
  /** Who strikes first. */
  hero: number;
  /** What every later blow is worth: more on the marked foe's fear, less on its ward. */
  tone: number;
}

export function opening(s: BattleState, plan: StrokePlan): Opening {
  const first = plan.order.find(o => o.wakes);
  const foe = targetFoe(s);
  if (!first || !foe) return { hero: -1, tone: 1 };
  const bite = affinity(foe, s.heroes[first.hero].element);
  // With nobody to follow, there is nothing to open for.
  const followed = plan.order.some(o => o.wakes && o !== first);
  return { hero: first.hero, tone: !followed ? 1 : bite > 1 ? OPEN : bite < 1 ? BLUNT : 1 };
}

interface Blow {
  hero: number;
  foe: Foe;
  dmg: number;
  pierce: boolean;
  tone: number;
}

function strike(
  s: BattleState,
  out: BattleEvent[],
  blow: Blow,
  stroke: { shapes: Shapes; runes: number }
): void {
  const { foe, hero, pierce } = blow;
  if (foe.hp <= 0) return;
  if (foe.veil > 0) {
    foe.veil--;
    out.push({ t: 'hit', hero, foe: foe.uid, dmg: 0, veiled: true });
    return;
  }
  const element = s.heroes[hero].element;
  let dmg = blow.dmg * affinity(foe, element) * blow.tone;
  if (foe.mark > 0) dmg *= 1.4;
  if (foe.held && flagged(s.heroes[hero], 'deep')) dmg *= 1.3;
  const rule = bossRule(foe);
  const glanced = rule !== null && !bites(rule, stroke.shapes, stroke.runes);
  if (glanced) dmg *= DIFFICULTY[s.difficulty].glance;
  else if (rule === 'ring') dmg *= 1.8;
  if (!pierce) {
    dmg = Math.max(1, dmg - foe.armor);
    const soaked = Math.min(foe.shield, dmg);
    foe.shield = Math.round(foe.shield - soaked);
    dmg -= soaked;
  } else if (foe.id === 'warden') {
    foe.armor = Math.max(0, foe.armor - 2);
  }
  dmg = Math.round(dmg);
  foe.hp = Math.max(0, foe.hp - dmg);
  out.push({ t: 'hit', hero, foe: foe.uid, dmg, veiled: false, glanced });
  if (foe.hp <= 0) out.push({ t: 'fall', foe: foe.uid });
  else checkPhase(s, out, foe);
}

function checkPhase(s: BattleState, out: BattleEvent[], foe: Foe): void {
  const turning = ENEMIES[foe.id].turning;
  if (!turning) return;
  const share = foe.hp / foe.maxHp;
  // The Keeper calls for help before she closes herself to all but a ring.
  const phase =
    foe.id !== 'keeper'
      ? share < turning.at ? 2 : 1
      : share < turning.at ? 3 : share < 0.67 ? 2 : 1;
  if (phase <= foe.phase) return;
  foe.phase = phase;
  foe.shield = 0;
  // A turn's grace to read the new rule and plan for it.
  foe.wait++;
  out.push({ t: 'phase', foe: foe.uid, phase });
  if (foe.id === 'keeper' && phase === 2) summon(s, out, 'echo', foe);
}

function summon(
  s: BattleState,
  out: BattleEvent[],
  id: EnemyLook,
  by: Foe
): void {
  if (livingFoes(s).length >= MAX_FOES) return;
  s.foes = livingFoes(s);
  // A summoned helper is weaker than the same creature met on the road.
  const scale = DIFFICULTY[s.difficulty].hp * (id === 'moth' ? 1 : 0.6);
  const foe = makeFoe(s, id, scale, by.dmgScale);
  s.foes.push(foe);
  out.push({ t: 'summon', foe: foe.uid });
}

function heal(
  out: BattleEvent[],
  hero: number,
  h: Fighter,
  amount: number
): void {
  const n = Math.min(h.maxHp - h.hp, Math.round(amount));
  if (h.hp <= 0 || n <= 0) return;
  h.hp += n;
  out.push({ t: 'heal', hero, n });
}

function ward(
  s: BattleState,
  out: BattleEvent[],
  amount: number,
  cap = 90
): void {
  const n = Math.round(amount);
  if (n <= 0) return;
  standing(s).forEach(i => {
    const h = s.heroes[i];
    h.shield = Math.min(Math.max(cap, h.maxHp), h.shield + n);
    out.push({ t: 'ward', hero: i, n });
  });
}

function act(
  s: BattleState,
  out: BattleEvent[],
  plan: StrokePlan,
  stroke: HeroStroke,
  lead: Opening
): void {
  const { hero, runes, great } = stroke;
  const tone = hero === lead.hero ? 1 : lead.tone;
  const h = s.heroes[hero];
  const { shapes } = plan;
  const ringed = shapes.ring.length > 0;
  let power = stroke.power;
  if (shapes.line && flagged(h, 'hotLine')) power *= 1.5;
  out.push({ t: 'wake', hero, runes, great });

  const target = targetFoe(s);
  if (h.mods.mend) heal(out, hero, h, h.maxHp * h.mods.mend);

  // The shape of the stroke decides how every blow in it lands.
  const blow = (dmg: number, foe = target, all = false) => {
    if (!foe) return;
    const victims = ringed || all ? livingFoes(s) : [foe];
    const scale = ringed ? 0.8 : all ? 0.7 : 1;
    for (const victim of victims) {
      const hits = shapes.zigzag ? 3 : 1;
      for (let i = 0; i < hits; i++) {
        strike(
          s,
          out,
          {
            hero,
            foe: victim,
            dmg: dmg * scale * (shapes.zigzag ? 0.4 : 1),
            pierce: shapes.line,
            tone,
          },
          { shapes, runes }
        );
      }
    }
    if (shapes.line && !ringed && !all) {
      const behind = livingFoes(s).find(f => f !== foe);
      if (behind)
        strike(
          s,
          out,
          { hero, foe: behind, dmg: dmg * 0.5, pierce: true, tone },
          { shapes, runes }
        );
    }
  };

  switch (h.element) {
    case 'ember':
      blow(power);
      if (great && target && target.hp > 0) {
        target.burn = 3;
        target.burnDmg = Math.max(target.burnDmg, Math.round(power * 0.2));
      }
      break;
    case 'stone': {
      const wall = power * 0.2 * (flagged(h, 'thickWall') ? 1.35 : 1);
      ward(s, out, wall);
      blow(
        power * (great ? 0.9 : 0.45) + (flagged(h, 'wallStrike') ? wall : 0)
      );
      break;
    }
    case 'bough': {
      if (great && flagged(h, 'rouse')) {
        const fallen = s.heroes.findIndex(x => x.hp <= 0);
        if (fallen >= 0) {
          s.heroes[fallen].hp = Math.round(s.heroes[fallen].maxHp * 0.3);
          out.push({ t: 'rouse', hero: fallen });
        }
      }
      if (great) {
        standing(s).forEach(i => heal(out, i, s.heroes[i], power * 0.3));
      } else {
        const worst = standing(s).sort(
          (a, b) =>
            s.heroes[a].hp / s.heroes[a].maxHp -
            s.heroes[b].hp / s.heroes[b].maxHp
        )[0];
        heal(out, worst, s.heroes[worst], power * 0.55);
      }
      // A mender who finds everyone whole still has a thorn to offer.
      blow(power * (flagged(h, 'thorns') ? 0.6 : 0.3));
      break;
    }
    case 'tide':
      if (flagged(h, 'wash')) {
        const washed = s.tiles
          .map((_, i) => i)
          .filter(i => s.tiles[i].k === 'blot');
        washed.forEach(i => (s.tiles[i].k = 'plain'));
        if (washed.length) out.push({ t: 'board', cells: washed });
      }
      if (runes >= 3) {
        for (const foe of great
          ? livingFoes(s)
          : target && target.hp > 0
            ? [target]
            : []) {
          // Great foes are only held by a great stroke.
          if (foe.held || (ENEMIES[foe.id].boss && !great)) continue;
          foe.held = true;
          foe.wait++;
          out.push({ t: 'hold', foe: foe.uid });
        }
      }
      blow(power * 0.75, target, great);
      break;
    case 'wind': {
      const cuts = Math.min(8, runes + (flagged(h, 'extraCut') ? 1 : 0));
      const each = (power * (flagged(h, 'extraCut') ? 1.08 : 0.95)) / cuts;
      for (let i = 0; i < cuts; i++) blow(each, targetFoe(s));
      if (great) s.bonusInk = Math.min(4, s.bonusInk + 2);
      break;
    }
    case 'moon': {
      const marked = flagged(h, 'markAll')
        ? livingFoes(s)
        : target && target.hp > 0
          ? [target]
          : [];
      for (const foe of marked) {
        foe.mark = 2;
        out.push({ t: 'mark', foe: foe.uid });
      }
      const low = target && target.hp < target.maxHp / 2;
      blow(power * 0.75 * (great && low ? 1.6 : 1));
      if (
        great &&
        flagged(h, 'execute') &&
        target &&
        target.hp > 0 &&
        target.hp < target.maxHp * (ENEMIES[target.id].boss ? 0.12 : 0.25) &&
        (bossRule(target) === null || bites(bossRule(target)!, shapes, runes))
      ) {
        out.push({
          t: 'hit',
          hero,
          foe: target.uid,
          dmg: target.hp,
          veiled: false,
        });
        target.hp = 0;
        out.push({ t: 'fall', foe: target.uid });
      }
      break;
    }
  }
}

/** The party's half of a turn: spend the stroke. */
function spendStroke(
  s: BattleState,
  path: readonly number[],
  out: BattleEvent[]
): void {
  const plan = planStroke(s, path);
  const cleared = [...path, ...plan.shapes.ring];
  const washed = new Set<number>();
  for (const cell of path) {
    for (const n of neighbours(cell)) {
      if (s.tiles[n].k === 'blot' && !cleared.includes(n)) washed.add(n);
    }
  }
  if (plan.shapes.ring.length) s.rings++;
  s.bonusInk = 0;
  out.push({ t: 'clear', cells: cleared, washed: [...washed] });

  // Spent cells are refilled after the foes move; until then they are empty.
  for (const cell of cleared) s.tiles[cell] = { ...s.tiles[cell], t: -1 };
  for (const cell of washed) s.tiles[cell] = { ...s.tiles[cell], k: 'plain' };

  // Read before anything falls: the mark may move during the stroke.
  const lead = opening(s, plan);
  if (lead.tone !== 1) out.push({ t: 'open', foe: targetFoe(s)!.uid, tone: lead.tone });
  for (const stroke of plan.order) {
    const h = s.heroes[stroke.hero];
    h.charge = Math.min(h.need, h.charge + stroke.runes);
    if (stroke.wakes && livingFoes(s).length) act(s, out, plan, stroke, lead);
  }
  if (plan.shapes.hook) {
    const total = plan.order
      .filter(o => o.wakes)
      .reduce((n, o) => n + o.power, 0);
    ward(s, out, total * 0.18);
  }
}

function hurt(
  s: BattleState,
  out: BattleEvent[],
  hero: number,
  amount: number
): void {
  const h = s.heroes[hero];
  if (h.hp <= 0) return;
  const soaked = Math.min(h.shield, amount);
  h.shield -= soaked;
  const dmg = amount - soaked;
  h.hp = Math.max(0, h.hp - dmg);
  out.push({ t: 'hurt', hero, dmg, soaked });
  if (h.hp <= 0) {
    h.shield = 0;
    out.push({ t: 'down', hero });
  }
}

function taint(
  s: BattleState,
  out: BattleEvent[],
  kind: TileKind,
  count: number
): void {
  const open = s.tiles
    .map((tile, i) => ({ tile, i }))
    .filter(({ tile }) => tile.k === 'plain' && tile.t >= 0)
    .map(({ i }) => i);
  // Never let the board clog: most of it stays open whatever the foes do.
  const bad = s.tiles.filter(x => x.k === 'blot' || x.k === 'chain').length;
  const room = kind === 'blot' || kind === 'chain' ? 8 - bad : count;
  const cells: number[] = [];
  for (let i = 0; i < Math.min(count, room) && open.length; i++) {
    const at = Math.floor(random(s) * open.length);
    cells.push(open.splice(at, 1)[0]);
  }
  for (const cell of cells) {
    s.tiles[cell] = {
      ...s.tiles[cell],
      k: kind,
      t: kind === 'cinder' ? CINDER_TURNS : 0,
    };
  }
  if (cells.length) out.push({ t: 'board', cells });
}

function foeActs(s: BattleState, out: BattleEvent[], foe: Foe): void {
  const intent = intentOf(foe);
  out.push({ t: 'act', foe: foe.uid, kind: intent.kind, n: intent.n });
  switch (intent.kind) {
    case 'strike': {
      const up = standing(s);
      const aim = up.includes(foe.aim) ? foe.aim : up[0];
      if (aim !== undefined) hurt(s, out, aim, intentDamage(s, foe));
      break;
    }
    case 'sweep': {
      const dmg = intentDamage(s, foe);
      standing(s).forEach(i => hurt(s, out, i, dmg));
      break;
    }
    case 'guard':
      foe.shield = Math.min(foe.maxHp, foe.shield + intent.n);
      break;
    case 'veil':
      foe.veil = Math.min(3, foe.veil + intent.n);
      break;
    case 'blot':
      taint(s, out, 'blot', intent.n);
      break;
    case 'cinder':
      taint(s, out, 'cinder', intent.n);
      break;
    case 'chain':
      taint(s, out, 'chain', intent.n);
      break;
    case 'shroud':
      taint(s, out, 'dark', intent.n);
      break;
    case 'gust':
      s.gust = { row: Math.floor(random(s) * ROWS), by: intent.n };
      break;
    case 'mend': {
      const hurtFoe = livingFoes(s).sort(
        (a, b) => a.hp / a.maxHp - b.hp / b.maxHp
      )[0];
      hurtFoe.hp = Math.min(
        hurtFoe.maxHp,
        hurtFoe.hp +
          Math.round(intent.n * DIFFICULTY[s.difficulty].hp * foe.dmgScale)
      );
      break;
    }
    case 'summon':
      summon(s, out, 'moth', foe);
      summon(s, out, 'moth', foe);
      break;
    case 'drain':
      s.heroes.forEach(h => (h.charge = Math.max(0, h.charge - intent.n)));
      break;
  }
  foe.step++;
  const up = standing(s);
  if (up.length) foe.aim = pick(s, up);
}

function refill(s: BattleState): void {
  for (let x = 0; x < COLS; x++) {
    const kept: Tile[] = [];
    for (let y = ROWS - 1; y >= 0; y--) {
      const tile = s.tiles[cellAt(x, y)];
      if (tile.t >= 0) kept.push(tile);
    }
    let waiting = false;
    while (kept.length < ROWS) {
      if (!waiting) {
        kept.push(newTile(s, s.next[x]));
        waiting = true;
      } else {
        kept.push(newTile(s));
      }
    }
    if (waiting) s.next[x] = newElement(s);
    for (let y = ROWS - 1; y >= 0; y--)
      s.tiles[cellAt(x, y)] = kept[ROWS - 1 - y];
  }
}

/** If blots and chains ever leave no stroke at all, wash the board. */
function hasStroke(s: BattleState): boolean {
  return s.tiles.some(
    (tile, i) =>
      tile.k !== 'blot' &&
      tile.k !== 'chain' &&
      neighbours(i).some(
        n => s.tiles[n].k !== 'blot' && s.tiles[n].k !== 'chain'
      )
  );
}

function finish(s: BattleState, out: BattleEvent[]): boolean {
  if (!livingFoes(s).length) s.result = 'win';
  else if (!standing(s).length) s.result = 'loss';
  else return false;
  out.push({ t: 'end', result: s.result });
  return true;
}

/** XP is earned for every creature that falls, summoned or not. */
function bank(s: BattleState, out: BattleEvent[]): void {
  for (const ev of out) {
    if (ev.t !== 'fall') continue;
    const foe = s.foes.find(f => f.uid === ev.foe);
    if (foe) s.xp += ENEMIES[foe.id].xp;
  }
}

/** What the party's half of this stroke would do, on a copy of the fight. */
export function previewStroke(
  s: BattleState,
  path: readonly number[]
): { state: BattleState; events: BattleEvent[] } {
  const state = JSON.parse(JSON.stringify(s)) as BattleState;
  const events: BattleEvent[] = [];
  spendStroke(state, path, events);
  return { state, events };
}

/**
 * A stroke that would leave the fight as it was: nobody wakes, no lantern
 * fills, no ink washes off and nothing is ringed. Only the runes would change.
 */
export function idleStroke(
  s: BattleState,
  preview: { state: BattleState; events: readonly BattleEvent[] },
  path: readonly number[]
): boolean {
  return (
    preview.events.every(e => e.t === 'clear' && !e.washed.length) &&
    !planStroke(s, path).shapes.ring.length &&
    s.heroes.every((h, i) => h.hp <= 0 || preview.state.heroes[i].charge === h.charge)
  );
}

/** Play one whole turn. An illegal path changes nothing. */
export function takeTurn(
  s: BattleState,
  path: readonly number[]
): BattleEvent[] {
  const out: BattleEvent[] = [];
  if (s.result || !isValidPath(s, path)) return out;
  spendStroke(s, path, out);

  const acted = out.length;
  if (!finish(s, out)) {
    for (const foe of livingFoes(s)) {
      if (foe.burn > 0) {
        foe.burn--;
        foe.hp = Math.max(0, foe.hp - foe.burnDmg);
        out.push({ t: 'burn', foe: foe.uid, dmg: foe.burnDmg });
        if (foe.hp <= 0) {
          out.push({ t: 'fall', foe: foe.uid });
          continue;
        }
        checkPhase(s, out, foe);
      }
      foe.wait--;
      if (foe.wait <= 0) {
        foe.wait = ENEMIES[foe.id].pace;
        foeActs(s, out, foe);
      }
      foe.held = false;
      if (foe.mark > 0) foe.mark--;
    }

    const due = s.tiles
      .map((_, i) => i)
      .filter(i => s.tiles[i].k === 'cinder' && s.tiles[i].t >= 0);
    let burst = 0;
    for (const i of due) {
      const tile = s.tiles[i];
      if (tile.t > 1) s.tiles[i] = { ...tile, t: tile.t - 1 };
      else {
        s.tiles[i] = { ...tile, k: 'blot', t: 0 };
        burst++;
      }
    }
    if (burst) {
      const dmg = Math.round(
        6 * Math.min(3, burst) * DIFFICULTY[s.difficulty].dmg
      );
      standing(s).forEach(i => hurt(s, out, i, dmg));
    }
    refill(s);
    if (s.gust && out.slice(acted).every(e => !(e.t === 'act' && e.kind === 'gust'))) {
      const { row, by } = s.gust;
      const slice = s.tiles.slice(cellAt(0, row), cellAt(0, row) + COLS);
      for (let x = 0; x < COLS; x++)
        s.tiles[cellAt((x + by) % COLS, row)] = slice[x];
      s.gust = null;
      out.push({ t: 'gust', row });
    }
    s.heroes.forEach(h => (h.shield = Math.floor(h.shield * 0.5)));
    s.turn++;
    if (!hasStroke(s)) s.tiles.forEach(t => (t.k = 'plain'));
    finish(s, out);
  } else {
    refill(s);
  }
  bank(s, out);
  if (!livingFoes(s).some(f => f.uid === s.target)) {
    s.target = livingFoes(s)[0]?.uid ?? 0;
  }
  return out;
}

export const skillReady = (s: BattleState, hero: number): boolean => {
  const h = s.heroes[hero];
  return !!h && !s.result && h.hp > 0 && h.charge >= h.need;
};

/** Spend a full lantern. Tile-aimed skills need `cell`. */
export function castSkill(
  s: BattleState,
  hero: number,
  cell?: number
): BattleEvent[] {
  const out: BattleEvent[] = [];
  if (!skillReady(s, hero)) return out;
  const h = s.heroes[hero];
  const aim = HEROES[h.id].skill.aim;
  if (aim === 'tile' && (cell === undefined || !s.tiles[cell])) return out;
  const paint = (cells: number[], change: (t: Tile) => Tile) => {
    const open = cells.filter(c => s.tiles[c].k !== 'blot');
    open.forEach(c => (s.tiles[c] = change(s.tiles[c])));
    if (open.length) out.push({ t: 'board', cells: open });
  };
  switch (h.id) {
    case 'wren':
      paint([cell!, ...neighbours(cell!)], t => ({ ...t, e: h.element }));
      break;
    case 'bao': {
      const foul = s.tiles
        .map((_, i) => i)
        .filter(i => ['blot', 'chain', 'cinder', 'dark'].includes(s.tiles[i].k));
      foul.forEach(i => (s.tiles[i] = { ...s.tiles[i], k: 'plain', t: 0 }));
      if (foul.length) out.push({ t: 'board', cells: foul });
      ward(s, out, h.power * 2.5);
      break;
    }
    case 'ilse': {
      const like = s.tiles[cell!].e;
      paint(
        s.tiles.map((_, i) => i).filter(i => s.tiles[i].e === like),
        t => ({ ...t, e: h.element })
      );
      break;
    }
    case 'tamsin':
      paint(
        Array.from({ length: COLS }, (_, x) => cellAt(x, rowOf(cell!))),
        t => ({ ...t, e: h.element })
      );
      livingFoes(s).forEach(f => {
        f.wait++;
        out.push({ t: 'hold', foe: f.uid });
      });
      break;
    case 'kite':
      s.bonusInk = Math.min(4, s.bonusInk + 3);
      break;
    case 'orrin': {
      const x = colOf(cell!);
      const y = rowOf(cell!);
      const plus = [cell!, ...neighbours(cell!, false)].filter(
        c => Math.abs(colOf(c) - x) + Math.abs(rowOf(c) - y) <= 1
      );
      paint(plus, t => ({ ...t, k: 'lamp', t: 0 }));
      break;
    }
  }
  h.charge = 0;
  return out;
}

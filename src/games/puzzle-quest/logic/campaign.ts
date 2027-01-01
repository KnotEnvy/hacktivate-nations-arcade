// A campaign: four chapter maps, what each node does, and what you carry from
// one to the next. Plain data throughout, so it saves and resumes exactly.

import { CHAPTERS, chapterDef } from '../content/chapters';
import { CLASSES, DIFFICULTIES } from '../content/classes';
import { ENEMIES } from '../content/enemies';
import { EVENTS, EVENT_BY_ID, type Outcome } from '../content/events';
import { RELICS, RELIC_BY_ID } from '../content/relics';
import { SPELLS } from '../content/spells';
import type { ClassId, Difficulty } from '../content/types';
import { createBattle } from './battle';
import { makeRng, nextFloat, nextInt, pick, sample, type Rng } from './rng';
import type { BattleState } from './state';

export type NodeKind =
  | 'fight'
  | 'elite'
  | 'shrine'
  | 'merchant'
  | 'event'
  | 'boss';

export interface MapNode {
  id: number;
  layer: number;
  /** Horizontal place on the page, 0..1. */
  x: number;
  kind: NodeKind;
  enemyId?: string;
  eventId?: string;
  next: number[];
}

export type Card =
  | { k: 'relic'; id: string }
  | { k: 'spell'; id: string }
  | { k: 'vigor'; amount: number };

export type Ware =
  | { k: 'relic'; id: string; price: number; sold: boolean }
  | { k: 'spell'; id: string; price: number; sold: boolean }
  | { k: 'poultice'; price: number; sold: boolean }
  | { k: 'candle'; price: number; sold: boolean };

export type Phase =
  | { k: 'map' }
  | { k: 'battle' }
  | { k: 'reward'; cards: Card[]; florins: number; healed: number }
  | { k: 'shrine' }
  | { k: 'merchant'; stock: Ware[] }
  | { k: 'event'; eventId: string; result: string | null }
  | { k: 'defeat' }
  | { k: 'chapter' }
  | { k: 'victory' }
  | { k: 'over' };

export interface RunStats {
  fightsWon: number;
  elitesWon: number;
  bossesWon: number;
  chapters: number;
  interrupts: number;
  bestCascade: number;
  roses: number;
  flawless: number;
}

export interface Run {
  classId: ClassId;
  difficulty: Difficulty;
  rng: Rng;
  chapter: number;
  map: MapNode[];
  /** Last node entered in this chapter; null before the first. */
  at: number | null;
  visited: number[];
  hp: number;
  maxHp: number;
  florins: number;
  relics: string[];
  spells: string[];
  loadout: string[];
  candles: number;
  phoenixUsed: boolean;
  phase: Phase;
  battle: BattleState | null;
  score: number;
  /** Null during the campaign; fights won in the Endless Margin after it. */
  endless: number | null;
  stats: RunStats;
}

export const LOADOUT_SIZE = 4;

export const emptyStats = (): RunStats => ({
  fightsWon: 0,
  elitesWon: 0,
  bossesWon: 0,
  chapters: 0,
  interrupts: 0,
  bestCascade: 0,
  roses: 0,
  flawless: 0,
});

/** Rows of the chapter map, from the first fights to the boss. */
const LAYERS: NodeKind[][] = [
  ['fight', 'fight'],
  ['fight', 'event', 'fight'],
  ['elite', 'merchant', 'fight'],
  ['fight', 'shrine', 'event'],
  ['shrine', 'elite'],
  ['boss'],
];

const PLACES: Record<number, number[]> = {
  1: [0.5],
  2: [0.25, 0.75],
  3: [0.08, 0.5, 0.92],
};

export function generateMap(rng: Rng, chapter: number): MapNode[] {
  const def = chapterDef(chapter);
  const nodes: MapNode[] = [];
  let pool: string[] = [];
  const draw = () => {
    if (pool.length === 0) pool = sample(rng, def.enemies, def.enemies.length);
    return pool.shift()!;
  };
  const events = sample(rng, EVENTS, EVENTS.length).map(e => e.id);

  const rows = LAYERS.map((kinds, layer) => {
    const order = layer === 0 ? kinds : sample(rng, kinds, kinds.length);
    return order.map((kind, col) => {
      const node: MapNode = {
        id: nodes.length,
        layer,
        x: PLACES[order.length][col],
        kind,
        next: [],
      };
      if (kind === 'fight' || kind === 'elite') node.enemyId = draw();
      if (kind === 'boss') node.enemyId = def.boss;
      if (kind === 'event') node.eventId = events.shift();
      nodes.push(node);
      return node;
    });
  });

  // The very first fight of the book is one of the two gentlest.
  if (chapter === 1) {
    const gentle = sample(rng, ['snail', 'hare'], 2);
    rows[0].forEach((node, i) => (node.enemyId = gentle[i]));
  }

  for (let layer = 0; layer < rows.length - 1; layer++) {
    const from = rows[layer];
    const to = rows[layer + 1];
    for (const node of from) {
      const near = [...to].sort(
        (a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x)
      );
      node.next.push(near[0].id);
      const second = near[1];
      if (second && Math.abs(second.x - node.x) < 0.55) node.next.push(second.id);
    }
    for (const target of to) {
      if (from.some(n => n.next.includes(target.id))) continue;
      const nearest = [...from].sort(
        (a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x)
      )[0];
      nearest.next.push(target.id);
    }
    for (const node of from) node.next.sort((a, b) => a - b);
  }
  return nodes;
}

export function newRun(
  classId: ClassId,
  difficulty: Difficulty,
  seed: number
): Run {
  const rng = makeRng(seed);
  const klass = CLASSES[classId];
  return {
    classId,
    difficulty,
    rng,
    chapter: 1,
    map: generateMap(rng, 1),
    at: null,
    visited: [],
    hp: klass.hp,
    maxHp: klass.hp,
    florins: 0,
    relics: [],
    spells: [...klass.starting],
    loadout: [...klass.starting],
    candles: DIFFICULTIES[difficulty].candles,
    phoenixUsed: false,
    phase: { k: 'map' },
    battle: null,
    score: 0,
    endless: null,
    stats: emptyStats(),
  };
}

export const nodeById = (run: Run, id: number): MapNode | undefined =>
  run.map.find(n => n.id === id);

/** Nodes that can be entered from where the player stands. */
export function openNodes(run: Run): number[] {
  if (run.phase.k !== 'map') return [];
  if (run.at === null) {
    return run.map.filter(n => n.layer === 0).map(n => n.id);
  }
  return nodeById(run, run.at)?.next ?? [];
}

/** How much sturdier a gilded beast is than a plain one. */
export const nodeScale = (node?: MapNode): number => (node?.kind === 'elite' ? 1.25 : 1);

const scaleFor = (run: Run, node?: MapNode): number =>
  run.endless !== null ? 1 + run.endless * 0.07 : nodeScale(node);

/** The early pages forgive; the last ones do not. */
const MENACE = [0.65, 0.95, 1.08, 1.2];

function startBattle(run: Run, enemyId: string, scale: number): void {
  run.battle = createBattle({
    seed: nextInt(run.rng, 0x7fffffff),
    enemyId,
    classId: run.classId,
    difficulty: run.difficulty,
    relics: run.relics,
    loadout: run.loadout,
    hp: run.hp,
    maxHp: run.maxHp,
    scale,
    menace: run.endless === null ? MENACE[run.chapter - 1] : MENACE[3],
    phoenixUsed: run.phoenixUsed,
  });
  run.phase = { k: 'battle' };
}

const unownedRelics = (run: Run): string[] =>
  RELICS.map(r => r.id).filter(id => !run.relics.includes(id));

export const unlearned = (run: Run): string[] =>
  CLASSES[run.classId].learnable.filter(id => !run.spells.includes(id));

export function priceOf(run: Run, base: number): number {
  return run.relics.includes('guild-seal') ? Math.round((base * 2) / 3) : base;
}

function stockShop(run: Run): Ware[] {
  const stock: Ware[] = sample(run.rng, unownedRelics(run), 3).map(id => ({
    k: 'relic' as const,
    id,
    price: priceOf(run, RELIC_BY_ID[id].price),
    sold: false,
  }));
  for (const id of sample(run.rng, unlearned(run), 1)) {
    stock.push({ k: 'spell', id, price: priceOf(run, 55), sold: false });
  }
  stock.push({ k: 'poultice', price: priceOf(run, 30), sold: false });
  stock.push({ k: 'candle', price: priceOf(run, 90), sold: false });
  return stock;
}

export function enterNode(run: Run, id: number): boolean {
  if (!openNodes(run).includes(id)) return false;
  const node = nodeById(run, id)!;
  run.at = id;
  run.visited.push(id);
  switch (node.kind) {
    case 'shrine':
      run.phase = { k: 'shrine' };
      break;
    case 'merchant':
      run.phase = { k: 'merchant', stock: stockShop(run) };
      break;
    case 'event':
      run.phase = { k: 'event', eventId: node.eventId!, result: null };
      break;
    default:
      startBattle(run, node.enemyId!, scaleFor(run, node));
  }
  return true;
}

export function gainRelic(run: Run, id: string): void {
  if (run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === 'hollow-candle') {
    run.maxHp = Math.max(20, run.maxHp - 10);
    run.hp = Math.min(run.hp, run.maxHp);
  }
}

export function learnSpell(run: Run, id: string): void {
  if (run.spells.includes(id)) return;
  run.spells.push(id);
  if (run.loadout.length < LOADOUT_SIZE) run.loadout.push(id);
}

/** Equips or removes a known spell; the loadout keeps at least one. */
export function toggleLoadout(run: Run, id: string): boolean {
  if (!run.spells.includes(id)) return false;
  const i = run.loadout.indexOf(id);
  if (i >= 0) {
    if (run.loadout.length === 1) return false;
    run.loadout.splice(i, 1);
    return true;
  }
  if (run.loadout.length >= LOADOUT_SIZE) return false;
  run.loadout.push(id);
  return true;
}

const mend = (run: Run, amount: number): number => {
  const gained = Math.max(0, Math.min(amount, run.maxHp - run.hp));
  run.hp += gained;
  return gained;
};

const MEND_AFTER: Record<Difficulty, number> = {
  novice: 0.5,
  journeyman: 0.3,
  master: 0.22,
};

function rewardCards(run: Run, kind: NodeKind): Card[] {
  const relics = sample(run.rng, unownedRelics(run), 3);
  const spells = sample(run.rng, unlearned(run), 1);
  const cards: Card[] = [];
  const relic = () => {
    const id = relics.shift();
    if (id) cards.push({ k: 'relic', id });
  };
  if (kind === 'elite') {
    relic();
    relic();
    relic();
  } else if (kind === 'boss') {
    relic();
    relic();
    if (spells[0]) cards.push({ k: 'spell', id: spells[0] });
    else relic();
  } else {
    relic();
    if (spells[0]) cards.push({ k: 'spell', id: spells[0] });
    else relic();
    cards.push({ k: 'vigor', amount: 7 });
  }
  return cards;
}

/** Reads the finished battle into the campaign. Call once, when it has a winner. */
export function concludeBattle(run: Run): void {
  const battle = run.battle;
  if (!battle || !battle.winner || run.phase.k !== 'battle') return;
  const node = run.at === null ? undefined : nodeById(run, run.at);
  const difficulty = DIFFICULTIES[run.difficulty];
  run.stats.interrupts += battle.stats.interrupts;
  run.stats.roses += battle.stats.roses;
  run.stats.bestCascade = Math.max(run.stats.bestCascade, battle.stats.bestCascade);
  run.phoenixUsed = battle.phoenixUsed;

  if (battle.winner === 'enemy') {
    run.battle = null;
    if (run.endless !== null) {
      run.phase = { k: 'over' };
      return;
    }
    run.candles--;
    run.phase = { k: run.candles > 0 ? 'defeat' : 'over' };
    return;
  }

  const kind: NodeKind = run.endless !== null ? 'fight' : (node?.kind ?? 'fight');
  run.hp = Math.max(1, battle.player.hp);
  if (battle.stats.damageTaken === 0) run.stats.flawless++;
  run.stats.fightsWon++;
  if (kind === 'elite') run.stats.elitesWon++;
  if (kind === 'boss') run.stats.bossesWon++;

  const tier = run.endless !== null ? 4 : run.chapter;
  const base = kind === 'boss' ? 2000 : kind === 'elite' ? 700 : 400;
  const vigour = Math.round((run.hp / run.maxHp) * 200);
  run.score += Math.round(
    (base + vigour) * tier * difficulty.scoreMultiplier +
      (run.endless ?? 0) * 100 * difficulty.scoreMultiplier
  );

  const bounty = kind === 'boss' ? 45 : kind === 'elite' ? 30 : 14;
  const florins = bounty + run.chapter * 4 + battle.stats.florins;
  run.florins += florins;
  let healed = mend(run, Math.round(run.maxHp * MEND_AFTER[run.difficulty]));
  if (run.relics.includes('pilgrim-shell')) healed += mend(run, 10);
  run.battle = null;

  if (run.endless !== null) {
    run.endless++;
    const cards = run.endless % 3 === 0 ? rewardCards(run, 'elite') : [];
    run.phase = { k: 'reward', cards, florins, healed };
    return;
  }
  run.phase = { k: 'reward', cards: rewardCards(run, kind), florins, healed };
}

/** Where to go once a node (and its reward) is done. */
function leaveNode(run: Run): void {
  if (run.endless !== null) {
    run.phase = { k: 'map' };
    return;
  }
  const node = run.at === null ? undefined : nodeById(run, run.at);
  if (node?.kind !== 'boss') {
    run.phase = { k: 'map' };
    return;
  }
  run.stats.chapters++;
  if (run.chapter >= CHAPTERS.length) {
    run.score += Math.round(10000 * DIFFICULTIES[run.difficulty].scoreMultiplier);
    run.phase = { k: 'victory' };
  } else {
    run.phase = { k: 'chapter' };
  }
}

export function takeCard(run: Run, index: number | null): void {
  if (run.phase.k !== 'reward') return;
  const card = index === null ? undefined : run.phase.cards[index];
  if (card?.k === 'relic') gainRelic(run, card.id);
  if (card?.k === 'spell') learnSpell(run, card.id);
  if (card?.k === 'vigor') {
    run.maxHp += card.amount;
    run.hp += card.amount;
  }
  leaveNode(run);
}

export function nextChapter(run: Run): void {
  if (run.phase.k !== 'chapter') return;
  run.chapter++;
  run.map = generateMap(run.rng, run.chapter);
  run.at = null;
  run.visited = [];
  run.hp = run.maxHp;
  run.phase = { k: 'map' };
}

/** After a candle is snuffed: the same beast, a new board, full health. */
export function retry(run: Run): boolean {
  if (run.phase.k !== 'defeat' || run.at === null) return false;
  const node = nodeById(run, run.at);
  if (!node?.enemyId) return false;
  run.hp = run.maxHp;
  startBattle(run, node.enemyId, scaleFor(run, node));
  return true;
}

export function startEndless(run: Run): void {
  if (run.phase.k !== 'victory') return;
  run.endless = 0;
  run.hp = run.maxHp;
  run.phase = { k: 'map' };
}

/** The Endless Margin has no map: each step on is another beast. */
export function nextEndlessFight(run: Run): void {
  if (run.endless === null || run.phase.k !== 'map') return;
  const bossTurn = run.endless % 5 === 4;
  const enemy = pick(
    run.rng,
    ENEMIES.filter(e => Boolean(e.boss) === bossTurn && e.chapter >= 2)
  );
  startBattle(run, enemy.id, scaleFor(run));
}

export type ShrineChoice = 'rest' | 'vigil' | 'study';

export function takeShrine(run: Run, choice: ShrineChoice): boolean {
  if (run.phase.k !== 'shrine') return false;
  if (choice === 'rest') mend(run, Math.round(run.maxHp * 0.6));
  if (choice === 'vigil') {
    run.maxHp += 8;
    run.hp += 8;
  }
  if (choice === 'study') {
    const spells = sample(run.rng, unlearned(run), 2);
    if (spells.length === 0) return false;
    run.phase = {
      k: 'reward',
      cards: spells.map(id => ({ k: 'spell', id })),
      florins: 0,
      healed: 0,
    };
    return true;
  }
  leaveNode(run);
  return true;
}

export function buy(run: Run, index: number): boolean {
  if (run.phase.k !== 'merchant') return false;
  const ware = run.phase.stock[index];
  if (!ware || ware.sold || run.florins < ware.price) return false;
  if (ware.k === 'poultice' && run.hp >= run.maxHp) return false;
  run.florins -= ware.price;
  ware.sold = true;
  if (ware.k === 'relic') gainRelic(run, ware.id);
  if (ware.k === 'spell') learnSpell(run, ware.id);
  if (ware.k === 'poultice') mend(run, Math.round(run.maxHp * 0.5));
  if (ware.k === 'candle') run.candles++;
  return true;
}

export function leaveShop(run: Run): void {
  if (run.phase.k === 'merchant') leaveNode(run);
}

export function chooseEvent(run: Run, index: number): boolean {
  if (run.phase.k !== 'event' || run.phase.result !== null) return false;
  const choice = EVENT_BY_ID[run.phase.eventId]?.choices[index];
  if (!choice || run.florins < (choice.needsFlorins ?? 0)) return false;
  const won = choice.chance === undefined || nextFloat(run.rng) < choice.chance;
  const outcome: Outcome = won ? choice.outcome : choice.other!;
  const notes: string[] = [outcome.text];
  run.florins = Math.max(0, run.florins + (outcome.florins ?? 0));
  if (outcome.maxHp) run.maxHp += outcome.maxHp;
  if (outcome.hp) {
    run.hp = Math.max(1, Math.min(run.maxHp, run.hp + outcome.hp));
  }
  if (outcome.relic) {
    const id = sample(run.rng, unownedRelics(run), 1)[0];
    if (id) {
      gainRelic(run, id);
      // Named with what it does: this page is the first the player hears of it.
      notes.push(`Gained ${RELIC_BY_ID[id].name}: ${RELIC_BY_ID[id].text}`);
    }
  }
  if (outcome.spell) {
    const id = sample(run.rng, unlearned(run), 1)[0];
    if (id) {
      learnSpell(run, id);
      notes.push(`Learned ${SPELLS[id].name}: ${SPELLS[id].text}`);
    } else {
      run.florins += 30;
      notes.push('You knew it already, and sell the copy for 30.');
    }
  }
  run.phase = { ...run.phase, result: notes.join(' ') };
  return true;
}

export function leaveEvent(run: Run): void {
  if (run.phase.k === 'event' && run.phase.result !== null) leaveNode(run);
}

// Plays the whole game through its own screens, one click, key or brush stroke
// at a time, the way a person would. Used to prove the story can be finished
// and to drive screenshots; it never writes to the game's state.

import { botTurn, chooseTarget, idleSkills, spendSkills, type Cast } from '../battle/bot';
import { livingFoes, random, skillReady } from '../battle/engine';
import type { BattleState, Difficulty } from '../battle/types';
import { BRUSHES, CHARMS } from '../content/gear';
import { HEROES, type HeroId } from '../content/heroes';
import { NODE_BY_ID, REGIONS } from '../content/regions';
import { boonOwed, canLearn, levelFor, nodeStatus, regionOpen, storyDone } from '../progress/campaign';
import type { SaveData } from '../progress/save';
import { solveInk, type InkState } from '../puzzles/ink';
import { solveLanterns, type LanternState } from '../puzzles/lanterns';
import type { PuzzleSession } from '../puzzles/session';
import { solveWards } from '../puzzles/wards';
import type { Button } from '../scenes/common';
import { cellCentre, type Grid } from '../scenes/layout';

export interface Point {
  x: number;
  y: number;
}

export type Act =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'stroke'; points: Point[] }
  | { kind: 'key'; code: string }
  | { kind: 'wait' };

interface Screenish {
  constructor: { name: string };
  buttons(): Button[];
}

export interface Playing {
  screen: unknown;
  save: SaveData;
}

export interface RegionLog {
  battles: number;
  strokes: number;
  losses: number;
  level: number;
  rooms: number;
  oilIn: number;
  oilOut: number;
}

const region = (): RegionLog => ({ battles: 0, strokes: 0, losses: 0, level: 1, rooms: 0, oilIn: 0, oilOut: 0 });

export class Pilot {
  /** Five regions, then the Night Stair. */
  readonly log: RegionLog[] = [0, 1, 2, 3, 4, 5].map(region);
  done = false;
  private readonly dice: { rng: number };
  private at = 0;
  private oil = 0;
  private stats = { battles: 0, losses: 0 };
  private errands: string[] = [];
  private readonly visited = new Set<string>();
  private readonly falls = new Map<string, number>();
  private turn = '';
  private casts: Cast[] = [];
  private stroke: number[] = [];
  private target = 0;
  private readonly dressed = new Set<HeroId>();
  private goal: { id: string; state: LanternState | InkState } | null = null;

  constructor(
    private readonly options: {
      difficulty: Difficulty;
      seed?: number;
      floors?: number;
    }
  ) {
    this.dice = { rng: options.seed ?? 11 };
  }

  next(game: Playing): Act {
    const screen = game.screen as Screenish & Record<string, unknown>;
    this.account(game.save);
    const press = (id: string): Act => {
      const b = screen.buttons().find(x => x.id === id && !x.disabled);
      if (!b) return { kind: 'wait' };
      return { kind: 'click', x: b.x + b.w / 2, y: b.y + b.h / 2 };
    };
    switch (screen.constructor.name) {
      case 'TitleScreen':
        if (!game.save.started && game.save.difficulty !== this.options.difficulty) return press('mode');
        return press('go');
      case 'StoryScreen':
        return { kind: 'key', code: 'Enter' };
      case 'RewardScreen':
        return press('on');
      case 'MapScreen':
        return this.map(game.save, screen.index as number, press);
      case 'TownScreen':
        return this.town(game.save, press);
      case 'HallScreen':
        return this.hall(game.save, screen.who as HeroId, press);
      case 'ShopScreen':
        return this.shop(game.save, screen, press);
      case 'TowerScreen':
        return this.tower(game.save, screen, press);
      case 'BattleScreen':
        return this.battle(game.save, screen, press);
      case 'PuzzleScreen':
        return this.puzzle(screen, press);
      default:
        return { kind: 'wait' };
    }
  }

  private account(save: SaveData): void {
    const now = this.log[this.at];
    if (save.oil > this.oil) now.oilIn += save.oil - this.oil;
    else now.oilOut += this.oil - save.oil;
    this.oil = save.oil;
    now.battles += Math.max(0, save.stats.battles - this.stats.battles);
    now.losses += Math.max(0, save.stats.losses - this.stats.losses);
    this.stats = { battles: save.stats.battles, losses: save.stats.losses };
    const node = NODE_BY_ID.get(save.battle?.node ?? save.puzzle?.node ?? '');
    const id = save.battle?.node ?? save.puzzle?.node;
    if (node) this.at = node.region;
    else if (id === 'tower') this.at = 5;
  }

  private map(save: SaveData, index: number, press: (id: string) => Act): Act {
    this.at = index;
    const def = REGIONS[index];
    this.log[index].level = levelFor(save.xp);
    if (storyDone(save) && this.options.floors) return press('town');
    const rank = (n: (typeof def.nodes)[number]) =>
      n.side ? Number(n.from!.split('-')[1]) + 0.5 : Number(n.id.split('-')[1]);
    const open = def.nodes
      .filter(n => nodeStatus(save, n) === 'open')
      .sort((a, b) => rank(a) - rank(b));
    // Town before setting out, half way, and before the great foe.
    const stage = !open.length ? '' : open[0].kind === 'boss' ? 'boss' : rank(open[0]) >= 5 ? 'half' : 'start';
    const key = `${index}:${stage}`;
    if (stage && save.stats.battles > 0 && !this.visited.has(key)) {
      this.visited.add(key);
      return press('town');
    }
    if (open.length) return press(open[0].id);
    if (index < 4 && regionOpen(save, index + 1)) return press('next');
    if (storyDone(save)) this.done = !this.options.floors;
    return press('town');
  }

  private town(save: SaveData, press: (id: string) => Act): Act {
    if (this.options.floors && storyDone(save) && save.stats.towerBest >= this.options.floors) {
      this.done = true;
      return press('rest');
    }
    if (!this.errands.length) {
      this.errands = ['mei', 'hall', 'shop', 'out'];
      this.dressed.clear();
    }
    const errand = this.errands.shift()!;
    if (errand !== 'out') return press(errand);
    return press(storyDone(save) && this.options.floors ? 'tower' : 'road');
  }

  private hall(save: SaveData, who: HeroId, press: (id: string) => Act): Act {
    const node = HEROES[who].tree.find(n => canLearn(save, who, n));
    if (node) return press(`node:${node.id}`);
    const worn = new Set(Object.values(save.heroes).map(h => h.charm));
    if (!save.heroes[who].charm && save.charms.some(c => !worn.has(c)) && !this.dressed.has(who)) {
      this.dressed.add(who);
      return press('charm');
    }
    this.dressed.add(who);
    const next = save.party.find(id => !this.dressed.has(id));
    return press(next ? `hero:${next}` : 'back');
  }

  private shop(save: SaveData, screen: Screenish, press: (id: string) => Act): Act {
    const on = new Set(screen.buttons().filter(b => !b.disabled).map(b => b.id));
    const wares = [
      ...Object.values(CHARMS).map(c => ({ id: `charm:${c.id}`, price: c.price, owned: save.charms.includes(c.id) })),
      ...Object.values(BRUSHES).map(b => ({ id: `brush:${b.id}`, price: b.price, owned: save.brushes.includes(b.id) })),
    ];
    const buyable = wares.filter(w => !w.owned && w.price && on.has(w.id)).sort((a, b) => a.price - b.price);
    return press(buyable[0]?.id ?? 'back');
  }

  private tower(save: SaveData, screen: Screenish, press: (id: string) => Act): Act {
    this.at = 5;
    this.log[5].level = levelFor(save.xp);
    if (this.options.floors && save.stats.towerBest >= this.options.floors) return press('back');
    if (boonOwed(save.tower.floor, save.tower.boons.length)) {
      return press(screen.buttons()[0].id);
    }
    return press('climb');
  }

  private battle(save: SaveData, screen: Screenish & Record<string, unknown>, press: (id: string) => Act): Act {
    const node = (screen.node as string) ?? save.battle?.node ?? '';
    if (screen.outcome === 'loss') {
      this.turn = '';
      this.falls.set(node, (this.falls.get(node) ?? 0) + 1);
      return press('retry');
    }
    if (screen.playback) return { kind: 'wait' };
    const state = screen.state as BattleState;
    if (state.result) return { kind: 'wait' };
    // Someone who has been beaten here twice stops to think.
    const careful = (this.falls.get(node) ?? 0) >= 2;
    const key = `${node}:${state.turn}:${state.uid}:${this.falls.get(node) ?? 0}`;
    if (key !== this.turn) {
      this.turn = key;
      const trial = clone(state);
      this.casts = careful ? spendSkills(trial) : idleSkills(trial, this.dice);
      this.stroke = [];
    }
    if (screen.aiming !== null) {
      const cast = this.casts.shift();
      const c = cellCentre(cast?.cell ?? 0, screen.grid as Grid);
      return { kind: 'click', ...c };
    }
    const cast = this.casts[0];
    if (cast) {
      if (!skillReady(state, cast.hero)) {
        this.casts.shift();
        return { kind: 'wait' };
      }
      // Aimed skills stay on the list until their rune is picked.
      if (HEROES[state.heroes[cast.hero].id].skill.aim !== 'tile') this.casts.shift();
      return press(`skill:${cast.hero}`);
    }
    if (!this.stroke.length) {
      const trial = clone(state);
      if (careful) chooseTarget(trial);
      else trial.target = [...livingFoes(trial)].sort((a, b) => a.hp - b.hp)[0].uid;
      this.target = trial.target;
      random(this.dice);
      // Its own casting is off: the screen has cast already.
      this.stroke = botTurn(trial, careful ? 'planner' : 'casual', this.dice, 24, { skills: true });
      if (state.target !== this.target) return press(`foe:${this.target}`);
    }
    if (!this.stroke.length) return { kind: 'wait' };
    const points = this.stroke.map(c => cellCentre(c, screen.grid as Grid));
    this.log[this.at].strokes++;
    this.turn = '';
    return { kind: 'stroke', points };
  }

  private puzzle(screen: Screenish & Record<string, unknown>, press: (id: string) => Act): Act {
    if (screen.solvedAt !== null) return press('on');
    const session = screen.session as PuzzleSession;
    const centre = (cell: number): Point => {
      const [x, y] = (screen as unknown as { centre(c: number): [number, number] }).centre(cell);
      return { x, y };
    };
    const d = session.data;
    if (d.family === 'wards') {
      const at = session.state as number[];
      const move = solveWards(d.board, at)?.[0];
      if (!move) return press('reset');
      const from = centre(at[move.ward]);
      const size = centre(1).x - centre(0).x;
      const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][move.dir];
      return { kind: 'stroke', points: [from, { x: from.x + dx * size * 0.8, y: from.y + dy * size * 0.8 }] };
    }
    if (this.goal?.id !== session.def.id) {
      const found = d.family === 'lanterns' ? solveLanterns(d.board, 1)[0] : solveInk(d.board, 1)[0];
      this.goal = { id: session.def.id, state: found };
    }
    const tap = (cell: number): Act => ({ kind: 'click', ...centre(cell) });
    if (d.family === 'lanterns') {
      const now = session.state as LanternState;
      const want = this.goal.state as LanternState;
      const stray = Object.keys(now.placed).map(Number).find(c => !want.placed[c]);
      if (stray !== undefined) return tap(stray);
      const turned = Object.keys(want.turned).map(Number).find(c => now.turned[c] !== want.turned[c]);
      if (turned !== undefined) return tap(turned);
      const unset = Object.keys(want.placed).map(Number).find(c => now.placed[c] !== want.placed[c]);
      return unset !== undefined ? tap(unset) : { kind: 'wait' };
    }
    const now = session.state as InkState;
    const want = this.goal.state as InkState;
    const stray = Object.keys(now).map(Number).find(c => !want[c]);
    if (stray !== undefined) return tap(stray);
    const unset = Object.keys(want).map(Number).find(c => now[c] !== want[c]);
    return unset !== undefined ? tap(unset) : { kind: 'wait' };
  }
}

const clone = (s: BattleState): BattleState => JSON.parse(JSON.stringify(s)) as BattleState;

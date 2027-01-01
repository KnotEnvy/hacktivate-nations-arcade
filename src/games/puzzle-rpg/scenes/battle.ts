// A fight: trace one unbroken stroke across the runes, watch who it wakes.

import { botTurn, candidates } from '../battle/bot';
import {
  bossRule,
  canExtend,
  DIFFICULTY,
  livingFoes,
  opening,
  planStroke,
  previewStroke,
  skillReady,
  takeTurn,
  castSkill,
  idleStroke,
  inkLimit,
} from '../battle/engine';
import { adjacent, cellAt, colOf, COLS, rowOf, ROWS } from '../battle/path';
import type { BattleEvent, BattleState, Difficulty } from '../battle/types';
import { ELEMENT_INFO } from '../content/elements';
import { ENEMIES } from '../content/enemies';
import { HEROES } from '../content/heroes';
import { NODE_BY_ID, REGIONS } from '../content/regions';
import { claim, nodeBattle, oilForBattle } from '../progress/campaign';
import { paintSoon } from '../render/paint';
import { Screen, type Button, type Host } from './common';
import { BOARD, battleFrame, cellAtPoint, foeSpots, onBoard, slotBox, type BattleFrame, type Grid, type Spot } from './layout';
import { Effects, Playback, snapshot } from './playback';
import { RewardScreen, rewardLines, type RewardLine } from './reward';
import { StoryScreen } from './story';
import { MapScreen } from './map';
import { TownScreen } from './town';
import { TowerScreen } from './tower';
import { drawBattleTall } from './battle-tall';
import { drawBattle } from './battle-view';
import { fightJobs } from './warm';

/** Whether a stroke would only scratch a great foe that has turned. */
function glances(s: BattleState, events: readonly BattleEvent[]): boolean {
  const ruled = new Set(livingFoes(s).filter(f => bossRule(f)).map(f => f.uid));
  if (!ruled.size) return false;
  const bitten = events.some(e => e.t === 'hit' && ruled.has(e.foe) && !e.glanced && !e.veiled);
  return !bitten;
}

const OPENING_TIP = 'Start on the colour a foe fears: the next strikes double.';

export interface Reading {
  glances: boolean;
  /** The stroke opens on the marked foe's ward. */
  blunted: boolean;
  key: string;
  shapes: string[];
  lines: Array<{ hero: number; runes: number; wakes: boolean; great: boolean }>;
  damage: number;
  /** What the party's half of the turn would do, in words. */
  effects: string;
  /** Nothing at all: letting go keeps the turn. */
  idle: boolean;
  ring: number[];
}

const DIAGONAL: Array<[string[], [number, number]]> = [
  [['KeyQ', 'Numpad7'], [-1, -1]],
  [['KeyE', 'Numpad9'], [1, -1]],
  [['KeyZ', 'Numpad1'], [-1, 1]],
  [['KeyC', 'Numpad3'], [1, 1]],
];

export class BattleScreen extends Screen {
  path: number[] = [];
  mode: 'idle' | 'drag' | 'tap' | 'keys' = 'idle';
  aiming: number | null = null;
  cursor = cellAt(2, 2);
  playback: Playback | null = null;
  readonly fx = new Effects();
  /** Seconds since a turn's runes started falling into place. */
  fall = 1;
  drops: number[] = [];
  outcome: 'loss' | null = null;
  reading: Reading | null = null;
  ghost: number[] = [];
  /** Seconds left in which a second press really leaves the fight. */
  leaving = 0;
  /** Turns for which the once-only note about ink stays up. */
  inkNote = 0;
  /** Seconds left of the note that an idle stroke cost nothing. */
  private spared = 0;
  /** The idle stroke last let go; drawn again it passes the turn. */
  private passing = '';
  private unguided = true;
  private after: (() => Screen) | null = null;
  private lastStep: { dx: number; dy: number } | null = null;
  private downAt = { x: 0, y: 0 };
  /** Where things stand on an upright phone; null on the 4:3 page. */
  frame: BattleFrame | null = null;
  /** What the stroke now playing out was read to do, and for how long it has shown. */
  told: { title: string; effects: string; age: number } | null = null;

  constructor(host: Host) {
    super(host);
    host.save.place = 'battle';
    host.persist();
    this.warm();
    this.fit();
  }

  get grid(): Grid {
    return this.frame?.grid ?? BOARD;
  }

  /** A point of the 4:3 stage, on this page. */
  place(x: number, y: number): Spot {
    const stage = this.frame?.stage;
    if (!stage) return { x, y };
    return { x: 400 + (x - stage.cx) * stage.s, y: stage.y + y * stage.s };
  }

  private fit(): void {
    // A small fight is drawn larger: the scene closes in on whoever is there.
    const { heroes, foes } = this.state;
    const crowd = foes.some(f => ENEMIES[f.id].boss || ENEMIES[f.id].pattern.some(i => i.kind === 'summon'));
    const cast = { heroes: heroes.length, foes: crowd ? 4 : Math.max(1, foes.filter(f => f.hp > 0).length) };
    this.frame = this.host.tall ? battleFrame(this.host.tall, cast) : null;
    this.fx.grid = this.grid;
    this.fx.grow = this.frame ? 1.35 : 1;
    this.fx.place = (x, y) => this.place(x, y);
  }

  override resized(): void {
    super.resized();
    this.cancel();
    this.fx.clear();
    this.fit();
  }

  /** Includes whatever a great foe may call in later. */
  private warm(): void {
    const { heroes, foes } = this.state;
    const coming = foes.flatMap(f => (f.id === 'mothmother' ? ['moth' as const] : f.id === 'keeper' ? ['echo' as const] : []));
    paintSoon(fightJobs(this.region, heroes.map(h => h.id), [...foes.map(f => f.id), ...coming]));
  }

  get state(): BattleState {
    return this.host.save.battle?.state ?? this.lastState!;
  }

  private lastState: BattleState | null = null;

  get node(): string {
    return this.host.save.battle?.node ?? this.lastNode;
  }

  private lastNode = '';

  get region(): number {
    return this.node === 'tower'
      ? (this.host.save.tower.floor - 1) % 5
      : (NODE_BY_ID.get(this.node)?.region ?? 0);
  }

  /** The first fights show a stroke worth tracing. */
  private guide(): void {
    const { save } = this.host;
    this.ghost = [];
    if (this.node !== 'r1-0' || save.stats.battles > 0 || this.state.turn > 2) return;
    let best = 0;
    for (const path of candidates(this.state, 12)) {
      if (path.length > 6) continue;
      const plan = planStroke(this.state, path);
      const wanted = this.state.turn === 1 ? 1 : 2;
      if (plan.order.length !== wanted) continue;
      const v = plan.order.reduce((n, o) => n + (o.wakes ? o.power : -50), 0);
      if (v > best) {
        best = v;
        this.ghost = path;
      }
    }
  }

  /** Few words: these are read on a phone too. */
  get tip(): string | null {
    const { save, input } = this.host;
    if (this.host.over) return null;
    if (this.aiming !== null) return 'Pick a rune for the skill.';
    if (this.spared > 0) return 'Nothing would happen, so your turn is kept.';
    if (this.inkNote > 0) return 'Each rune costs one ink. It all comes back next turn.';
    if (save.stats.battles === 0 && this.node === 'r1-0') {
      if (this.state.turn === 1) {
        return input.keyboard
          ? 'Arrows choose, Space starts, arrows draw, Space strikes.'
          : input.touch
            ? 'Drag through runes of one colour.'
            : 'Hold and drag through one colour.';
      }
      if (this.state.turn === 2) return 'Two colours wake two lanterns. Trace back to undo.';
      if (this.state.turn === 3) return OPENING_TIP;
      return 'Circle back beside your start to ring every foe.';
    }
    // The first fight is often over before its third turn.
    if (save.stats.battles === 1 && this.state.turn === 1) return OPENING_TIP;
    if (save.stats.battles < 4 && this.state.heroes.some((_, i) => skillReady(this.state, i))) {
      return input.keyboard ? 'A lantern is full. Press its number: it is free.' : 'A lantern is full. Tap its skill: it is free.';
    }
    return null;
  }

  // --- tracing ------------------------------------------------------------

  private extend(cell: number): boolean {
    const n = this.path.length;
    if (n > 1 && cell === this.path[n - 2]) {
      this.path.pop();
      this.host.sounds.play('lift', 0.7);
    } else if (canExtend(this.state, this.path, cell)) {
      this.path.push(cell);
      this.host.sounds.step(this.path.length);
      const tile = this.state.tiles[cell];
      this.fx.embersCell(cell, tile.k === 'lamp' ? '#ffd9a0' : ELEMENT_INFO[tile.e].color, 3);
      this.teachInk();
    } else return false;
    this.read();
    return true;
  }

  /** Ink first matters when a stroke runs out of it: say how it works then, once. */
  private teachInk(): void {
    const { save } = this.host;
    if (this.path.length < inkLimit(this.state) || save.tips.includes('ink')) return;
    save.tips.push('ink');
    this.inkNote = 2;
    this.host.persist();
  }

  private read(): void {
    const path = this.path;
    const key = path.join();
    if (path.length < 2) {
      this.reading = null;
      return;
    }
    if (this.reading?.key === key) return;
    const s = this.state;
    const plan = planStroke(s, path);
    const preview = previewStroke(s, path);
    const { events } = preview;
    let damage = 0;
    let falls = 0;
    let heal = 0;
    let veils = 0;
    let washed = 0;
    // Shield lands on everyone standing alike, so one of them speaks for all.
    const shielded = s.heroes.findIndex(h => h.hp > 0);
    let ward = 0;
    for (const e of events) {
      if (e.t === 'hit') {
        damage += e.dmg;
        if (e.veiled) veils++;
      }
      if (e.t === 'fall') falls++;
      if (e.t === 'heal') heal += e.n;
      if (e.t === 'ward' && e.hero === shielded) ward += e.n;
      if (e.t === 'clear') washed += e.washed.length;
    }
    const woken = plan.order.some(o => o.wakes);
    const charges = s.heroes.some((h, i) => h.hp > 0 && preview.state.heroes[i].charge > h.charge);
    const effects: string[] = [];
    if (damage) effects.push(`${damage} damage`);
    if (falls) effects.push(`${falls} down`);
    if (heal) effects.push(`${heal} heal`);
    if (ward) effects.push(`${ward} shield`);
    if (veils) effects.push(`${veils} veil`);
    if (washed) effects.push('washes ink');
    if (!woken && charges) effects.push('fills lanterns');
    const shapes: string[] = [];
    if (plan.shapes.ring.length) shapes.push('Ring');
    if (plan.shapes.line) shapes.push('Line');
    if (plan.shapes.hook) shapes.push('Hook');
    if (plan.shapes.zigzag) shapes.push('Zigzag');
    if (plan.relays) shapes.push('Hand-off');
    const { tone } = opening(s, plan);
    if (tone > 1) shapes.push('Opening');
    this.reading = {
      key,
      shapes,
      lines: plan.order.map(o => ({ hero: o.hero, runes: o.runes, wakes: o.wakes, great: o.great })),
      damage,
      effects: effects.join('  ·  '),
      idle: idleStroke(s, preview, path),
      ring: plan.shapes.ring,
      glances: glances(s, events),
      blunted: tone < 1,
    };
  }

  cancel(): void {
    this.path = [];
    this.mode = 'idle';
    this.reading = null;
    this.lastStep = null;
  }

  commit(): void {
    if (this.path.length < 2 || this.playback) return;
    const s = this.state;
    // A stroke that would do nothing is put down again, free. The same one a
    // second time is meant: it passes the turn, so no board can ever stick.
    const stroke = `${s.turn}:${this.path.join()}`;
    if (this.reading?.idle && this.passing !== stroke) {
      this.passing = stroke;
      this.spared = 2.5;
      this.host.sounds.play('knock', 0.5, 1.3);
      return this.cancel();
    }
    this.spared = 0;
    this.passing = '';
    const before = snapshot(s);
    const rings = s.rings;
    const events = takeTurn(s, this.path);
    if (!events.length) return this.cancel();
    this.ghost = [];
    this.inkNote = Math.max(0, this.inkNote - 1);
    this.host.save.stats.rings += s.rings - rings;
    this.host.stat('prpg_rings', this.host.save.stats.rings);
    const { reading } = this;
    this.told = reading && { title: reading.shapes.length ? reading.shapes.join(' + ') : 'Stroke', effects: reading.effects, age: 0 };
    this.cancel();
    this.playback = new Playback(events, before, s, this.fx, this.host.sounds);
    if (s.result) this.settle(s);
    else this.host.persist();
  }

  /** Pay out or clear away the moment the fight is decided. */
  private settle(s: BattleState): void {
    const { save } = this.host;
    const id = this.node;
    this.lastState = s;
    this.lastNode = id;
    save.battle = null;
    save.place = id === 'tower' ? 'town' : 'map';
    if (s.result === 'loss') {
      save.stats.losses++;
      this.host.persist();
      return;
    }
    save.stats.battles++;
    this.host.stat('prpg_battles', save.stats.battles);
    if (id === 'tower') {
      const floor = save.tower.floor;
      const boss = floor % 5 === 0;
      const oil = 30 + floor * 4;
      save.xp += s.xp;
      save.oil += oil;
      save.stats.towerBest = Math.max(save.stats.towerBest, floor);
      save.tower.floor++;
      this.host.award(300 * Math.min(floor, 40), boss ? 2 : 0);
      this.host.stat('prpg_tower_floor', save.stats.towerBest);
      this.host.persist();
      const lines: RewardLine[] = [
        { value: `${s.xp} experience`, color: '#efe6d2' },
        { value: `${oil} lamp oil`, color: '#f0b429' },
      ];
      this.after = () => new RewardScreen(this.host, `Floor ${floor} is lit`, lines, () => new TowerScreen(this.host));
      return;
    }
    const node = NODE_BY_ID.get(id)!;
    const region = REGIONS[node.region];
    const first = !save.cleared.includes(id);
    const reward = claim(save, node, s.xp, oilForBattle(node.region, node.foes!.length));
    const boss = node.kind === 'boss';
    this.host.award(100 * (node.region + 1) * node.foes!.length + (boss && first ? 2000 * (node.region + 1) : 0), boss && first ? 2 : 0);
    let next: () => Screen = () => new MapScreen(this.host, node.region);
    if (boss && first) {
      save.stats.bosses++;
      this.host.stat('prpg_bosses', save.stats.bosses);
      if (node.region < 4) save.region = node.region + 1;
      else this.host.stat('prpg_story', 1);
      const then = node.region < 4 ? 'map' : 'town';
      save.story = { id: region.after, line: 0, then };
      save.place = 'story';
      next = () => new StoryScreen(this.host, region.after, then);
    }
    this.host.persist();
    this.after = () => new RewardScreen(this.host, boss ? 'The beacon takes the flame' : 'The way is clear', rewardLines(reward), next);
  }

  private retry(): void {
    const { save } = this.host;
    const id = this.lastNode;
    if (id === 'tower') return;
    const node = NODE_BY_ID.get(id)!;
    save.battle = { node: id, state: nodeBattle(save, node, node.region, this.host.seed()) };
    this.host.go(new BattleScreen(this.host));
  }

  private flee(): void {
    if (this.leaving <= 0) {
      this.leaving = 2;
      return;
    }
    const { save } = this.host;
    const tower = this.node === 'tower';
    if (tower) save.tower = { floor: 1, boons: [] };
    save.battle = null;
    save.place = tower ? 'town' : 'map';
    this.host.persist();
    this.host.go(tower ? new TowerScreen(this.host) : new MapScreen(this.host, this.region));
  }

  // --- skills and targets ---------------------------------------------------

  skill(hero: number): void {
    if (this.playback || !skillReady(this.state, hero)) return;
    if (this.aiming === hero) {
      this.aiming = null;
      return;
    }
    this.cancel();
    if (HEROES[this.state.heroes[hero].id].skill.aim === 'tile') {
      this.aiming = hero;
      this.host.sounds.play('lift');
      return;
    }
    this.cast(hero);
  }

  private cast(hero: number, cell?: number): void {
    const events = castSkill(this.state, hero, cell);
    this.aiming = null;
    this.host.sounds.play('lamp');
    this.fx.flare[hero] = 1;
    for (const e of events) {
      if (e.t !== 'board') continue;
      for (const c of e.cells) this.fx.splashCell(c, '#ffd9a0', 6);
    }
    this.host.persist();
  }

  private target(uid: number): void {
    this.state.target = uid;
    this.host.sounds.play('wood', 0.6);
  }

  private cycleTarget(by: number): void {
    const living = livingFoes(this.state);
    const at = living.findIndex(f => f.uid === this.state.target);
    this.target(living[(at + by + living.length) % living.length].uid);
  }

  // --- input ------------------------------------------------------------

  buttons(): Button[] {
    const { frame } = this;
    if (this.outcome === 'loss') return this.lossButtons();
    if (this.playback) return [];
    const list: Button[] = [];
    this.state.heroes.forEach((h, i) => {
      // Upright, the whole card is the skill's button.
      const at = slotBox(i);
      const spot = frame ? frame.party[i] : { x: at.x + 6, y: at.y + 88, w: 188, h: 32 };
      list.push({ id: `skill:${i}`, ...spot, bare: true, disabled: !skillReady(this.state, i), run: () => this.skill(i) });
    });
    const living = livingFoes(this.state);
    const spots = foeSpots(living.map(f => f.id));
    const scale = frame?.stage.s ?? 1;
    living.forEach((foe, i) => {
      const at = this.place(spots[i].x, spots[i].y + 36);
      const great = ENEMIES[foe.id].boss;
      let half = (great ? 110 : Math.min(62, 40 * ENEMIES[foe.id].size)) * scale;
      // At least 44px across on the narrowest phone.
      if (frame) half = Math.max(55, half);
      const tall = (great ? 210 : 136) * scale;
      // A great foe goes first, so whatever stands in front of it wins the tap.
      const button: Button = { id: `foe:${foe.uid}`, x: at.x - half, y: at.y - tall, w: half * 2, h: tall, bare: true, run: () => this.target(foe.uid) };
      if (great) list.push(button);
      else list.unshift(button);
    });
    if (this.mode === 'tap' && this.path.length >= 2) {
      const spot = frame
        ? { x: 476, y: frame.readout.y, w: 150, h: frame.readout.h }
        : { x: 596, y: 548, w: 100, h: 44 };
      list.push({ id: 'brush', ...spot, label: 'Brush', tone: 'light', run: () => this.commit() });
    }
    const word = this.node === 'tower' ? 'Give up' : 'Flee';
    list.push({ id: 'flee', ...(frame ? frame.flee : { x: 704, y: 548, w: 88, h: 44 }), label: this.leaving > 0 ? 'Sure?' : word, run: () => this.flee() });
    return list;
  }

  private lossButtons(): Button[] {
    const { save } = this.host;
    const tall = this.frame?.height;
    const spots = tall
      ? (() => {
          const y = Math.round(tall * 0.5);
          return {
            retry: { x: 50, y, w: 340, h: 120 },
            map: { x: 410, y, w: 340, h: 120 },
            mode: { x: 150, y: y + 144, w: 500, h: 112 },
            town: { x: 200, y: y + 280, w: 400, h: 112 },
          };
        })()
      : {
          retry: { x: 230, y: 340, w: 160, h: 48 },
          map: { x: 410, y: 340, w: 160, h: 48 },
          mode: { x: 300, y: 404, w: 200, h: 36 },
          town: { x: 340, y: 450, w: 120, h: 34 },
        };
    return [
      { id: 'retry', ...spots.retry, label: 'Try again', tone: 'light', run: () => this.retry() },
      { id: 'map', ...spots.map, label: 'Back to the map', run: () => this.host.go(new MapScreen(this.host, this.region)) },
      {
        id: 'mode', ...spots.mode, label: `Difficulty: ${DIFFICULTY[save.difficulty].name}`,
        run: () => {
          const all: Difficulty[] = ['story', 'traveller', 'adept'];
          save.difficulty = all[(all.indexOf(save.difficulty) + 1) % all.length];
          this.host.persist();
        },
      },
      { id: 'town', ...spots.town, label: 'To town', run: () => this.host.go(new TownScreen(this.host)) },
    ];
  }

  update(dt: number): void {
    this.age += dt;
    // Finding a stroke to suggest tries dozens: not on the frame the fight appears.
    if (this.unguided && this.age > 0.25) {
      this.unguided = false;
      this.guide();
    }
    const { input } = this.host;
    const moving = this.fx.freeze.filter(dt);
    this.fx.update(moving);
    this.fall += moving;
    this.leaving = Math.max(0, this.leaving - dt);
    this.spared = Math.max(0, this.spared - dt);

    if (this.playback) {
      if (this.told) this.told.age += dt;
      // A tap or a key hurries the telling along.
      if (input.pressed || input.confirm()) this.playback.speed = 3.5;
      if (this.playback.update(moving)) this.finishPlayback();
      return;
    }
    if (this.outcome === 'loss') {
      this.handleButtons();
      return;
    }
    if (input.key('Digit1')) this.skill(0);
    if (input.key('Digit2')) this.skill(1);
    if (input.key('Digit3')) this.skill(2);
    if (input.key('Digit4')) this.skill(3);
    if (input.key('KeyM')) this.flee();
    if (input.key('KeyT')) this.cycleTarget(1);
    if (!this.path.length && input.key('KeyE', 'Numpad9')) this.cycleTarget(1);
    if (!this.path.length && input.key('KeyQ', 'Numpad7')) this.cycleTarget(-1);
    this.pointer();
    this.keys();
  }

  private finishPlayback(): void {
    const playback = this.playback!;
    this.playback = null;
    this.drops = playback.drops();
    this.fall = 0;
    if (this.after) {
      this.host.go(this.after());
      return;
    }
    if (this.state.result === 'loss') {
      this.outcome = 'loss';
      if (this.node === 'tower') {
        this.host.save.tower = { floor: 1, boons: [] };
        this.host.persist();
        this.host.bank('died');
      }
      return;
    }
    this.guide();
    // A finger that came down early starts its stroke the moment it can.
    const { input } = this.host;
    if (input.down) this.begin(input.x, input.y);
  }

  private begin(x: number, y: number): void {
    const cell = cellAtPoint(x, y, 0.5, this.grid);
    this.cancel();
    if (cell === null || !this.extend(cell)) return;
    this.downAt = { x, y };
    this.cursor = cell;
    this.mode = 'drag';
  }

  private pointer(): void {
    const { input } = this.host;
    if (input.pressed) {
      const cell = cellAtPoint(input.x, input.y, 0.5, this.grid);
      if (cell === null) {
        if (this.mode === 'tap' && !this.buttons().some(b => input.x >= b.x && input.x <= b.x + b.w && input.y >= b.y && input.y <= b.y + b.h)) this.cancel();
        this.handleButtons(false, false);
        return;
      }
      this.downAt = { x: input.x, y: input.y };
      this.cursor = cell;
      if (this.aiming !== null) {
        this.cast(this.aiming, cell);
        return;
      }
      if (this.mode === 'tap') {
        if (cell === this.path[this.path.length - 1]) return this.commit();
        if (this.extend(cell)) return;
        const at = this.path.indexOf(cell);
        if (at >= 0) {
          this.path.length = at + 1;
          this.read();
          return;
        }
      }
      this.begin(input.x, input.y);
      return;
    }
    if (this.mode === 'drag') {
      // A pause or a lost touch ends the drag without a release: drop it.
      if (!input.down && !input.released) return this.cancel();
      if (input.down) this.sweep(input.prevX, input.prevY, input.x, input.y);
      if (input.released) {
        const moved = Math.hypot(input.x - this.downAt.x, input.y - this.downAt.y) > 12;
        if (!onBoard(input.x, input.y, this.grid)) this.cancel();
        else if (this.path.length >= 2) this.commit();
        else if (!moved) this.mode = 'tap';
        else this.cancel();
      }
      return;
    }
    this.handleButtons(false, false);
  }

  /** Walk the pointer's travel in small steps so a fast stroke skips nothing. */
  private sweep(x0: number, y0: number, x1: number, y1: number): void {
    const grid = this.grid;
    const stride = (7 * grid.cell) / BOARD.cell;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / stride));
    for (let i = 1; i <= steps; i++) {
      const cell = cellAtPoint(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, undefined, grid);
      const end = this.path[this.path.length - 1];
      if (cell !== null && cell !== end && adjacent(cell, end)) this.extend(cell);
    }
  }

  private keys(): void {
    const { input } = this.host;
    if (this.mode === 'drag') return;
    if (input.back()) {
      if (this.aiming !== null) this.aiming = null;
      else if (this.path.length > 1) {
        this.path.pop();
        this.lastStep = null;
        this.read();
        this.cursor = this.path[this.path.length - 1];
        this.host.sounds.play('lift');
      } else this.cancel();
      return;
    }
    const arrow = input.arrow();
    let step = arrow;
    for (const [codes, d] of DIAGONAL) {
      if (this.mode === 'keys' && input.key(...codes)) step = d;
    }
    if (step) {
      let [dx, dy] = step;
      // A second arrow held with the first bends that step into a diagonal,
      // which is how a d-pad draws corner to corner.
      const last = this.lastStep;
      if (arrow && last && this.mode === 'keys' && this.path.length > 1) {
        const held =
          (last.dx && input.held(last.dx > 0 ? 'ArrowRight' : 'ArrowLeft')) ||
          (last.dy && input.held(last.dy > 0 ? 'ArrowDown' : 'ArrowUp'));
        if (held && (last.dx ? dy : dx)) {
          this.path.pop();
          this.cursor = this.path[this.path.length - 1];
          dx += last.dx;
          dy += last.dy;
        }
      }
      const x = colOf(this.cursor) + dx;
      const y = rowOf(this.cursor) + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
      const next = cellAt(x, y);
      if (this.mode === 'keys') {
        if (this.extend(next)) {
          this.cursor = next;
          this.lastStep = dx && dy ? null : { dx, dy };
        } else this.host.sounds.play('knock', 0.3, 1.5);
      } else {
        if (this.mode === 'tap') this.cancel();
        this.cursor = next;
      }
      return;
    }
    if (input.confirm()) {
      if (this.aiming !== null) this.cast(this.aiming, this.cursor);
      else if (this.mode === 'keys' || this.mode === 'tap') {
        if (this.path.length >= 2) this.commit();
        else this.cancel();
      } else if (canExtend(this.state, [], this.cursor)) {
        this.path = [this.cursor];
        this.mode = 'keys';
        this.lastStep = null;
        this.host.sounds.step(1);
      }
    }
  }

  /** Dev and test hook: let a stand-in play one turn. */
  autoTurn(): void {
    if (this.playback || this.outcome) return;
    const trial = JSON.parse(JSON.stringify(this.state)) as BattleState;
    this.path = botTurn(trial, 'greedy', { rng: trial.rng ^ 5 }, 16);
    this.commit();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // A finished run keeps the board on screen, with nothing left to press.
    const buttons = this.host.over ? [] : this.buttons();
    if (this.frame) drawBattleTall(ctx, this, this.host, this.frame, buttons, b => this.isHot(b));
    else drawBattle(ctx, this, this.host, buttons, b => this.isHot(b));
  }
}

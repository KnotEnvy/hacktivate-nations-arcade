// The duel on screen. The rules settle each action at once; this replays the
// events at a readable pace while the player may already be lining up the next.

import { blink } from '@/games/shared/fx/comfort';
import type { HitStop, Shake } from '@/games/shared/fx/juice';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import type { PressTracker } from '@/games/shared/input/PressTracker';
import { getPlayerSettings } from '@/lib/playerSettings';
import { ENEMY_BY_ID } from '../content/enemies';
import { SPELLS } from '../content/spells';
import type { SfxName } from '../audio/sfx';
import { COLORS, SIZE, adjacent, block3, colOf, rowOf, type Color, type GemType } from '../logic/board';
import { aiRng, chooseEnemyAction, rankMoves, type Action } from '../logic/ai';
import { doCast, doSwap } from '../logic/battle';
import { BOT_SKILLS } from '../logic/bot';
import { besides } from '../logic/spells';
import { canAfford, canCast, costOf, manaCap, type BattleEvent, type BattleState, type Side } from '../logic/state';
import type { Mood } from '../render/art/kit';
import { text } from '../render/text';
import { ALARM, GEM_COLORS, GOLD_LIGHT, INK, LAPIS_DEEP, VERMILION } from '../render/theme';
import type { Widget } from '../ui/widgets';
import { BOARD_PX, BOARD_X, BOARD_Y, BoardView, CELL, cellAt, cellX, cellY } from './boardView';
import { Fx, type Flood } from './fx';
import { TALL_CELL, TALL_GILT, inside, tallDuel, toCanvas, toWindow, type Point, type TallDuel } from './layout';
import { CARD, LEFT, RELICS_SHOWN, RIGHT, cardX, enemyPanel, heroPanel, manaSpot, portraitRect, relicNote, relicSpot, ribbon, spellCard, TURN_BAND, type EnemyPanel, type HeroPanel, type Shown, type SpellCard } from './panels';
import { gemSprite } from '../render/gems';
import { tallEnemy, tallFace, tallHero, tallIntent, tallManaSpot, tallPortrait, tallPurse, tallRelicTap, tallSpeech, tallSpellCard, tallWords } from './tallPanels';

type Ctx = CanvasRenderingContext2D;

export interface BattleHost {
  sfx(name: SfxName, rate?: number, volume?: number): void;
  /** The rules state changed; write the save. */
  persist(): void;
  /** The battle is decided and has been shown. Called once. */
  done(): void;
  shake: Shake;
  hitStop: HitStop;
}

export interface BattleContext {
  florins: number;
  candles: number | null;
  elite: boolean;
  /** A first-time player: walk them through it by doing. */
  teach: boolean;
  /** No beast bound yet on this quest: say when coins are paid. */
  firstWin: boolean;
  touch: boolean;
}

const HEAVY_EVENTS: Partial<Record<BattleEvent['k'], number>> = {
  transform: 0.28,
  reshuffle: 0.7,
  charge: 0.9,
  interrupt: 0.75,
  release: 0.55,
  extra: 0.2,
  turn: 0.08,
  dazed: 0.6,
  enrage: 0.6,
  phoenix: 0.9,
  win: 1.1,
};

const AT_ONCE: ReadonlySet<BattleEvent['k']> = new Set(['damage', 'heal', 'ward', 'mana', 'florin', 'status', 'chargeHit']);

const KEY_STEPS: Array<[string, number, number]> = [
  ['ArrowLeft', 0, -1],
  ['KeyA', 0, -1],
  ['ArrowRight', 0, 1],
  ['KeyD', 0, 1],
  ['ArrowUp', -1, 0],
  ['KeyW', -1, 0],
  ['ArrowDown', 1, 0],
  ['KeyS', 1, 0],
];

/** How long a lesson stays in the ribbon. */
const TIP_LIFE = 4.5;

/** What a spell pours over the window, by the colour it costs most of. */
const FLOODS: Record<Color, Flood> = { ember: 'fire', dusk: 'ink', tide: 'tide', leaf: 'leaf' };

export const BATTLE_KEYS = [
  ...KEY_STEPS.map(k => k[0]),
  'Space',
  'Enter',
  'KeyX',
  'Backspace',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
] as const;

const shownFrom = (s: BattleState, side: Side): Shown => ({
  hp: s[side].hp,
  ghost: s[side].hp,
  maxHp: s[side].maxHp,
  ward: s[side].ward,
  mana: { ...s[side].mana },
  status: { ...s[side].status },
});

export class BattleScene {
  readonly spellWidgets: Widget[];
  private readonly board: BoardView;
  private readonly fx = new Fx();
  private readonly queue: BattleEvent[] = [];
  private current: { ev: BattleEvent; t: number; dur: number } | null = null;
  private readonly shown: Record<Side, Shown>;
  private turnShown: Side;
  private florins: number;
  private candlesShown: number | null;

  private selected: number | null = null;
  private cursor = 27;
  private usingKeys = false;
  /** The pane under the press, where it began, and where the finger is now. */
  private drag: { from: number; x: number; y: number; at: Point; held: number } | null = null;
  /** The upright page, or null for the 4:3 one. */
  private tall: TallDuel | null = null;
  /** A swap asked for while the glass was moving, and the panes it meant. */
  private buffered: { a: number; b: number; panes: [number, number] } | null = null;
  private aiming: string | null = null;
  private hover: number | null = null;
  private thinking: { t: number; dur: number; action: Action; stops: number[] } | null = null;
  private rush = 1;
  private idle = 0;
  private hint: [number, number] | null = null;
  private notice: { title: string; detail: string; t: number; warn: boolean } | null = null;
  private speech = 2.6;
  private enemyPose = { hurt: 0, attack: 0 };
  private heroPose = { hurt: 0, attack: 0 };
  private fade = 0;
  private over = 0;
  private finished = false;
  private teachStep: number;
  /** Seconds the present lesson has been up, and which lesson it is. */
  private tipAge = 0;
  private tipStep = -1;
  private time = 0;
  private relicTip: number | null = null;
  /** Touch screens get touch wording and no key numbers. */
  private touch: boolean;

  constructor(
    private readonly state: BattleState,
    private readonly context: BattleContext,
    private readonly host: BattleHost
  ) {
    this.board = new BoardView(state.board);
    this.shown = { player: shownFrom(state, 'player'), enemy: shownFrom(state, 'enemy') };
    this.turnShown = state.turn;
    this.florins = context.florins + state.stats.florins;
    this.candlesShown = context.candles;
    this.teachStep = context.teach ? 0 : 9;
    this.touch = context.touch;
    // A battle resumed mid-way needs no introduction.
    if (state.round > 1 || state.turn === 'enemy') this.speech = 0;
    this.spellWidgets = state.loadout.map((_, i) => ({
      id: `spell:${i}`,
      x: cardX(i),
      y: CARD.y,
      w: CARD.w,
      h: CARD.h,
      enabled: true,
      press: () => this.pressSpell(i),
      draw: (c: Ctx, focused: boolean) => this.drawCard(c, i, focused),
    }));
  }

  /**
   * Switches pages when the screen is turned, mid-turn or not. `height` is the
   * tall canvas's, or null for 4:3.
   */
  fit(height: number | null): void {
    if (height === (this.tall?.height ?? null)) return;
    this.tall = height ? tallDuel(height) : null;
    this.drag = null;
    this.relicTip = null;
    this.fx.clear();
    this.fx.scale = this.tall?.scale ?? 1;
    this.spellWidgets.forEach((w, i) => Object.assign(w, this.tall ? this.tall.cards[i] : { x: cardX(i), y: CARD.y, w: CARD.w, h: CARD.h }));
  }

  private drawCard(c: Ctx, i: number, focused: boolean): void {
    const state = this.state;
    const spellId = state.loadout[i];
    const card: SpellCard = {
      spellId,
      key: this.touch ? null : i + 1,
      cost: costOf(state, 'player', spellId),
      mana: this.shown.player.mana,
      usable: canAfford(state, 'player', spellId) && state.player.status.gag === 0 && !(state.turn === 'player' && state.spellCast),
      note: state.player.status.gag > 0 ? 'Gagged' : null,
      aiming: this.aiming === spellId,
    };
    if (this.tall) tallSpellCard(c, this.tall.cards[i], card, focused);
    else spellCard(c, cardX(i), CARD.y, CARD.w, CARD.h, card, focused);
  }

  /** Where things happen on this page, for the sparks and the numbers. */
  private spots() {
    const t = this.tall;
    const cell = (i: number): Point => toCanvas(t, { x: cellX(i), y: cellY(i) });
    const middle = toCanvas(t, { x: BOARD_X + BOARD_PX / 2, y: BOARD_Y + BOARD_PX / 2 });
    if (t) {
      const enemy = tallFace(t.enemy, true);
      const hero = tallFace(t.hero, false);
      return {
        cell,
        middle,
        enemyHit: enemy,
        heroHit: hero,
        enemyBlow: enemy,
        heroBlow: hero,
        enemyMana: { x: 400, y: t.strip.y + t.strip.h / 2 },
        purse: tallPurse(t.hero),
        heal: { x: enemy.x, y: enemy.y + 10 },
        heroHeal: { x: hero.x, y: hero.y + 10 },
        ward: { x: enemy.x, y: enemy.y + 40 },
        heroWard: { x: hero.x, y: hero.y + 40 },
        bind: enemy,
        ink: enemy,
        rise: hero,
        mana: (color: Color) => tallManaSpot(t.hero, color),
      };
    }
    const pic = this.portrait('player');
    const face = pic.y + pic.h / 2;
    const bar = pic.y + pic.h + 16;
    return {
      cell,
      middle,
      enemyHit: { x: RIGHT.x + 86, y: face },
      heroHit: { x: LEFT.x + 86, y: face },
      enemyBlow: { x: RIGHT.x + 86, y: bar },
      heroBlow: { x: LEFT.x + 86, y: bar },
      enemyMana: { x: RIGHT.x + 86, y: 340 },
      purse: { x: LEFT.x + 20, y: 460 },
      heal: { x: RIGHT.x + 86, y: 150 },
      heroHeal: { x: LEFT.x + 86, y: 150 },
      ward: { x: RIGHT.x + 86, y: 180 },
      heroWard: { x: LEFT.x + 86, y: 180 },
      bind: { x: RIGHT.x + 84, y: 160 },
      ink: { x: RIGHT.x + 84, y: 170 },
      rise: { x: LEFT.x + 84, y: 130 },
      mana: manaSpot,
    };
  }

  /** The window on the canvas. */
  private windowRect(): { x: number; y: number; w: number; h: number } {
    const at = toCanvas(this.tall, { x: BOARD_X, y: BOARD_Y });
    const side = BOARD_PX * (this.tall?.scale ?? 1);
    return { x: at.x, y: at.y, w: side, h: side };
  }

  private portrait(side: Side): { x: number; y: number; w: number; h: number } {
    const mine = side === 'player';
    if (this.tall) return tallPortrait(mine ? this.tall.hero : this.tall.enemy, !mine);
    return portraitRect(mine ? 'hero' : 'enemy', this.state.enemyId);
  }

  private flood(spellId: string): void {
    const cost = SPELLS[spellId].cost;
    const lead = COLORS.reduce((a, b) => ((cost[b] ?? 0) > (cost[a] ?? 0) ? b : a));
    const r = this.windowRect();
    this.fx.flood(FLOODS[lead], r.x, r.y, r.w, r.h);
  }

  /** True while events are still being shown. */
  busy(): boolean {
    return this.current !== null || this.queue.length > 0;
  }

  private canAct(): boolean {
    return !this.busy() && !this.state.winner && this.state.turn === 'player';
  }

  private announce(title: string, detail = '', seconds = 1, warn = false): void {
    this.notice = { title, detail, t: seconds, warn };
  }

  private push(events: BattleEvent[]): void {
    this.queue.push(...events);
    this.hint = null;
    this.idle = 0;
    this.speech = 0;
    this.host.persist();
  }

  private trySwap(a: number, b: number): void {
    this.selected = null;
    if (!this.canAct()) {
      if (this.state.winner) return;
      this.buffered = { a, b, panes: [this.board.gemAt(a).id, this.board.gemAt(b).id] };
      this.rush = 2.4;
      return;
    }
    const events = doSwap(this.state, a, b);
    if (!events) {
      this.board.swap(a, b, true);
      this.host.sfx('deny');
      this.announce('No line there', 'Make three in a row.', 0.9, true);
      return;
    }
    this.rush = 1;
    if (this.teachStep === 0) this.teachStep = 1;
    else if (this.teachStep === 1 && this.state.round > 2) this.teachStep = 2;
    this.push(events);
  }

  private cast(spellId: string, target?: number): void {
    const events = doCast(this.state, spellId, target);
    if (!events) {
      this.host.sfx('deny');
      return;
    }
    this.aiming = null;
    if (this.teachStep <= 2) this.teachStep = 9;
    this.push(events);
  }

  pressSpell(i: number): void {
    const id = this.state.loadout[i];
    if (!id || this.state.winner) return;
    const spell = SPELLS[id];
    if (this.aiming === id) {
      this.aiming = null;
      this.host.sfx('select', 0.8);
      return;
    }
    if (!this.canAct()) {
      this.rush = 2.4;
      return;
    }
    if (!canCast(this.state, 'player', id)) {
      this.host.sfx('deny');
      const why = this.state.player.status.gag > 0 ? 'You are gagged' : this.state.spellCast ? 'One spell each turn' : 'Not enough mana yet';
      this.announce(why, '', 1.1, true);
      return;
    }
    if (spell.target === 'none') {
      this.cast(id);
      return;
    }
    this.aiming = id;
    this.selected = null;
    this.host.sfx('select', 1.2);
  }

  private pressCell(i: number): void {
    this.speech = 0;
    this.idle = 0;
    if (this.aiming) {
      if (this.canAct()) this.cast(this.aiming, i);
      return;
    }
    if (this.selected !== null && adjacent(this.selected, i)) {
      this.trySwap(this.selected, i);
    } else if (this.selected === i) {
      this.selected = null;
    } else if (this.board.gemAt(i).type !== 'blot') {
      this.selected = i;
      this.host.sfx('select');
    }
  }

  private readInput(input: PressTracker): void {
    this.touch ||= input.isTouch();
    const at = input.pointerPosition();
    if (input.pointerJustPressed() || input.anyJustPressed([...BATTLE_KEYS])) {
      this.tipAge = TIP_LIFE;
    }
    // The window keeps its own coordinates on either page.
    const p = toWindow(this.tall, at);
    const over = cellAt(p.x, p.y);
    if (!input.isTouch()) {
      this.hover = over;
      this.relicTip = this.relicAt(at.x, at.y);
    }
    if (input.pointerJustPressed()) {
      this.usingKeys = false;
      this.relicTip = this.relicAt(at.x, at.y);
      this.speech = 0;
      const card = this.spellWidgets.find(w => inside(w, at));
      if (card) card.press();
      else if (over !== null) {
        this.drag = { from: over, x: p.x, y: p.y, at, held: 0 };
        this.hover = over;
        this.pressCell(over);
      } else if (this.busy()) {
        this.rush = 2.4;
      }
    }
    if (input.rightJustPressed()) {
      this.aiming = null;
      this.selected = null;
    }
    if (!input.pointerDown()) this.drag = null;
    else if (this.drag && !this.aiming) {
      this.drag.at = at;
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) {
        const from = this.drag.from;
        const dr = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
        const dc = dr ? 0 : Math.sign(dx);
        const r = rowOf(from) + dr;
        const c = colOf(from) + dc;
        this.drag = null;
        if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) this.trySwap(from, r * SIZE + c);
      }
    }

    for (const [code, dr, dc] of KEY_STEPS) {
      if (!input.justPressed(code)) continue;
      this.usingKeys = true;
      this.speech = 0;
      this.idle = 0;
      const r = Math.max(0, Math.min(SIZE - 1, rowOf(this.cursor) + dr));
      const c = Math.max(0, Math.min(SIZE - 1, colOf(this.cursor) + dc));
      const next = r * SIZE + c;
      if (this.selected === this.cursor && next !== this.cursor) {
        // With a gem held, a direction swaps it that way.
        this.trySwap(this.cursor, next);
      }
      this.cursor = next;
    }
    if (input.anyJustPressed(['Space', 'Enter'])) {
      this.usingKeys = true;
      this.pressCell(this.cursor);
    }
    if (input.anyJustPressed(['KeyX', 'Backspace'])) {
      this.aiming = null;
      this.selected = null;
    }
    for (let i = 0; i < 4; i++) {
      if (input.justPressed(`Digit${i + 1}`)) {
        this.usingKeys = true;
        this.pressSpell(i);
      }
    }
  }

  private relicAt(x: number, y: number): number | null {
    // The tall page has one place for all of them.
    if (this.tall) return this.state.relics.length && inside(tallRelicTap(this.tall.hero), { x, y }) ? 0 : null;
    const count = Math.min(this.state.relics.length, RELICS_SHOWN);
    for (let i = 0; i < count; i++) {
      if (Math.hypot(x - relicSpot(i).x, y - relicSpot(i).y) <= 18) return i;
    }
    return null;
  }

  update(dt: number, input: PressTracker): void {
    this.time += dt;
    this.readInput(input);
    if (this.drag) this.drag.held += dt;

    const rushed = dt * this.rush;
    this.enemyPose.hurt = Math.max(0, this.enemyPose.hurt - dt);
    this.enemyPose.attack = Math.max(0, this.enemyPose.attack - dt);
    this.heroPose.hurt = Math.max(0, this.heroPose.hurt - dt);
    this.heroPose.attack = Math.max(0, this.heroPose.attack - dt);
    this.speech = Math.max(0, this.speech - dt);
    if (this.notice && (this.notice.t -= dt) <= 0) this.notice = null;
    for (const side of ['player', 'enemy'] as const) {
      const s = this.shown[side];
      if (s.ghost > s.hp) s.ghost = Math.max(s.hp, s.ghost - dt * s.maxHp * 0.45);
      else s.ghost = s.hp;
    }
    this.fx.update(dt);

    const moving = this.board.update(rushed, () => this.host.sfx('land', 1, 0.6));
    this.play(rushed, moving);

    if (this.busy()) return;

    if (this.state.winner) {
      this.over += rushed;
      if (this.over > 0.35 && !this.finished) {
        this.finished = true;
        this.host.done();
      }
      return;
    }

    if (this.state.turn === 'enemy') {
      this.think(rushed);
      return;
    }

    if (this.buffered) {
      const { a, b, panes } = this.buffered;
      this.buffered = null;
      const cells = this.state.board.cells;
      // Only if those very panes are still there: never swap strangers.
      if (cells[a].id === panes[0] && cells[b].id === panes[1]) {
        this.trySwap(a, b);
        return;
      }
    }
    this.rush = 1;
    this.idle += dt;
    this.ageTip(dt);
    const wantsHint = this.teachStep === 0 || this.idle > 8;
    if (wantsHint && !this.hint && !this.aiming) {
      const best = rankMoves(this.state, 'player', { ...BOT_SKILLS.steady.judge, noise: 0, caution: 0 }, aiRng(this.state))[0];
      this.hint = best ? best.move : null;
    }
  }

  /** A lesson's time runs only while it is what the ribbon is saying. */
  private ageTip(dt: number): void {
    if (this.tipStep !== this.teachStep) {
      this.tipStep = this.teachStep;
      this.tipAge = 0;
    }
    const waiting = this.teachStep === 2 && !this.state.loadout.some(id => canCast(this.state, 'player', id));
    // Nor while the beast's greeting is still up where the lesson goes.
    if (!this.notice && !waiting && this.speech <= 0) this.tipAge += dt;
  }

  private think(dt: number): void {
    if (!this.thinking) {
      const action = chooseEnemyAction(this.state);
      const stops = action.kind === 'swap' ? [...action.considered.map(m => m[0]), action.b] : [];
      this.thinking = { t: 0, dur: action.kind === 'swap' ? 0.72 : 0.25, action, stops };
    }
    const thought = this.thinking;
    thought.t += dt;
    if (thought.t < thought.dur) return;
    this.thinking = null;
    const { action } = thought;
    const events = action.kind === 'swap' ? doSwap(this.state, action.a, action.b) : doCast(this.state, action.spellId, action.target);
    if (events) this.push(events);
  }

  /** Feeds queued events to the screen; instant ones all go at once. */
  private play(dt: number, moving: boolean): void {
    const current = this.current;
    if (current) {
      current.t += dt;
      const falling = current.ev.k === 'step' || current.ev.k === 'swap';
      if (falling ? moving : current.t < current.dur) return;
      this.current = null;
    }
    while (!this.current && this.queue.length) {
      const ev = this.queue.shift()!;
      const dur = this.start(ev);
      if (dur <= 0) continue;
      this.current = { ev, t: 0, dur };
      // What a clearance earns or costs shows as the glass breaks, not after.
      if (ev.k === 'step') {
        while (this.queue.length && AT_ONCE.has(this.queue[0].k)) this.start(this.queue.shift()!);
      }
    }
  }

  /** Shows one event and says how long to dwell on it. */
  private start(ev: BattleEvent): number {
    const { host, fx } = this;
    const spot = this.spots();
    const enemy = ENEMY_BY_ID[this.state.enemyId];
    const nameOf = (side: Side) => (side === 'player' ? 'You' : enemy.name);
    switch (ev.k) {
      case 'swap':
        this.board.swap(ev.a, ev.b);
        host.sfx('swap');
        return 0.13;
      case 'step': {
        this.board.step(ev.step);
        const rate = 1 + (ev.chain - 1) * 0.09;
        const sounded = new Set<GemType>();
        for (const match of ev.step.matches) {
          if (sounded.has(match.type) || match.type === 'blot') continue;
          sounded.add(match.type);
          host.sfx(match.type, rate);
        }
        if (ev.step.triggered.length) {
          host.sfx('shatter', rate);
          host.shake.add(0.3);
        }
        if (ev.step.created.length) host.sfx('pane', rate, 0.8);
        if (ev.chain >= 3) {
          host.sfx('choir', 1 + (ev.chain - 3) * 0.06, Math.min(1, 0.4 + ev.chain * 0.12));
          this.announce(`Cascade ×${ev.chain}`, '', 0.8);
          fx.gild(spot.middle.x, spot.middle.y, 8 + ev.chain * 4);
        }
        // Four or more at once: gilt ruled along the line, leaf off each pane.
        for (const match of ev.step.matches) {
          if (match.shape === 'three' || match.type === 'blot') continue;
          for (const i of match.cells) fx.gild(spot.cell(i).x, spot.cell(i).y, 4);
          if (match.shape === 'angle') continue;
          const a = spot.cell(Math.min(...match.cells));
          const b = spot.cell(Math.max(...match.cells));
          fx.paint(a.x, a.y, b.x, b.y, '#ffdf6b', 34 * fx.scale);
        }
        for (const { index, gem } of ev.step.cleared) {
          const { x, y } = spot.cell(index);
          fx.shatter(x, y, GEM_COLORS[gem.type].main);
          if (gem.type === 'skull') {
            const to = ev.side === 'player' ? spot.enemyBlow : spot.heroBlow;
            fx.stream(x, y, to.x, to.y, '#fff1c4');
          } else if (gem.type !== 'blot' && gem.type !== 'florin') {
            const to = ev.side === 'player' ? spot.mana(gem.type as Color) : spot.enemyMana;
            fx.stream(x, y, to.x, to.y, GEM_COLORS[gem.type].lit);
          } else if (gem.type === 'florin' && ev.side === 'player') {
            fx.stream(x, y, spot.purse.x, spot.purse.y, '#f0b429');
          }
        }
        return 1;
      }
      case 'transform':
        this.board.transform(ev.cells);
        host.sfx('pane');
        for (const { index } of ev.cells) fx.gild(spot.cell(index).x, spot.cell(index).y, 3);
        break;
      case 'reshuffle':
        this.board.reshuffle(ev.cells);
        host.sfx('page');
        this.announce('No moves: new glass', '', 1.2);
        break;
      case 'damage': {
        const s = this.shown[ev.side];
        s.hp = ev.hp;
        s.ward = ev.ward;
        const at = ev.side === 'enemy' ? spot.enemyHit : spot.heroHit;
        const through = ev.amount - ev.absorbed;
        if (ev.absorbed) fx.float(at.x, at.y - 30, `ward -${ev.absorbed}`, '#a8c8ff', 20);
        if (through > 0) {
          fx.float(at.x, at.y, `-${through}`, ev.source === 'venom' ? '#9be36a' : ev.source === 'scorch' ? '#ffb057' : ALARM, through >= 9 ? 30 : 23);
          fx.splat(at.x, at.y, ev.source === 'venom' ? '#3f8f3a' : '#7a1408', 6 + Math.min(10, through));
          const face = this.portrait(ev.side);
          if (ev.source === 'scorch') {
            fx.flood('fire', face.x, face.y, face.w, face.h);
          } else if (through >= 3) {
            // A stroke of the brush across the picture, longer the harder.
            const s = Math.min(1, 0.45 + through / 22);
            const cx = face.x + face.w / 2;
            const cy = face.y + face.h * 0.52;
            const color = ev.source === 'venom' ? '#3f8f3a' : '#d9301c';
            fx.paint(cx - face.w * 0.48 * s, cy - face.h * 0.34 * s, cx + face.w * 0.48 * s, cy + face.h * 0.3 * s, color, 30 * s);
          }
          if (ev.source === 'spell') {
            const from = this.portrait(ev.side === 'enemy' ? 'player' : 'enemy');
            for (let i = 0; i < 7; i++) {
              fx.stream(from.x + from.w / 2, from.y + from.h / 2, at.x, at.y, '#ffb547');
            }
          }
        }
        const big = through >= 9;
        host.shake.add(Math.min(0.75, 0.15 + through * 0.035));
        if (big) host.hitStop.trigger(0.07);
        if (ev.side === 'enemy') {
          this.enemyPose.hurt = big ? 0.6 : 0.38;
          this.heroPose.attack = 0.3;
          host.sfx('hit', big ? 0.8 : 1);
        } else {
          this.heroPose.hurt = big ? 0.6 : 0.38;
          if (ev.source === 'skull' || ev.source === 'spell') this.enemyPose.attack = 0.4;
          host.sfx('hurt', big ? 0.85 : 1);
        }
        return 0;
      }
      case 'heal': {
        this.shown[ev.side].hp = ev.hp;
        const to = ev.side === 'enemy' ? spot.heal : spot.heroHeal;
        fx.float(to.x, to.y, `+${ev.amount}`, '#8ff0a8', 22);
        host.sfx('heal');
        return 0;
      }
      case 'ward': {
        this.shown[ev.side].ward = ev.ward;
        const to = ev.side === 'enemy' ? spot.ward : spot.heroWard;
        fx.float(to.x, to.y, `ward +${ev.amount}`, '#a8c8ff', 20);
        host.sfx('ward');
        return 0;
      }
      case 'mana':
        this.shown[ev.side].mana[ev.color] = ev.value;
        return 0;
      case 'florin':
        this.florins += ev.amount;
        host.sfx('coin');
        return 0;
      case 'status':
        this.shown[ev.side].status[ev.status] = ev.value;
        return 0;
      case 'spell': {
        const spell = SPELLS[ev.spellId];
        host.sfx('cast');
        this.announce(`${nameOf(ev.side)} ${ev.side === 'player' ? 'cast' : 'casts'} ${spell.name}`, spell.text, 1.4, ev.side === 'enemy');
        (ev.side === 'player' ? this.heroPose : this.enemyPose).attack = 0.45;
        this.flood(ev.spellId);
        return ev.side === 'player' ? 0.24 : 0.65;
      }
      case 'charge':
        host.sfx('charge');
        this.announce(`${SPELLS[ev.spellId].name} is coming!`, `Deal ${ev.need} harm to stop it.`, 2.2, true);
        this.enemyPose.attack = 0.8;
        break;
      case 'chargeHit':
        return 0;
      case 'interrupt':
        host.sfx('interrupt');
        host.shake.add(0.7);
        host.hitStop.trigger(0.12);
        fx.gild(spot.bind.x, spot.bind.y, 30);
        this.enemyPose.hurt = 0.8;
        this.announce('Interrupted!', `${SPELLS[ev.spellId].name} is broken.`, 1.4);
        break;
      case 'release':
        host.sfx('cast', 0.7);
        this.enemyPose.attack = 0.55;
        host.shake.add(0.5);
        this.flood(ev.spellId);
        this.announce(`${SPELLS[ev.spellId].name}!`, SPELLS[ev.spellId].text, 1.5, true);
        break;
      case 'extra':
        host.sfx('extra');
        this.announce(ev.side === 'player' ? 'Another turn!' : `${enemy.name} moves again`, '', 0.9, ev.side === 'enemy');
        break;
      case 'turn':
        this.turnShown = ev.side;
        break;
      case 'dazed':
        this.announce(`${nameOf(ev.side)} ${ev.side === 'player' ? 'sleep' : 'sleeps'} through a turn`, '', 1.1);
        break;
      case 'enrage':
        host.sfx('charge', 1.4);
        this.announce(`${enemy.name} is enraged`, 'Its skulls strike harder.', 1.6, true);
        break;
      case 'phoenix':
        this.shown.player.hp = ev.hp;
        host.sfx('heal', 0.6);
        fx.gild(spot.rise.x, spot.rise.y, 40);
        this.announce('Phoenix Gall', 'You rise from the ash.', 1.6);
        break;
      case 'win':
        if (ev.side === 'player') {
          host.sfx('victory');
          fx.gild(spot.bind.x, spot.bind.y, 50);
          fx.splat(spot.ink.x, spot.ink.y, '#131f47', 18);
          const face = this.portrait('enemy');
          fx.seal(face.x + face.w / 2, face.y + face.h * 0.55, Math.min(face.w, face.h) * 0.3);
          fx.rain(800);
          this.announce(`${enemy.name} is bound!`, '', 2.5);
        } else {
          host.sfx('defeat');
          const r = this.windowRect();
          fx.flood('ink', r.x, r.y, r.w, r.h);
          this.announce('Your candle gutters out', '', 2.5, true);
        }
        break;
    }
    return HEAVY_EVENTS[ev.k] ?? 0;
  }

  private ribbonText(): { title: string; detail: string; warn: boolean } {
    if (this.notice) return this.notice;
    const enemy = ENEMY_BY_ID[this.state.enemyId];
    const touch = this.touch;
    if (this.aiming) {
      const spell = SPELLS[this.aiming];
      const what = spell.target === 'row' ? 'a row' : spell.target === 'column' ? 'a column' : 'a gem';
      return { title: `${spell.name}: pick ${what}`, detail: touch ? 'Tap its card to cancel.' : 'Press X to cancel.', warn: false };
    }
    if (this.turnShown === 'enemy') return { title: `${enemy.name} thinks…`, detail: '', warn: true };
    const tip = this.tipAge < TIP_LIFE;
    if (tip && this.teachStep === 0) return { title: 'Swap gems to line up three', detail: touch ? 'Tap two, or drag.' : 'Click two, or drag.', warn: false };
    if (tip && this.teachStep === 1) return { title: 'Skulls hurt. Colours feed spells.', detail: 'Four in a line: move again.', warn: false };
    if (tip && this.teachStep === 2 && this.state.loadout.some(id => canCast(this.state, 'player', id))) {
      return { title: 'A spell is ready!', detail: touch ? 'Tap its card below.' : 'Press its number.', warn: false };
    }
    if (this.state.charge) {
      const c = this.state.charge;
      return { title: 'Your turn: strike now!', detail: `${c.need - c.broken} more harm stops it.`, warn: true };
    }
    const first = tip && this.context.firstWin && this.state.round === 1;
    return { title: 'Your turn', detail: first ? 'Coins are paid when you win.' : '', warn: false };
  }

  private marker(c: Ctx, i: number, color: string, width: number, inset: number): void {
    const x = cellX(i) - CELL / 2 + inset;
    const y = cellY(i) - CELL / 2 + inset;
    c.strokeStyle = INK;
    c.lineWidth = width + 2.5;
    roundRectPath(c, x, y, CELL - inset * 2, CELL - inset * 2, 8);
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  private targetCells(spellId: string, at: number): number[] {
    const spell = SPELLS[spellId];
    if (spell.target === 'row') return Array.from({ length: SIZE }, (_, k) => rowOf(at) * SIZE + k);
    if (spell.target === 'column') return Array.from({ length: SIZE }, (_, k) => k * SIZE + colOf(at));
    if (spellId === 'stain') return [at, ...besides(at)];
    if (spellId === 'kiln-kiss') return block3(at);
    const type = this.board.gemAt(at).type;
    return Array.from({ length: SIZE * SIZE }, (_, k) => k).filter(k => this.board.gemAt(k).type === type);
  }

  /** Both panes of a suggested swap, joined by a two-headed arrow. */
  private drawHint(c: Ctx, [a, b]: [number, number], pulse: number): void {
    for (const i of [a, b]) {
      c.fillStyle = `rgba(255,236,160,${0.14 + pulse * 0.2})`;
      c.fillRect(cellX(i) - CELL / 2 + 2, cellY(i) - CELL / 2 + 2, CELL - 4, CELL - 4);
      this.marker(c, i, '#fff1b0', 3.5, 2 + pulse * 2);
    }
    const ax = cellX(a);
    const ay = cellY(a);
    const ux = (cellX(b) - ax) / CELL;
    const uy = (cellY(b) - ay) / CELL;
    const mx = ax + ux * CELL * 0.5;
    const my = ay + uy * CELL * 0.5;
    const reach = 15 + pulse * 3;
    c.beginPath();
    for (const dir of [1, -1]) {
      const tx = mx + ux * reach * dir;
      const ty = my + uy * reach * dir;
      c.moveTo(mx, my);
      c.lineTo(tx, ty);
      c.moveTo(tx - (ux * 7 - uy * 7) * dir, ty - (uy * 7 + ux * 7) * dir);
      c.lineTo(tx, ty);
      c.lineTo(tx - (ux * 7 + uy * 7) * dir, ty - (uy * 7 - ux * 7) * dir);
    }
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.stroke();
  }

  private overlays(c: Ctx): void {
    const calm = getPlayerSettings().reducedMotion;
    const pulse = calm ? 0.5 : blink((Math.sin(this.time * 7) + 1) / 2, 0.5);
    if (this.aiming) {
      const at = this.usingKeys ? this.cursor : (this.hover ?? this.cursor);
      for (const i of this.targetCells(this.aiming, at)) {
        c.fillStyle = `rgba(255,214,90,${0.3 + pulse * 0.2})`;
        c.fillRect(cellX(i) - CELL / 2 + 2, cellY(i) - CELL / 2 + 2, CELL - 4, CELL - 4);
        this.marker(c, i, '#ffd75a', 2, 2);
      }
      this.marker(c, at, VERMILION, 3, 2);
    }
    if (this.hint && this.canAct() && !this.aiming && this.selected === null) this.drawHint(c, this.hint, pulse);
    if (this.selected !== null) {
      this.marker(c, this.selected, GOLD_LIGHT, 3.5, 2);
      const r = rowOf(this.selected);
      const col = colOf(this.selected);
      c.fillStyle = GOLD_LIGHT;
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        if (r + dr < 0 || r + dr >= SIZE || col + dc < 0 || col + dc >= SIZE) continue;
        c.beginPath();
        c.arc(cellX(this.selected) + dc * CELL * 0.56, cellY(this.selected) + dr * CELL * 0.56, 3.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (this.usingKeys && !this.aiming) this.marker(c, this.cursor, '#ffffff', 2, 0);
    if (this.thinking && this.thinking.stops.length) {
      const { stops, t, dur } = this.thinking;
      const span = (t / dur) * (stops.length - 0.001);
      const k = Math.min(stops.length - 1, Math.floor(span));
      const from = stops[Math.max(0, k - 1)];
      const to = stops[k];
      const e = Math.min(1, (span - k) * 2.4);
      const x = cellX(from) + (cellX(to) - cellX(from)) * e;
      const y = cellY(from) + (cellY(to) - cellY(from)) * e;
      c.strokeStyle = INK;
      c.lineWidth = 6;
      c.beginPath();
      c.arc(x, y, 23, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = '#ff6a4a';
      c.lineWidth = 3;
      c.stroke();
      // The beast's quill, hovering over its choice.
      c.fillStyle = '#f6eed5';
      c.beginPath();
      c.moveTo(x + 4, y - 4);
      c.quadraticCurveTo(x + 8, y - 30, x + 30, y - 38);
      c.quadraticCurveTo(x + 30, y - 16, x + 4, y - 4);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 24, y - 32);
      c.stroke();
    }
  }

  private pose(p: { hurt: number; attack: number }, toward: number, breathe: number): { mood: Mood; dx: number; scaleY: number } {
    const { reducedMotion: calm, screenShake } = getPlayerSettings();
    const shake = calm || p.hurt <= 0 ? 0 : Math.sin(p.hurt * 70) * 7 * Math.min(1, p.hurt * 2) * screenShake;
    const lunge = calm || p.attack <= 0 ? 0 : Math.sin((Math.min(1, p.attack / 0.45)) * Math.PI) * 16 * toward;
    return {
      mood: p.hurt > 0 ? 'hurt' : p.attack > 0 ? 'attack' : 'calm',
      dx: shake + lunge,
      scaleY: calm ? 1 : 1 + Math.sin(this.time * 2.1 + breathe) * 0.012,
    };
  }

  /**
   * Whose move it is, at a glance: gilt round the leaf of whoever is moving
   * (red for the beast) and dusk over the picture that waits.
   */
  private drawTurn(c: Ctx): void {
    if (this.state.winner) return;
    const mine = this.turnShown === 'player';
    const leaf = this.tall ? (mine ? this.tall.hero : this.tall.enemy) : mine ? LEFT : RIGHT;
    const waiting = this.portrait(mine ? 'enemy' : 'player');
    c.globalAlpha = 0.28;
    c.fillStyle = LAPIS_DEEP;
    c.fillRect(waiting.x + 6, waiting.y + 6, waiting.w - 12, waiting.h - 12);
    c.globalAlpha = 1;
    const breathe = getPlayerSettings().reducedMotion ? 0 : Math.sin(this.time * 3.4);
    const ink = mine ? '#f2b01e' : '#e0341c';
    // Hugging the leaf's edge, so it covers nothing written on it.
    for (const [color, width] of [
      [INK, 9],
      [ink, 5.5 + breathe],
      ['#fff3c0', 1.5],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.strokeRect(leaf.x + 1, leaf.y + 1, leaf.w - 2, leaf.h - 2);
    }
    const words = mine ? 'YOUR TURN' : 'ITS TURN';
    const color = mine ? INK : '#fff6e0';
    if (!this.tall) {
      // A banner in the leaf's own band, notched at both ends: nothing moves for it.
      const { y, h } = TURN_BAND;
      const x = leaf.x + 6;
      const w = leaf.w - 12;
      for (const [fill, pad] of [[INK, 0], [ink, 2.5]] as const) {
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(x + pad, y + pad);
        c.lineTo(x + w - pad, y + pad);
        c.lineTo(x + w - 7 - pad, y + h / 2);
        c.lineTo(x + w - pad, y + h - pad);
        c.lineTo(x + pad, y + h - pad);
        c.lineTo(x + 7 + pad, y + h / 2);
        c.fill();
      }
      text(c, words, x + w / 2, y + h - 4, { weight: 800, color, align: 'center', maxWidth: w - 26 });
      return;
    }
    const face = this.portrait(mine ? 'player' : 'enemy');
    if (face.w >= 140) {
      c.fillStyle = INK;
      c.fillRect(face.x, face.y, face.w, 40);
      c.fillStyle = ink;
      c.fillRect(face.x + 3, face.y + 3, face.w - 6, 34);
      text(c, words, face.x + face.w / 2, face.y + 30, { weight: 800, color, align: 'center', maxWidth: face.w - 10 });
    }
  }

  /** `over`: the run has ended, so there is no turn left to prompt. */
  draw(c: Ctx, over = false): void {
    const s = this.state;
    const hero = this.pose(this.heroPose, 1, 1.7);
    const mine: HeroPanel = {
      classId: s.classId,
      shown: this.shown.player,
      cap: manaCap(s, 'player'),
      florins: this.florins,
      candles: this.candlesShown,
      relics: s.relics,
      mood: hero.mood,
      pose: hero,
      time: this.time,
    };
    const beast = this.pose(this.enemyPose, -1, 0);
    if (s.winner === 'player' && !this.busy()) this.fade = 1;
    else if (this.current?.ev.k === 'win' && this.current.ev.side === 'player') this.fade = Math.min(1, this.current.t / this.current.dur);
    const theirs: EnemyPanel = {
      enemyId: s.enemyId,
      shown: this.shown.enemy,
      elite: this.context.elite,
      mood: this.fade > 0 ? 'hurt' : s.charge && beast.mood === 'calm' ? 'attack' : beast.mood,
      pose: beast,
      time: this.time,
      charge: s.charge,
      fade: this.fade,
      speech: this.speech > 0 ? ENEMY_BY_ID[s.enemyId].taunt : null,
    };
    const tall = this.tall;
    if (tall) {
      tallHero(c, tall.hero, mine);
      const told = tallEnemy(c, tall.enemy, theirs);
      if (!over) this.drawTurn(c);
      this.drawStrip(c, tall, theirs, over, told);
      c.save();
      c.translate(tall.dx, tall.dy);
      c.scale(tall.scale, tall.scale);
      this.board.draw(c, this.time, TALL_GILT);
      this.overlays(c);
      c.restore();
    } else {
      heroPanel(c, mine, s.enemyId);
      enemyPanel(c, theirs);
      if (!over) this.drawTurn(c);
      this.board.draw(c, this.time);
      this.overlays(c);
      if (!over) {
        const banner = this.ribbonText();
        ribbon(c, banner.title, banner.detail, banner.warn);
      }
    }
    for (const w of this.spellWidgets) w.draw(c, false);
    this.fx.draw(c);
    if (tall) this.drawHeld(c);
    if (this.relicTip !== null) {
      // The last spot may be "+N": it stands for every relic it hides.
      const hidden = s.relics.length > RELICS_SHOWN && this.relicTip === RELICS_SHOWN - 1;
      const ids = hidden ? s.relics.slice(this.relicTip) : [s.relics[this.relicTip]];
      if (!tall) relicNote(c, ids, 40, relicSpot(this.relicTip).y - 24, 320, true);
      else relicNote(c, s.relics, s.relics.length > 6 ? 20 : 210, tall.strip.y, 380, false, tall.height);
    }
  }

  /**
   * The tall page's band: what needs saying now, and otherwise whose turn it is,
   * or what the beast will do next where its card had no room for all of it.
   */
  private drawStrip(c: Ctx, tall: TallDuel, theirs: EnemyPanel, over: boolean, told: boolean): void {
    const words = this.ribbonText();
    const urgent = !over && (this.notice || this.aiming || this.turnShown === 'enemy');
    // The charge card already says what to do about a charge. A lesson gives
    // way to the beast's next move after a few seconds or the first press.
    const prompt = !over && !this.state.charge && words.detail;
    if (urgent) tallWords(c, tall.strip, words.title, words.detail, words.warn);
    else if (theirs.speech) tallSpeech(c, tall.strip, theirs.speech);
    // With the beast's card saying it all, the band says whose turn it is.
    else if (prompt || told) tallWords(c, tall.strip, words.title, words.detail, words.warn);
    else tallIntent(c, tall.strip, theirs);
  }

  /** The pane under a finger, lifted clear of it. */
  private drawHeld(c: Ctx): void {
    const drag = this.drag;
    if (!drag || !this.touch || this.aiming || drag.held < 0.12) return;
    const gem = this.board.gemAt(drag.from).type;
    const x = drag.at.x;
    const y = drag.at.y - TALL_CELL * 1.35;
    c.fillStyle = INK;
    c.beginPath();
    c.arc(x, y, TALL_CELL * 0.62, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = GOLD_LIGHT;
    c.lineWidth = 4;
    c.stroke();
    c.drawImage(gemSprite(gem).canvas, x - TALL_CELL / 2, y - TALL_CELL / 2, TALL_CELL, TALL_CELL);
  }
}

// ===== src/games/memory/MemoryMatchGame.ts =====
//
// Memory Match, by the Lamplit Parlour. Five tables, each bigger than the
// last (3x4, 4x4, 4x5, 5x6, 6x6), played in CLASSIC (no clock, bests by
// moves) or TIMED (a clock per table; running out ends the night).
//
// A run moves through phases, each advanced with dt in onUpdate:
//   mode   the mode card; waits for the player's choice
//   deal   cards fly in from the stack, one click each (rate-limited)
//   ready  a short "your turn" beat; ends on first input or READY_TIME
//   play   the table; PEEK / HINT are reveal sequences, never timeouts
//   clear  a table-clear beat, the cards fan away, then the next deal
//   finale the run-end beat (all five tables, or the clock ran out),
//          after which endGame() is called
//
// Cards keep their logical state (faceUp / matched) apart from temporary
// reveals (peeked), so a peek or hint can never undo a flip the player made.

import { BaseGame } from '@/games/shared/BaseGame';
import { dimScenery } from '@/games/shared/fx/comfort';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { OwnedBests } from '@/games/shared/save/ownedBests';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import {
  bottomBand,
  Box,
  Card,
  cardAt,
  computeLayout,
  faceTarget,
  GridLayout,
  isTall,
  makeCard,
  placeCard,
  sideWells,
  topBand,
} from './entities/Card';
import {
  Bests,
  loadBests,
  loadLastMode,
  saveBests,
  saveLastMode,
} from './systems/bests';
import { CardArt } from './systems/CardArt';
import { CardRenderer, TableView } from './systems/CardRenderer';
import { Effects } from './systems/Effects';
import { HudRenderer, HudState, Placard, Rect } from './systems/HudRenderer';
import { ICONS } from './systems/icons';
import {
  CLEAR_TIME,
  clockText,
  DEAL_FLIGHT,
  dealStagger,
  fastestUnder30,
  FINALE_TIME,
  FLIP_TIME,
  GHOST_TIME,
  HINT_COOLDOWN,
  HINT_COST,
  HINT_HOLD,
  matchPoints,
  MISMATCH_HOLD,
  Mode,
  parBonus,
  PEEK_COST,
  PEEK_HOLD,
  perfectCount,
  POP_TIME,
  PULSE_TIME,
  READY_TIME,
  SHAKE_TIME,
  TableResult,
  TABLES,
  tablesUnder30,
  timeBonus,
} from './systems/rules';
import {
  Dressing,
  NO_DRESSING,
  Rung,
  TableRenderer,
  SHALLOW_TRAY,
} from './systems/TableRenderer';
import { Tray, traySlots } from './systems/Tray';
import { SFX } from './systems/sfx';
import { isSmallScreen, isTouchScreen } from './systems/device';

type Phase = 'mode' | 'deal' | 'ready' | 'play' | 'clear' | 'finale';

interface Compare {
  a: Card;
  b: Card;
  t: number;
  judged: boolean;
  match: boolean;
}

interface Reveal {
  kind: 'peek' | 'hint';
  cards: Card[];
  t: number;
  hold: number;
  released: boolean;
}

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const FLIP = ['Space', 'Enter'];
const KEYS = [...LEFT, ...RIGHT, ...UP, ...DOWN, ...FLIP, 'KeyP', 'KeyH'];

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class MemoryMatchGame extends BaseGame {
  manifest: GameManifest = {
    id: 'memory',
    title: 'Memory Match',
    thumbnail: '/games/memory/memory-thumb.svg',
    inputSchema: ['touch', 'keyboard'],
    assetBudgetKB: 60,
    tier: 0,
    description: 'Flip cards to find matching pairs.',
  };

  protected renderBaseHud = false;

  private phase: Phase = 'mode';
  private phaseT = 0;
  private mode: Mode = 'classic';
  private modeHover: Mode | null = null;
  /** The Start button must be let go before the mode card listens. */
  private modeArmed = false;
  /** A finger, not a mouse: touch wording from the first frame. */
  private touchScreen = false;
  private modeBestText = { classic: '', timed: '' };

  private tableIndex = 0;
  private layout: GridLayout | null = null;
  private cards: Card[] = [];
  private picks: Card[] = [];
  private compare: Compare | null = null;
  private reveal: Reveal | null = null;

  private peekUsed = false;
  private hintCooldown = 0;
  private streak = 0;
  private maxStreak = 0;
  private tableMoves = 0;
  private totalMoves = 0;
  private tableSeconds = 0;
  private timeLeft = 0;
  private matchesMade = 0;
  private results: TableResult[] = [];
  private finale: { reason: 'cleared' | 'time' } | null = null;
  private bests: Bests = { leastMoves: null, bestTime: null };
  private readonly bestStore = new OwnedBests('memory');

  private cursor = { row: 0, col: 0 };
  private cursorOn = false;
  private hovered: Card | null = null;
  private plateHover: 'peek' | 'hint' | null = null;
  private hintLine = '';
  private dealt = 0;
  private dealSoundGap = 0;
  private lastTick = -1;

  private tracker = new PressTracker();
  private fx = new Effects();
  private art = new CardArt();
  private table = new TableRenderer();
  private hud = new HudRenderer(800, 600);
  private cardRenderer = new CardRenderer(this.art);
  private tray = new Tray();
  /** What lies on the felt besides the cards; rebuilt when a table changes. */
  private dress: Dressing = NO_DRESSING;

  // ============================================================ lifecycle ==

  protected onInit(): void {
    this.touchScreen = isTouchScreen();
    this.hud.compact = isSmallScreen();
    this.fitSlips();
    this.hud.resize(this.canvas.width, this.canvas.height);
    // The end is sounded from onGameEnd, in the parlour's own voice.
    this.endGameSound = null;
    this.resetRun();
  }

  protected onRestart(): void {
    this.resetRun();
  }

  protected onResize(width: number, height: number): void {
    this.hud.resize(width, height);
    this.fitSlips();
    if (!this.layout) return;
    const def = TABLES[this.tableIndex];
    this.layout = this.layoutFor(def, width, height);
    for (const c of this.cards) placeCard(c, this.layout);
    this.dressTable();
  }

  /**
   * Lay out the felt for the table in play: the tray's places and, on a desk,
   * the ladder of the night's tables. On the mode card, fanned cards instead.
   */
  private dressTable(): void {
    const { width, height } = this.canvas;
    if (this.phase === 'mode' || !this.layout) {
      const box = this.hud.modeCardBox();
      // The landscape phone's card leaves no felt to spread cards on.
      const fan = this.hud.compact && !isTall(height) ? null : box;
      this.dress = {
        key: `mode:${fan ? `${box.x},${box.y},${box.w},${box.h}` : ''}`,
        slots: [],
        wells: null,
        fan,
      };
      return;
    }
    const def = TABLES[this.tableIndex];
    const wells = sideWells(width, height, this.hud.compact);
    // Upright the tray is a well of its own, its places under its name; a
    // shallow one, on a short phone, sets them beside the name instead, so
    // the little cards keep the well's whole depth.
    const trayWell = wells ? null : (this.layout.tray ?? null);
    const area: Box | undefined =
      wells?.tray ??
      (trayWell
        ? trayWell.h < SHALLOW_TRAY
          ? {
              x: trayWell.x + 190,
              y: trayWell.y + 8,
              w: trayWell.w - 206,
              h: trayWell.h - 16,
            }
          : {
              x: trayWell.x + 16,
              y: trayWell.y + 50,
              w: trayWell.w - 32,
              h: trayWell.h - 60,
            }
        : undefined);
    const slots = area ? traySlots(area, def.pairs, !wells) : [];
    const b = this.bests;
    const best =
      this.mode === 'classic'
        ? b.leastMoves !== null
          ? `best ${b.leastMoves}`
          : ''
        : b.bestTime !== null
          ? `best ${b.bestTime.toFixed(1)}s`
          : '';
    const rungs: Rung[] = TABLES.map((t, i) => {
      const r = this.results[i];
      return r
        ? {
            def: t,
            state: 'done',
            note: `${r.moves} moves`,
            atPar: r.atPar,
          }
        : {
            def: t,
            state: i === this.tableIndex ? 'now' : 'ahead',
            note: i === this.tableIndex ? best : '',
            atPar: false,
          };
    });
    this.dress = {
      key: `${this.tableIndex}|${def.pairs}|${rungs.map(r => r.state[0] + r.note).join(',')}|${area ? `${area.x},${area.y},${area.h}` : ''}`,
      slots,
      wells: wells ? { ...wells, rungs } : null,
      trayWell,
      fan: null,
    };
  }

  private band(): number {
    return bottomBand(this.hud.compact, this.canvas.height);
  }

  /** Score slips large enough to read, however small the canvas is shown. */
  private fitSlips(): void {
    this.fx.slipScale = isTall(this.canvas.height)
      ? 2.8
      : this.hud.compact
        ? 1.9
        : 1;
  }

  private layoutFor(
    def: { rows: number; cols: number },
    width = this.canvas.width,
    height = this.canvas.height
  ): GridLayout {
    return computeLayout(
      def.rows,
      def.cols,
      width,
      height,
      bottomBand(this.hud.compact, height)
    );
  }

  /** Everything back to the mode card: timers, systems, entities. */
  private resetRun(): void {
    this.phase = 'mode';
    this.phaseT = 0;
    this.mode = loadLastMode();
    this.modeHover = null;
    this.modeArmed = false;
    this.modeBestText = this.modeBests();
    this.tableIndex = 0;
    const first = TABLES[0];
    this.layout = this.layoutFor(first);
    this.cards = [];
    this.picks = [];
    this.compare = null;
    this.reveal = null;
    this.peekUsed = false;
    this.hintCooldown = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.tableMoves = 0;
    this.totalMoves = 0;
    this.tableSeconds = 0;
    this.timeLeft = first.clock;
    this.matchesMade = 0;
    this.results = [];
    this.finale = null;
    this.bests = loadBests(this.bestStore, first.rows, first.cols, this.mode);
    this.cursor = { row: 0, col: 0 };
    this.cursorOn = false;
    this.hovered = null;
    this.plateHover = null;
    this.hintLine = 'Choose how to play.';
    this.dealt = 0;
    this.dealSoundGap = 0;
    this.lastTick = -1;
    this.score = 0;
    this.pickups = 0;
    this.extendedGameData = null;
    this.endGameOutcome = 'died';
    this.fx.clear();
    this.tray.clear();
    this.tracker.reset();
    this.dressTable();
  }

  protected onGameEnd(finalScore: GameScore): void {
    void finalScore;
    this.buildStats();
    // Leaving the cabinet (destroy) is not a defeat: no sting.
    if (this.endGameOutcome !== 'abandoned') {
      this.sound(this.finale?.reason === 'cleared' ? 'fanfare' : 'over');
    }
    const track = this.services?.analytics?.trackGameSpecificStat?.bind(
      this.services.analytics
    );
    if (!track) return;
    track('memory', 'matches_made', this.matchesMade);
    track('memory', 'levels_completed', this.results.length);
    track('memory', 'perfect_levels', perfectCount(this.results));
    const fast = fastestUnder30(this.results);
    if (fast > 0) track('memory', 'fast_completion', fast);
  }

  /** Per-table stats for achievements; the key names predate the ladder. */
  private buildStats(): void {
    const cleared = this.results.reduce((s, r) => s + r.seconds, 0);
    const unfinished =
      this.results.length < this.tableIndex + 1 ? this.tableSeconds : 0;
    this.extendedGameData = {
      matches_made: this.matchesMade,
      levels_completed: this.results.length,
      perfect_levels: perfectCount(this.results),
      fast_completion: fastestUnder30(this.results),
      total_moves: this.totalMoves,
      completion_time: Math.round((cleared + unfinished) * 100) / 100,
      max_streak: this.maxStreak,
      fast_tables: tablesUnder30(this.results),
    };
  }

  getClockMs(): number {
    const finished = this.results.reduce(
      (sum, table) => sum + table.seconds,
      0
    );
    const current =
      this.results.length <= this.tableIndex ? this.tableSeconds : 0;
    return Math.round((finished + current) * 1000);
  }

  // =============================================================== update ==

  protected runPhase(): RunPhase {
    if (this.phase === 'finale') return 'decided';
    return this.phase === 'play' || this.phase === 'clear' ? 'play' : 'menu';
  }

  protected onUpdate(dt: number): void {
    this.tracker.update(this.services.input, KEYS, dt);
    this.phaseT += dt;
    switch (this.phase) {
      case 'mode':
        this.updateMode();
        break;
      case 'deal':
        this.updateDeal(dt);
        break;
      case 'ready':
        this.updateReady();
        break;
      case 'play':
        this.updatePlay(dt);
        break;
      case 'clear':
        this.updateClear();
        break;
      case 'finale':
        this.updateFinale();
        break;
    }
    this.updateHover();
    this.animateCards(dt);
    this.fx.update(dt);
    // A won pair's card arriving in the tray: one soft tuck each, but never
    // over the chord of a cleared table or the close of the night.
    const tucked = this.tray.update(dt) > 0;
    if (tucked && this.phase === 'play' && this.dress.slots.length > 0) {
      this.sound('tuck');
    }
  }

  private updateMode(): void {
    const t = this.tracker;
    const was = this.mode;
    if (t.anyJustPressed(LEFT) || t.anyJustPressed(UP)) this.mode = 'classic';
    if (t.anyJustPressed(RIGHT) || t.anyJustPressed(DOWN)) this.mode = 'timed';
    if (this.mode !== was) {
      const first = TABLES[0];
      this.bests = loadBests(this.bestStore, first.rows, first.cols, this.mode);
    }
    // The shell's Start button answers Enter on key-down, so the key can
    // still be held on this card's first frame. Only a press or tap made
    // after everything has been let go counts.
    const armed = this.modeArmed;
    if (!t.pointerDown() && !FLIP.some(k => t.isDown(k))) this.modeArmed = true;
    if (!armed) return;
    if (t.anyJustPressed(FLIP)) {
      this.beginRun(this.mode, true);
      return;
    }
    if (t.pointerJustReleased()) {
      const up = this.ticketAt(t.pointerPosition());
      if (up && up === this.ticketAt(t.pointerDownPosition()))
        this.beginRun(up, false);
    }
  }

  private beginRun(mode: Mode, keyboard: boolean): void {
    this.mode = mode;
    saveLastMode(mode);
    this.cursorOn = keyboard;
    this.startTable(0);
  }

  private startTable(index: number): void {
    const def = TABLES[index];
    this.tableIndex = index;
    this.layout = this.layoutFor(def);

    const icons = shuffle(ICONS.map((_, i) => i)).slice(0, def.pairs);
    const deck = shuffle([...icons, ...icons]);
    const stagger = dealStagger(deck.length);
    this.cards = deck.map((value, i) => {
      const c = makeCard(i, Math.floor(i / def.cols), i % def.cols, value);
      placeCard(c, this.layout as GridLayout);
      c.dealDelay = i * stagger;
      return c;
    });
    this.art.prepare(icons, index, this.layout.cardW, this.layout.cardH);

    this.picks = [];
    this.compare = null;
    this.reveal = null;
    this.peekUsed = false;
    this.hintCooldown = 0;
    this.tableMoves = 0;
    this.tableSeconds = 0;
    this.timeLeft = def.clock;
    this.lastTick = -1;
    this.bests = loadBests(this.bestStore, def.rows, def.cols, this.mode);
    this.cursor = {
      row: Math.min(this.cursor.row, def.rows - 1),
      col: Math.min(this.cursor.col, def.cols - 1),
    };
    this.hovered = null;
    this.dealt = 0;
    this.dealSoundGap = 0;
    this.fx.clear();
    this.tray.clear();
    this.hintLine = 'Dealing the cards.';
    this.setPhase('deal');
    this.dressTable();
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseT = 0;
  }

  private updateDeal(dt: number): void {
    let left = 0;
    let settled = true;
    for (const c of this.cards) {
      c.deal = clamp01((this.phaseT - c.dealDelay) / DEAL_FLIGHT);
      if (this.phaseT >= c.dealDelay) left++;
      if (c.deal < 1) settled = false;
    }
    this.dealSoundGap -= dt;
    if (left > this.dealt) {
      this.dealt = left;
      if (this.dealSoundGap <= 0) {
        this.sound('deal');
        this.dealSoundGap = 0.07;
      }
    }
    if (settled) {
      this.hintLine =
        this.mode === 'timed'
          ? 'Your turn. The sand is running.'
          : 'Your turn. Turn any two cards.';
      this.setPhase('ready');
    }
  }

  private updateReady(): void {
    const t = this.tracker;
    const input = t.pointerJustReleased() || KEYS.some(k => t.justPressed(k));
    if (this.phaseT >= READY_TIME || input) {
      this.setPhase('play');
      if (input) this.handlePlayInput();
    }
  }

  private updatePlay(dt: number): void {
    const cmp = this.compare;
    if (cmp) {
      cmp.t += dt;
      if (!cmp.judged && cmp.t >= FLIP_TIME) {
        this.judge(cmp);
      } else if (
        cmp.judged &&
        !cmp.match &&
        cmp.t >= FLIP_TIME + MISMATCH_HOLD
      ) {
        cmp.a.faceUp = false;
        cmp.b.faceUp = false;
        this.picks = [];
        this.compare = null;
      }
    }
    if (this.phase !== 'play') return;

    const rv = this.reveal;
    if (rv) {
      rv.t += dt;
      if (!rv.released && rv.t >= FLIP_TIME + rv.hold) {
        for (const c of rv.cards) c.peeked = false;
        rv.released = true;
      }
      // Input stays closed until the cards are back down, so a click can
      // never land on a card that is still turning over.
      if (rv.released && rv.t >= FLIP_TIME * 2 + rv.hold) this.reveal = null;
    }

    this.tableSeconds += dt;
    this.hintCooldown = Math.max(0, this.hintCooldown - dt);
    if (this.mode === 'timed') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      const whole = Math.ceil(this.timeLeft);
      if (whole <= 5 && whole > 0 && whole !== this.lastTick) {
        this.lastTick = whole;
        this.sound('tick');
      }
      if (this.timeLeft <= 0) {
        this.startFinale('time');
        return;
      }
    }
    this.handlePlayInput();
  }

  private updateClear(): void {
    const n = this.cards.length;
    this.cards.forEach((c, i) => {
      const start = 0.5 + (i / n) * 0.45;
      c.leave = clamp01((this.phaseT - start) / 0.45);
    });
    if (this.phaseT >= CLEAR_TIME) this.startTable(this.tableIndex + 1);
  }

  private updateFinale(): void {
    if (this.finale?.reason === 'time') {
      // Show what was left on the table, in a wave.
      let i = 0;
      for (const c of this.cards) {
        if (c.matched) continue;
        if (this.phaseT >= 0.3 + i * 0.025) c.peeked = true;
        i++;
      }
    }
    if (this.phaseT >= FINALE_TIME) {
      this.buildStats();
      if (this.finale?.reason === 'cleared') {
        // A won run is not reported as a death.
        this.endGameOutcome = 'completed';
      }
      this.endGame();
    }
  }

  private sound(name: keyof typeof SFX, rate = 1): void {
    this.services?.audio?.playSfx?.(
      SFX[name],
      rate === 1 ? undefined : { rate }
    );
  }

  // ================================================================ input ==

  private isLocked(): boolean {
    return this.compare !== null || this.reveal !== null;
  }

  private handlePlayInput(): void {
    const t = this.tracker;
    const def = TABLES[this.tableIndex];
    const dx =
      (t.anyJustPressed(RIGHT) ? 1 : 0) - (t.anyJustPressed(LEFT) ? 1 : 0);
    const dy =
      (t.anyJustPressed(DOWN) ? 1 : 0) - (t.anyJustPressed(UP) ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      if (this.cursorOn) {
        this.cursor.col = Math.max(
          0,
          Math.min(def.cols - 1, this.cursor.col + dx)
        );
        this.cursor.row = Math.max(
          0,
          Math.min(def.rows - 1, this.cursor.row + dy)
        );
      }
      this.cursorOn = true;
    }
    if (t.anyJustPressed(FLIP)) {
      if (this.cursorOn) this.pick(this.cursorCard());
      this.cursorOn = true;
    }
    if (t.justPressed('KeyP')) this.usePeek();
    if (t.justPressed('KeyH')) this.useHint();

    if (t.pointerJustReleased()) {
      const up = t.pointerPosition();
      const down = t.pointerDownPosition();
      const plate = this.plateAt(up);
      if (plate && plate === this.plateAt(down)) {
        if (plate === 'peek') this.usePeek();
        else this.useHint();
        return;
      }
      // A card turns on RELEASE, and only if the press began on it too, so
      // a drag across the table never turns anything.
      const card = cardAt(this.cards, up.x, up.y);
      if (card && card === cardAt(this.cards, down.x, down.y)) {
        this.cursorOn = false;
        this.cursor = { row: card.row, col: card.col };
        this.pick(card);
      }
    }
  }

  private cursorCard(): Card | null {
    const cols = TABLES[this.tableIndex].cols;
    return this.cards[this.cursor.row * cols + this.cursor.col] ?? null;
  }

  private pick(card: Card | null): boolean {
    if (!card || this.phase !== 'play' || this.isLocked()) return false;
    if (card.matched || card.faceUp) return false;
    card.faceUp = true;
    if (card.seen) card.ghost = GHOST_TIME;
    card.seen = true;
    // The second card of a turn is pitched up: the question being asked.
    this.sound('flip', this.picks.length === 1 ? 1.16 : 1);
    this.picks.push(card);
    if (this.picks.length === 2) {
      this.tableMoves++;
      this.totalMoves++;
      const [a, b] = this.picks;
      this.compare = { a, b, t: 0, judged: false, match: a.value === b.value };
    } else {
      this.hintLine = 'And one more.';
    }
    return true;
  }

  private judge(cmp: Compare): void {
    cmp.judged = true;
    const { a, b } = cmp;
    if (!cmp.match) {
      // Reduce motion turns the shake down to nothing as well.
      const still = getPlayerSettings().screenShake === 0;
      for (const c of [a, b]) {
        c.shake = still ? 0 : SHAKE_TIME;
        c.miss = MISMATCH_HOLD;
      }
      this.streak = 0;
      this.sound('miss');
      this.hintLine = 'Not a pair. Remember them.';
      return;
    }

    for (const c of [a, b]) {
      c.matched = true;
      c.pop = POP_TIME;
      c.pulse = PULSE_TIME;
    }
    const points = matchPoints(this.streak);
    this.streak += 1;
    this.maxStreak = Math.max(this.maxStreak, this.streak);
    this.score += points;
    this.pickups += 1;
    this.matchesMade += 1;
    this.picks = [];
    this.compare = null;

    const ax = a.x + a.w / 2;
    const ay = a.y + a.h / 2;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const r0 = Math.max(a.w, a.h) * 0.5;
    this.fx.ring(ax, ay, r0);
    this.fx.ring(bx, by, r0);
    this.fx.sparksAt(ax, ay, 6);
    this.fx.sparksAt(bx, by, 6);
    this.fx.link(ax, ay, bx, by);
    // The prize: lamplight runs across both cards.
    this.fx.shimmer(a.x, a.y, a.w, a.h);
    this.fx.shimmer(b.x, b.y, b.w, b.h);
    this.tray.add(a.value, (ax + bx) / 2, (ay + by) / 2);
    const midX = (ax + bx) / 2;
    // Low enough that a slip never rises behind the top rail.
    const floor = Math.max(44, 28 + 14 * this.fx.slipScale);
    const midY = Math.max(
      topBand(this.canvas.height) + floor,
      Math.min(ay, by) - a.h * 0.35
    );
    this.fx.slip(
      midX,
      midY,
      `+${points}`,
      this.streak >= 2 ? `STREAK ${this.streak}` : ''
    );
    if (this.streak >= 3 && !getPlayerSettings().reducedMotion)
      this.fx.confetti(midX, midY, 18 + Math.min(4, this.streak - 3) * 4);
    if (this.streak >= 2) this.fx.flare(Math.min(1, this.streak / 5));
    // The bell climbs a whole tone for each pair in the streak.
    this.sound('match', Math.pow(2, Math.min(6, this.streak - 1) / 6));
    this.hintLine =
      this.streak >= 2 ? `A pair. ${this.streak} in a row.` : 'A pair.';

    if (this.cards.every(c => c.matched)) this.completeTable();
  }

  private usePeek(): boolean {
    if (this.phase !== 'play' || this.isLocked()) return false;
    if (this.peekUsed) {
      this.hintLine = 'Peek is spent on this table.';
      return false;
    }
    const hidden = this.cards.filter(c => !c.matched && !c.faceUp);
    if (hidden.length === 0) return false;
    this.peekUsed = true;
    const paid = Math.min(PEEK_COST, this.score);
    this.score -= paid;
    for (const c of hidden) {
      c.peeked = true;
      c.seen = true;
    }
    this.reveal = {
      kind: 'peek',
      cards: hidden,
      t: 0,
      hold: PEEK_HOLD,
      released: false,
    };
    this.sound('peek');
    this.hintLine = paid
      ? `Peek, for ${paid}. Take it all in.`
      : 'A free peek. Take it all in.';
    return true;
  }

  private useHint(): boolean {
    if (this.phase !== 'play' || this.isLocked()) return false;
    if (this.hintCooldown > 0) {
      this.hintLine = `Hint is ready in ${Math.ceil(this.hintCooldown)}s.`;
      return false;
    }
    let show: Card[] = [];
    if (this.picks.length === 1) {
      const held = this.picks[0];
      const partner = this.cards.find(
        c => c !== held && c.value === held.value && !c.matched
      );
      if (partner) show = [partner];
    } else {
      const byValue = new Map<number, Card[]>();
      for (const c of this.cards) {
        if (c.matched || c.faceUp) continue;
        byValue.set(c.value, [...(byValue.get(c.value) ?? []), c]);
      }
      const pairs = [...byValue.values()].filter(g => g.length === 2);
      if (pairs.length > 0)
        show = pairs[Math.floor(Math.random() * pairs.length)];
    }
    if (show.length === 0) return false;
    this.score = Math.max(0, this.score - HINT_COST);
    this.hintCooldown = HINT_COOLDOWN;
    for (const c of show) {
      c.peeked = true;
      c.seen = true;
    }
    this.reveal = {
      kind: 'hint',
      cards: show,
      t: 0,
      hold: HINT_HOLD,
      released: false,
    };
    this.sound('hint');
    this.hintLine =
      show.length === 1 ? 'There is its partner.' : 'There is a pair.';
    return true;
  }

  private completeTable(): void {
    const def = TABLES[this.tableIndex];
    const pb = parBonus(def.number, this.tableMoves, def.par);
    const tb = timeBonus(def.clock, this.tableSeconds);
    this.score += pb + tb;
    const saved = saveBests(
      this.bestStore,
      def.rows,
      def.cols,
      this.mode,
      this.tableMoves,
      this.tableSeconds
    );
    this.bests = saved.bests;
    this.results.push({
      table: def.number,
      moves: this.tableMoves,
      par: def.par,
      seconds: this.tableSeconds,
      atPar: this.tableMoves <= def.par,
      parBonus: pb,
      timeBonus: tb,
      newBest: saved.improved,
    });
    this.sound('clear');
    this.fx.flare(1);
    this.dressTable();
    if (this.tableIndex === TABLES.length - 1) {
      this.startFinale('cleared');
    } else {
      this.hintLine = 'Table cleared. On to the next.';
      this.setPhase('clear');
      this.liftSlipsOver(this.placard());
    }
  }

  /** The last pair's score must not end up under the results card. */
  private liftSlipsOver(card: Placard | null): void {
    // A slip is about 14 units tall from its anchor, more on a phone.
    if (card) {
      this.fx.liftSlips(this.hud.placardTop(card) - 18 * this.fx.slipScale);
    }
  }

  private startFinale(reason: 'cleared' | 'time'): void {
    this.finale = { reason };
    this.compare = null;
    this.reveal = null;
    this.picks = [];
    this.hovered = null;
    if (reason === 'time') {
      this.sound('timeUp');
      this.hintLine = 'The sand ran out.';
    } else {
      this.hintLine = 'Every table cleared.';
      const l = this.layout;
      if (l && !getPlayerSettings().reducedMotion) {
        for (const fx of [0.2, 0.5, 0.8]) {
          this.fx.confetti(
            l.originX + l.width * fx,
            l.originY + l.height * 0.3,
            22
          );
        }
      }
    }
    this.buildStats();
    this.setPhase('finale');
    this.liftSlipsOver(this.finalePlacard(1));
  }

  // ===================================================== hover & animation ==

  private ticketAt(p: { x: number; y: number }): Mode | null {
    const t = this.hud.modeTickets();
    if (inside(t.classic, p)) return 'classic';
    if (inside(t.timed, p)) return 'timed';
    return null;
  }

  private plateAt(p: { x: number; y: number }): 'peek' | 'hint' | null {
    const pl = this.hud.plates();
    if (inside(pl.peek, p, 4)) return 'peek';
    if (inside(pl.hint, p, 4)) return 'hint';
    return null;
  }

  private updateHover(): void {
    const touch = this.tracker.isTouch();
    const p = this.tracker.pointerPosition();
    this.modeHover = !touch && this.phase === 'mode' ? this.ticketAt(p) : null;
    this.plateHover = !touch && this.phase === 'play' ? this.plateAt(p) : null;
    const card =
      !touch && this.phase === 'play' && !this.isLocked()
        ? cardAt(this.cards, p.x, p.y)
        : null;
    this.hovered = card && !card.matched && !card.faceUp ? card : null;
  }

  private animateCards(dt: number): void {
    const step = dt / FLIP_TIME;
    const cursorCard =
      this.cursorOn && this.phase === 'play' ? this.cursorCard() : null;
    const k = Math.min(1, dt * 14);
    for (const c of this.cards) {
      const target = faceTarget(c) ? 1 : 0;
      c.shown =
        c.shown < target
          ? Math.min(target, c.shown + step)
          : Math.max(target, c.shown - step);
      const lifted =
        (c === this.hovered || c === cursorCard) && !c.matched && !c.faceUp;
      c.hover += ((lifted ? 1 : 0) - c.hover) * k;
      c.pop = Math.max(0, c.pop - dt);
      c.pulse = Math.max(0, c.pulse - dt);
      c.shake = Math.max(0, c.shake - dt);
      c.miss = Math.max(0, c.miss - dt);
      c.ghost = Math.max(0, c.ghost - dt);
    }
  }

  // =============================================================== render ==

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.table.draw(
      ctx,
      this.canvas.width,
      this.canvas.height,
      this.phase === 'mode' ? null : this.layout,
      this.band(),
      this.dress
    );
    dimScenery(ctx, 0, 0, this.canvas.width, this.canvas.height, 0.45);
    this.cardRenderer.render(ctx, this.tableView());
    // Over the cards: a won pair's small card flies across them to the tray.
    this.renderTray(ctx);
    const top = topBand(this.canvas.height);
    const felt = {
      x: 0,
      y: top,
      w: this.canvas.width,
      h: this.canvas.height - top - this.band(),
    };
    this.fx.motes(ctx, felt, this.gameTime);
    this.fx.render(ctx, felt);
  }

  /** The won pairs in their tray, and the count in the well's corner. */
  private renderTray(ctx: CanvasRenderingContext2D): void {
    if (this.phase === 'mode') return;
    this.tray.render(
      ctx,
      this.art,
      this.dress.slots,
      getPlayerSettings().reducedMotion,
      this.dress.wells !== null
    );
    const well = this.dress.wells?.tray;
    if (!well) return;
    const def = TABLES[this.tableIndex];
    const found = this.cards.filter(c => c.matched).length / 2;
    this.hud.renderTrayCount(ctx, well, found, def.pairs);
  }

  protected onRenderUI(ctx: CanvasRenderingContext2D): void {
    if (this.phase === 'mode') {
      this.hud.renderRails(ctx, this.hudState());
      this.hud.renderModeCard(
        ctx,
        this.mode,
        this.modeHover,
        this.touchScreen || this.tracker.isTouch(),
        this.modeBestText
      );
      return;
    }
    this.hud.renderRails(ctx, this.hudState());
    const placard = this.placard();
    if (placard) this.hud.renderPlacard(ctx, placard);
  }

  /** The finished run: the table as it was left, dimmed, with its banner. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.table.draw(
      ctx,
      this.canvas.width,
      this.canvas.height,
      this.layout,
      this.band(),
      this.dress
    );
    dimScenery(ctx, 0, 0, this.canvas.width, this.canvas.height, 0.45);
    this.renderTray(ctx);
    this.cardRenderer.render(ctx, { ...this.tableView(), cursor: null });
    // Upright, the shell shrinks this picture: the small readouts and the
    // dead plates go, and one large card says how the night went.
    const tall = isTall(this.canvas.height);
    if (!tall) this.hud.renderRails(ctx, this.hudState());
    ctx.fillStyle = 'rgba(8, 3, 7, 0.55)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const placard = this.finalePlacard(1, tall);
    if (placard) {
      const middle = tall ? this.canvas.height / 2 : undefined;
      this.hud.renderPlacard(ctx, placard, middle);
    }
  }

  private tableView(): TableView {
    const cursorShown =
      this.cursorOn && (this.phase === 'play' || this.phase === 'ready');
    return {
      cards: this.cards,
      layout: this.layout,
      table: this.tableIndex,
      dealing: this.phase === 'deal',
      cursor: cursorShown ? this.cursorCard() : null,
    };
  }

  private hudState(): HudState {
    const def = TABLES[this.tableIndex];
    const b = this.bests;
    const bestText =
      this.mode === 'classic'
        ? b.leastMoves !== null
          ? `${b.leastMoves}`
          : '—'
        : b.bestTime !== null
          ? `${b.bestTime.toFixed(1)}s`
          : '—';
    const running =
      this.phase === 'play' && this.mode === 'timed' && this.timeLeft < 10;
    return {
      score: this.score,
      mode: this.mode,
      bestText,
      table: def.number,
      tables: TABLES.length,
      moves: this.tableMoves,
      par: def.par,
      seconds: this.mode === 'timed' ? this.timeLeft : this.tableSeconds,
      clock: def.clock,
      streak: this.streak,
      pairsFound: this.cards.filter(c => c.matched).length / 2,
      pairsTotal: def.pairs,
      peekUsed: this.peekUsed,
      hintCooldown: this.hintCooldown,
      hintMax: HINT_COOLDOWN,
      powersOpen: this.phase === 'play' && !this.isLocked(),
      hintLine:
        running && !this.isLocked()
          ? 'The sand is running low.'
          : this.hintLine,
      touch: this.touchScreen || this.tracker.isTouch(),
      hover: this.plateHover,
      time: this.gameTime,
      flashes: getPlayerSettings().flashes,
    };
  }

  private modeBests(): { classic: string; timed: string } {
    const first = TABLES[0];
    const c = loadBests(this.bestStore, first.rows, first.cols, 'classic');
    const t = loadBests(this.bestStore, first.rows, first.cols, 'timed');
    const grid = `${first.rows}x${first.cols}`;
    return {
      classic:
        c.leastMoves !== null
          ? `${grid} BEST  ${c.leastMoves} MOVES`
          : 'NO BEST YET',
      timed:
        t.bestTime !== null
          ? `${grid} BEST  ${t.bestTime.toFixed(1)}S`
          : 'NO BEST YET',
    };
  }

  private placard(): Placard | null {
    const def = TABLES[this.tableIndex];
    if (
      this.phase === 'deal' ||
      this.phase === 'ready' ||
      (this.phase === 'play' && this.phaseT < 0.3)
    ) {
      const alpha =
        this.phase === 'deal'
          ? clamp01(this.phaseT / 0.2)
          : this.phase === 'ready'
            ? 1
            : 1 - this.phaseT / 0.3;
      const clock =
        this.mode === 'timed'
          ? `  ·  ${clockText(def.clock)} on the clock`
          : '';
      return {
        eyebrow: this.phase === 'deal' ? 'NOW DEALING' : 'YOUR TURN',
        title: `TABLE ${def.number}  ·  ${def.name.toUpperCase()}`,
        lines: [`${def.pairs} pairs  ·  par ${def.par} moves${clock}`],
        alpha,
      };
    }
    if (this.phase === 'clear') {
      const r = this.results[this.results.length - 1];
      if (!r) return null;
      const alpha = Math.min(
        clamp01(this.phaseT / 0.15),
        clamp01((CLEAR_TIME - this.phaseT) / 0.2)
      );
      return HudRenderer.clearPlacard(r, def.name, alpha);
    }
    if (this.phase === 'finale')
      return this.finalePlacard(clamp01(this.phaseT / 0.25));
    return null;
  }

  private finalePlacard(alpha: number, big = false): Placard | null {
    if (!this.finale) return null;
    const def = TABLES[this.tableIndex];
    const totalTime = this.results.reduce((s, r) => s + r.seconds, 0);
    // Upright, the type is larger, so the same facts take more lines.
    const tall = isTall(this.canvas.height);
    const rows = (...parts: string[][]): string[] =>
      tall ? parts.map(p => p.join('  ·  ')) : [parts.flat().join('  ·  ')];
    if (this.finale.reason === 'cleared') {
      const atPar = perfectCount(this.results);
      const perfect = atPar === TABLES.length;
      return {
        eyebrow: 'ALL FIVE TABLES',
        title: perfect ? 'PERFECT RUN' : 'EVERY PAIR FOUND',
        lines: [
          `Final score ${this.score.toLocaleString('en-US')}`,
          ...rows(
            [`${this.totalMoves} moves`, `${atPar} of ${TABLES.length} at par`],
            [`best streak ${this.maxStreak}`, clockText(totalTime)]
          ),
        ],
        tag: perfect ? 'EVERY TABLE AT PAR' : undefined,
        big,
        alpha,
      };
    }
    const found = this.cards.filter(c => c.matched).length / 2;
    // At the large size the table's number moves off the title to fit.
    return {
      eyebrow: 'OUT OF TIME',
      title: big
        ? def.name.toUpperCase()
        : `TABLE ${def.number}  ·  ${def.name.toUpperCase()}`,
      lines: [
        ...rows(
          [
            big
              ? `table ${def.number}  ·  ${found} of ${def.pairs} pairs`
              : `${found} of ${def.pairs} pairs found`,
          ],
          [`final score ${this.score.toLocaleString('en-US')}`]
        ),
        ...rows(
          [
            `${this.results.length} ${this.results.length === 1 ? 'table' : 'tables'} cleared`,
            `${this.totalMoves} ${this.totalMoves === 1 ? 'move' : 'moves'}`,
          ],
          [`best streak ${this.maxStreak}`]
        ),
      ],
      problem: true,
      big,
      alpha,
    };
  }
}

function inside(r: Rect, p: { x: number; y: number }, pad = 0): boolean {
  return (
    p.x >= r.x - pad &&
    p.x <= r.x + r.w + pad &&
    p.y >= r.y - pad &&
    p.y <= r.y + r.h + pad
  );
}

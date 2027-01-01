// Color Drop: six lacquers in a copper tray. This class runs the levels and
// turns input into swaps; the rules live in logic/, the pictures in render/
// and view/.

import { BaseGame } from '@/games/shared/BaseGame';
import { dimScenery } from '@/games/shared/fx/comfort';
import { PressTracker } from '@/games/shared/input/PressTracker';
import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import { SFX, type SfxName } from './audio/sfx';
import {
  adjacent,
  findMatches,
  findMoves,
  inside,
  NO_COLOR,
  same,
  swapCells,
  type Pos,
} from './logic/board';
import { ColorRun } from './logic/run';
import { noCrust, previewSwap, type Wave } from './logic/turn';
import {
  drawBanner,
  drawOrder,
  drawShortfall,
  drawSummary,
  drawTallSummary,
  type Summary,
} from './render/cards';
import {
  HEAT_WORDS,
  drawGains,
  drawHud,
  drawTallHud,
  gainFor,
  type Gain,
  type HudModel,
} from './render/hud';
import {
  CELL,
  CREAM,
  FLAVOURS,
  HEIGHT,
  HINT_AREA,
  PLUM,
  SIDE_POT,
  TRAY,
  cellAt,
  centre,
  tallLayout,
  toTray,
  type Tall,
} from './render/layout';
import { drawDrop } from './render/art';
import { PotView, lacquerFor, surfaceY } from './render/pot';
import { TrayView } from './render/tray';
import { createColorSave, parseColorSave, type ColorSave } from './state/save';
import { Fx } from './view/fx';
import { Stage, type Cue } from './view/stage';

/**
 * playing: the tray takes swaps. won: banner and boil over. order: the next
 * level's ticket. ending: out of moves.
 */
export type ColorState = 'playing' | 'won' | 'order' | 'ending' | 'over';

/** The ticket's pot, as the pot paints it: before it is scaled down. */
const sidePotArt = () => ({
  x: 0,
  y: 0,
  w: SIDE_POT.w / SIDE_POT.scale,
  h: SIDE_POT.h / SIDE_POT.scale,
});

const BANNER_TIME = 1.1;
const ORDER_TIME = 2.6;
/** A ticket cannot be dismissed by the press that was already on its way. */
const ORDER_GUARD = 0.35;
const ENDING_TIME = 2.2;
const BUFFER_TIME = 1.5;
const IDLE_HINT = 6;
const DRAG = 26;
/** The opening nudge leaves after this, or at the first touch or key. */
const COACH_TIME = 4;
const STAMP_TIME = 0.24;

const ARROWS = {
  ArrowUp: [-1, 0],
  KeyW: [-1, 0],
  ArrowDown: [1, 0],
  KeyS: [1, 0],
  ArrowLeft: [0, -1],
  KeyA: [0, -1],
  ArrowRight: [0, 1],
  KeyD: [0, 1],
} as const;
type Arrow = keyof typeof ARROWS;
const CODES = [...Object.keys(ARROWS), 'Space', 'Enter', 'KeyH'];

interface Pending {
  from: Pos;
  to: Pos;
  /** The drops the player saw there, so a late swap never moves others. */
  ids: [number, number];
  age: number;
}

interface Held {
  cell: Pos;
  id: number;
}

/** A gain, tagged on the drop the chosen one would swap with. */
type Tag = Gain & { x: number; y: number };

export class ColorDropGame extends BaseGame {
  manifest: GameManifest = {
    id: 'color-drop',
    title: 'Color Drop',
    thumbnail: '/games/color-drop/color-drop-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 80,
    tier: 1,
    description:
      'Swap molten lacquer drops, set off chains and fill each order before the moves run out.',
  };

  protected renderBaseHud = false;

  private gameState: ColorState = 'playing';
  private run = new ColorRun(1);
  private readonly fx = new Fx();
  private stage = new Stage(this.fx);
  private readonly tray = new TrayView();
  private readonly pot = new PotView();
  /** The chain on screen as heat; 1 as the score jumps. Both fade. */
  private heat = 0;
  private scorePop = 0;
  private coachAge = 0;
  private touched = false;
  private readonly tracker = new PressTracker();
  private store = createColorSave();
  private save: ColorSave = parseColorSave(null);
  private time = 0;
  private phase = 0;
  private boiled = false;
  private shownScore = 0;
  private shownHave = 0;
  private shownChain = 0;
  /** Waves seen since the last swap, for the rising pop. */
  private pops = 0;
  private bestChain = 0;
  private shownCrust = noCrust();
  private shouted = 0;
  private idle = 0;
  private selected: Held | null = null;
  private drag: { from: Pos; reselect: boolean } | null = null;
  private pending: Pending | null = null;
  private hint: [Pos, Pos] | null = null;
  private cursor: Pos = { r: 3, c: 3 };
  private keyboard = false;
  private coach = false;
  private touch = false;
  private notice = 0;
  /** False until one frame has been sampled, so a held key is not a press. */
  private armed = false;
  /** The upright cabinet, or null for the 4:3 one. */
  private tall: Tall | null = null;
  private tags: { key: string; list: Tag[] } = { key: '', list: [] };

  protected onInit(): void {
    this.endGameSound = null;
    this.store = createColorSave();
    this.save = this.store.load();
    this.touch =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    this.fitScreen();
    this.begin();
  }

  /**
   * Switches cabinets when the screen is turned, mid-run or not. The shell
   * resizes the canvas; a taller one than 4:3 means the upright cabinet.
   */
  private fitScreen(): void {
    const height = this.canvas.height > HEIGHT ? this.canvas.height : null;
    if (height === (this.tall?.height ?? null)) return;
    this.tall = height ? tallLayout(height) : null;
    // A drag under way was measured on the old picture.
    this.drag = null;
  }

  protected onResize(): void {
    this.fitScreen();
  }

  private begin(): void {
    this.run = new ColorRun(Math.floor(Math.random() * 2 ** 31));
    this.stage = new Stage(this.fx);
    this.stage.pour(this.run.grid);
    this.fx.reset();
    this.gameState = 'playing';
    this.coach = true;
    this.coachAge = 0;
    this.touched = false;
    this.heat = 0;
    this.scorePop = 0;
    this.phase = 0;
    this.notice = 0;
    this.tags = { key: '', list: [] };
    this.keyboard = false;
    this.cursor = { r: 3, c: 3 };
    this.score = 0;
    this.pickups = 0;
    this.shownScore = 0;
    this.bestChain = 0;
    this.newChain();
    this.openBoard();
  }

  /** A chain lives inside one swap; nothing carries to the next. */
  private newChain(): void {
    this.shownChain = 0;
    this.pops = 0;
    this.shouted = 0;
  }

  /** Forget everything that pointed at the last tray. */
  private openBoard(): void {
    this.shownHave = this.run.have;
    this.shownCrust = this.run.board.crust.map(row => [...row]);
    this.selected = null;
    this.drag = null;
    this.pending = null;
    this.hint = null;
    this.idle = 0;
  }

  private sfx(name: SfxName, rate = 1, volume = 1): void {
    this.services.audio.playSfx(SFX[name], { rate, volume });
  }

  protected runPhase(): RunPhase {
    const over = this.gameState === 'over' || this.gameState === 'ending';
    return over ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.tracker.update(this.services.input, CODES, dt);
    if (this.tracker.isTouch()) this.touch = true;
    this.time += dt;
    this.coachAge += dt;
    this.scorePop = Math.max(0, this.scorePop - dt * 4);
    if (!this.stage.busy) this.heat = Math.max(0, this.heat - dt * 5);
    this.notice = Math.max(0, this.notice - dt);
    this.fx.update(dt);
    this.react(this.stage.update(dt));
    if (!this.armed) {
      this.armed = true;
      return;
    }
    if (this.gameState === 'playing') this.updatePlaying(dt);
    else if (this.gameState === 'won') this.updateWon(dt);
    else if (this.gameState === 'order') this.updateOrder(dt);
    else if (this.gameState === 'ending') this.updateEnding(dt);
  }

  // ---- what the replay says -------------------------------------------------

  private react(cues: Cue[]): void {
    let cracked = false;
    for (const cue of cues) {
      if (cue.type === 'wave') this.onWave(cue.wave);
      else if (cue.type === 'born') this.sfx('born');
      else if (cue.type === 'primed') this.sfx('beam', 0.8);
      else if (cue.type === 'land')
        this.sfx('land', 0.94 + Math.random() * 0.12, 0.7);
      else if (cue.type === 'crust') {
        this.shownCrust[cue.pos.r][cue.pos.c] = cue.left;
        if (this.run.spec.goal.kind === 'crust') this.shownHave++;
        cracked = true;
      } else {
        const { kind } = cue.effect;
        if (kind === 'row' || kind === 'col') this.sfx('beam');
        else if (kind === 'prism') this.sfx('prism');
        else this.sfx('bomb', kind === 'big' ? 0.8 : 1);
      }
    }
    if (cracked) this.sfx('crust');
  }

  private onWave(wave: Wave): void {
    // The boil over carries no chain (combo 0): nobody planned it.
    this.shownChain = Math.max(this.shownChain, wave.combo);
    this.bestChain = Math.max(this.bestChain, wave.combo);
    this.shownScore += wave.points;
    if (wave.points && !getPlayerSettings().reducedMotion) this.scorePop = 1;
    this.heat = Math.max(this.heat, wave.combo);
    this.sendLacquer(wave);
    const goal = this.run.spec.goal;
    if (goal.kind === 'score') this.shownHave += wave.points;
    else if (goal.kind === 'collect') {
      this.shownHave += wave.cleared.filter(
        c => c.drop.color === goal.color
      ).length;
    }
    this.sfx('pop', 1 + Math.min(this.pops++, 10) * 0.075);

    if (wave.cleared.length) {
      let x = 0;
      let y = 0;
      for (const c of wave.cleared) {
        const at = centre(c.pos);
        x += at.x;
        y += at.y;
      }
      const size = Math.min(44, 22 + wave.points / 25);
      this.fx.number(
        x / wave.cleared.length,
        y / wave.cleared.length,
        `+${wave.points.toLocaleString('en-US')}`,
        size
      );
    }
    const step = HEAT_WORDS.find(([combo]) => wave.combo >= combo);
    if (step && step[0] > this.shouted) {
      const [combo, word, color, size] = step;
      this.shouted = combo;
      this.fx.shout(word, color, size);
      this.sfx('boil', 1 + combo * 0.03, 0.7);
    }
  }

  /** Whatever counts toward the order leaves the tray for it. */
  private sendLacquer(wave: Wave): void {
    const { goal } = this.run.spec;
    const wait = wave.primed.length ? 0.34 : 0;
    const hits =
      goal.kind === 'crust'
        ? wave.crust.map(c => ({ pos: c.pos, color: '#e8b376', delay: 0 }))
        : wave.cleared
            .filter(c => goal.kind === 'score' || c.drop.color === goal.color)
            .map(c => ({
              pos: c.pos,
              color:
                c.drop.color === NO_COLOR
                  ? '#fff2f8'
                  : FLAVOURS[c.drop.color].base,
              delay: c.delay,
            }));
    const step = Math.max(1, Math.ceil(hits.length / 14));
    const tall = this.tall;
    for (let i = 0; i < hits.length; i += step) {
      const hit = hits[i];
      const at = centre(hit.pos);
      const from = tall
        ? { x: at.x * tall.scale + tall.dx, y: at.y * tall.scale + tall.dy }
        : at;
      const to = this.orderTarget(i);
      this.fx.bead(
        from.x,
        from.y,
        to.x,
        to.y,
        hit.color,
        wait + hit.delay + 0.08 + (i / step) * 0.018
      );
    }
  }

  /** Where the order is kept: a pot, or the ticket that counts it. */
  private orderTarget(i: number): { x: number; y: number } {
    const tall = this.tall;
    const share = this.shownHave / this.run.spec.goal.need;
    const spread = 0.2 + ((i * 0.618) % 1) * 0.6;
    if (!tall) {
      const { x, y, w, scale } = SIDE_POT;
      return {
        x: x + w * spread,
        y: y + surfaceY(sidePotArt(), share) * scale,
      };
    }
    if (tall.pot) {
      return {
        x: tall.pot.x + tall.pot.w * (0.12 + ((i * 0.618) % 1) * 0.76),
        y: surfaceY(tall.pot, share),
      };
    }
    return { x: tall.goal.x + 62, y: tall.goal.y + tall.goal.h / 2 + 8 };
  }

  /** The replay has caught up with the rules. */
  private sync(): void {
    this.shownScore = this.run.score;
    this.shownHave = this.run.have;
    this.shownCrust = this.run.board.crust.map(row => [...row]);
  }

  // ---- playing ---------------------------------------------------------------

  private updatePlaying(dt: number): void {
    const run = this.run;
    if (!this.stage.busy) {
      this.sync();
      if (run.goalMet) {
        this.win();
        return;
      }
      if (run.outOfMoves) {
        this.lose();
        return;
      }
      if (run.stirIfStuck()) {
        this.stage.load(run.grid, true);
        this.selected = null;
        this.pending = null;
        this.hint = null;
        this.notice = 1.4;
        this.sfx('stir');
        return;
      }
      this.idle += dt;
      if (
        this.selected &&
        this.stage.idAt(this.selected.cell) !== this.selected.id
      ) {
        this.selected = null;
      }
    } else {
      this.idle = 0;
    }

    if (
      this.tracker.pointerJustPressed() ||
      CODES.some(code => this.tracker.justPressed(code))
    ) {
      this.touched = true;
    }
    this.readPointer();
    this.readKeys();

    if (this.pending) {
      this.pending.age += dt;
      if (this.pending.age > BUFFER_TIME) this.pending = null;
      else if (!this.stage.busy) {
        const { from, to, ids } = this.pending;
        this.pending = null;
        if (
          this.stage.idAt(from) === ids[0] &&
          this.stage.idAt(to) === ids[1]
        ) {
          this.swap(from, to);
        }
      }
    }

    // Level one shows the move at once; later, only after a long think.
    if (
      !this.stage.busy &&
      !this.hint &&
      this.idle > (this.coach ? 1.2 : IDLE_HINT)
    ) {
      this.showHint(false);
    }
  }

  /** True when the canvas point asks for a hint. */
  private asksHint(p: { x: number; y: number }): boolean {
    const area = this.tall?.hint ?? HINT_AREA;
    return (
      p.x >= area.x &&
      p.x <= area.x + area.w &&
      p.y >= area.y &&
      p.y <= area.y + area.h
    );
  }

  private readPointer(): void {
    const screen = this.tracker.pointerPosition();
    const at = toTray(this.tall, screen);
    if (this.tracker.rightJustPressed()) {
      this.selected = null;
      return;
    }
    if (this.tracker.pointerJustPressed()) {
      this.keyboard = false;
      this.drag = null;
      if (this.asksHint(screen)) {
        this.showHint(true);
        return;
      }
      const cell = cellAt(at.x, at.y);
      if (!cell) {
        this.selected = null;
        return;
      }
      const held = this.selected;
      if (held && adjacent(held.cell, cell)) {
        this.selected = null;
        this.ask(held.cell, cell);
        return;
      }
      const reselect = !!held && same(held.cell, cell);
      if (!reselect) this.select(cell);
      this.drag = { from: cell, reselect };
      return;
    }
    if (!this.drag) return;
    const down = toTray(this.tall, this.tracker.pointerDownPosition());
    const dx = at.x - down.x;
    const dy = at.y - down.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > DRAG) {
      const { from } = this.drag;
      const to =
        Math.abs(dx) > Math.abs(dy)
          ? { r: from.r, c: from.c + Math.sign(dx) }
          : { r: from.r + Math.sign(dy), c: from.c };
      this.drag = null;
      this.selected = null;
      if (inside(to.r, to.c)) this.ask(from, to);
    } else if (this.tracker.pointerJustReleased()) {
      // A second tap on the chosen drop puts it down.
      if (this.drag.reselect) this.selected = null;
      this.drag = null;
    }
  }

  private readKeys(): void {
    if (this.tracker.justPressed('KeyH')) this.showHint(true);
    for (const code of Object.keys(ARROWS) as Arrow[]) {
      if (!this.tracker.justPressed(code)) continue;
      const [dr, dc] = ARROWS[code];
      const from = this.selected?.cell ?? this.cursor;
      const to = { r: from.r + dr, c: from.c + dc };
      // The first press only shows where the cursor is.
      if (!this.keyboard) {
        this.keyboard = true;
        continue;
      }
      if (!inside(to.r, to.c)) continue;
      this.cursor = to;
      if (this.selected) {
        this.selected = null;
        this.ask(from, to);
      } else {
        this.sfx('pick', 1.3, 0.4);
      }
    }
    if (this.tracker.anyJustPressed(['Space', 'Enter'])) {
      this.keyboard = true;
      if (this.selected && same(this.selected.cell, this.cursor))
        this.selected = null;
      else this.select(this.cursor);
    }
  }

  private select(cell: Pos): void {
    const id = this.stage.idAt(cell);
    this.cursor = { ...cell };
    this.selected = id === null ? null : { cell, id };
    if (this.selected) this.sfx('pick');
  }

  /** A swap the player wants: now, or as soon as the tray is still. */
  private ask(from: Pos, to: Pos): void {
    this.cursor = { ...to };
    if (!this.stage.busy) {
      this.swap(from, to);
      return;
    }
    const a = this.stage.idAt(from);
    const b = this.stage.idAt(to);
    if (a !== null && b !== null)
      this.pending = { from, to, ids: [a, b], age: 0 };
  }

  private swap(from: Pos, to: Pos): void {
    this.hint = null;
    this.idle = 0;
    const waves = this.run.swap(from, to);
    if (!waves.length) {
      this.stage.swap(from, to, true);
      this.sfx('deny');
      return;
    }
    this.coach = false;
    this.bank();
    this.newChain();
    this.sfx('swap');
    this.stage.swap(from, to, false);
    this.stage.play(waves);
  }

  /** Keep the shell's score and coins level with the rules. */
  private bank(): void {
    this.score = this.run.score;
    this.pickups =
      this.run.stats.specialGems + this.run.stats.levelsCleared * 3;
  }

  /** The move that makes the most of the tray. */
  private bestMove(): [Pos, Pos] | null {
    const grid = this.run.grid.map(row => [...row]);
    let best: [Pos, Pos] | null = null;
    let top = -1;
    for (const [a, b] of findMoves(grid)) {
      const combo =
        grid[a.r][a.c]!.special !== 'none' &&
        grid[b.r][b.c]!.special !== 'none';
      swapCells(grid, a, b);
      let worth = combo ? 100 : 0;
      for (const m of findMatches(grid)) {
        worth += m.cells.length + (m.makes === 'none' ? 0 : 10);
      }
      swapCells(grid, a, b);
      // Lower down means more falls, and more chances of a chain.
      worth += (a.r + b.r) * 0.05;
      if (worth > top) {
        top = worth;
        best = [a, b];
      }
    }
    return best;
  }

  private showHint(asked: boolean): void {
    if (this.stage.busy) return;
    this.hint = this.bestMove();
    this.idle = 0;
    if (asked) this.sfx('pick', 1.5, 0.7);
  }

  // ---- between levels --------------------------------------------------------

  private win(): void {
    this.gameState = 'won';
    this.phase = 0;
    this.boiled = false;
    this.coach = false;
    this.selected = null;
    this.drag = null;
    this.pending = null;
    this.hint = null;
    this.run.clearLevel();
    this.bank();
    this.sfx('level');
    this.fx.rain();
  }

  private updateWon(dt: number): void {
    const run = this.run;
    const before = this.phase;
    this.phase += dt;
    if (!this.boiled) {
      // The stamp lands on the order.
      if (before < STAMP_TIME && this.phase >= STAMP_TIME)
        this.fx.shake.add(0.4);
      if (this.phase < BANNER_TIME) return;
      this.boiled = true;
      const waves = run.moves > 0 ? run.boil() : [];
      this.bank();
      if (waves.length) {
        this.newChain();
        this.sfx('boil');
        this.stage.play(waves);
      }
      this.phase = 0;
      return;
    }
    if (this.stage.busy) {
      this.phase = 0;
      return;
    }
    this.sync();
    if (this.phase < 0.45) return;
    run.nextLevel();
    run.stirIfStuck();
    this.newChain();
    this.stage.pour(run.grid);
    this.openBoard();
    this.gameState = 'order';
    this.phase = 0;
  }

  private updateOrder(dt: number): void {
    this.phase += dt;
    const skip =
      this.tracker.pointerJustPressed() ||
      this.tracker.anyJustPressed(['Space', 'Enter']);
    if (this.phase >= ORDER_TIME || (skip && this.phase > ORDER_GUARD)) {
      this.gameState = 'playing';
      this.idle = 0;
    }
  }

  private lose(): void {
    this.gameState = 'ending';
    this.phase = 0;
    this.selected = null;
    this.drag = null;
    this.pending = null;
    this.hint = null;
    this.sfx('out');
  }

  private updateEnding(dt: number): void {
    this.phase += dt;
    if (this.phase < ENDING_TIME) return;
    this.gameState = 'over';
    this.endGame();
  }

  // ---- drawing -----------------------------------------------------------------

  /** Puts the 4:3 tray's coordinates onto whichever cabinet is up. */
  private inTray(ctx: CanvasRenderingContext2D, draw: () => void): void {
    if (!this.tall) {
      draw();
      return;
    }
    ctx.save();
    ctx.translate(this.tall.dx, this.tall.dy);
    ctx.scale(this.tall.scale, this.tall.scale);
    draw();
    ctx.restore();
  }

  /** The bench behind everything; high contrast darkens it. */
  private drawBench(ctx: CanvasRenderingContext2D): void {
    this.tray.drawBench(ctx, this.tall);
    dimScenery(ctx, 0, 0, 800, this.tall?.height ?? HEIGHT);
  }

  /** How far a card has arrived; with Reduce motion it is simply there. */
  private slide(seconds: number): number {
    if (getPlayerSettings().reducedMotion) return 1;
    return Math.min(1, this.phase / seconds);
  }

  private drawBoard(ctx: CanvasRenderingContext2D, tags: Tag[]): void {
    ctx.save();
    this.fx.shake.apply(ctx);
    this.tray.drawHeat(ctx, this.heat, this.time, this.tall);
    this.tray.drawCrust(ctx, this.shownCrust);
    this.fx.drawStains(ctx);
    const playing = this.gameState === 'playing';
    this.stage.draw(
      ctx,
      this.time,
      playing ? (this.selected?.cell ?? null) : null,
      playing ? this.hint : null
    );
    if (playing) this.drawMarks(ctx);
    this.tray.drawDrips(ctx, this.time, this.tall);
    this.fx.drawOver(ctx);
    this.drawHeld(ctx);
    drawGains(ctx, tags);
    // Upright, the word for a hot chain has its own line above the tray.
    this.fx.drawText(ctx, !this.tall);
    ctx.restore();
  }

  /**
   * What a special swap would add to the goal, for each neighbour of the
   * chosen drop, or for the move the hint is showing.
   */
  private gains(): Tag[] {
    if (this.gameState !== 'playing' || this.stage.busy) return [];
    const from = this.selected?.cell ?? this.hint?.[0];
    if (!from) return [];
    const only = this.selected ? null : this.hint![1];
    const { run } = this;
    const key = [
      run.level,
      run.moves,
      this.stage.idAt(from),
      only ? this.stage.idAt(only) : '',
    ].join(':');
    if (key === this.tags.key) return this.tags.list;
    const list: Tag[] = [];
    const neighbours = only
      ? [only]
      : [
          { r: from.r - 1, c: from.c },
          { r: from.r + 1, c: from.c },
          { r: from.r, c: from.c - 1 },
          { r: from.r, c: from.c + 1 },
        ].filter(p => inside(p.r, p.c));
    for (const to of neighbours) {
      const preview = previewSwap(run.board, from, to);
      if (!preview) continue;
      list.push({
        ...gainFor(run.spec.goal, preview),
        x: TRAY.x + to.c * CELL + CELL / 2,
        y: TRAY.y + to.r * CELL + CELL / 2,
      });
    }
    this.tags = { key, list };
    return list;
  }

  /** A finger hides the drop it holds, so the upright cabinet shows it above. */
  private drawHeld(ctx: CanvasRenderingContext2D): void {
    if (!this.tall || !this.touch || !this.drag) return;
    if (!this.tracker.pointerDown()) return;
    const drop = this.run.grid[this.drag.from.r][this.drag.from.c];
    if (!drop) return;
    const at = centre(this.drag.from);
    const y = at.y - CELL * 1.35;
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = PLUM;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(at.x, y, CELL * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawDrop(ctx, drop.color, drop.special, at.x, y, 1.15);
  }

  /** The keyboard cursor and the ring round a chosen drop. */
  private drawMarks(ctx: CanvasRenderingContext2D): void {
    const ring = (cell: Pos, inset: number) => {
      const x = TRAY.x + cell.c * CELL + inset;
      const y = TRAY.y + cell.r * CELL + inset;
      const size = CELL - inset * 2;
      for (const [width, style] of [
        [7, PLUM],
        [3.5, CREAM],
      ] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = style;
        roundRectPath(ctx, x, y, size, size, 15);
        ctx.stroke();
      }
    };
    if (this.selected) ring(this.selected.cell, 2);
    if (
      this.keyboard &&
      !(this.selected && same(this.selected.cell, this.cursor))
    ) {
      ring(this.cursor, 5);
    }
  }

  /** The one line of words above the tray. */
  private drawLine(
    ctx: CanvasRenderingContext2D,
    text: string,
    font: string,
    y: number
  ): void {
    ctx.textAlign = 'center';
    ctx.font = font;
    ctx.fillStyle = CREAM;
    const x = this.tall ? 400 : TRAY.x + TRAY.size / 2;
    ctx.fillText(text, x, this.tall?.lineY ?? y);
    ctx.textAlign = 'left';
  }

  private drawTopLine(ctx: CanvasRenderingContext2D): void {
    let text = '';
    if (this.tall && this.fx.shouting) return;
    if (this.notice > 0) text = 'No moves left in the tray. Stirred!';
    else if (
      this.coach &&
      !this.touched &&
      this.coachAge < COACH_TIME &&
      this.gameState === 'playing'
    ) {
      text = this.touch
        ? 'Drag a drop onto its neighbour'
        : 'Drag a drop, or use arrows and Space';
    }
    if (!text) return;
    this.drawLine(ctx, text, sansFont(this.tall ? 32 : 21, 800), 28);
  }

  private hud(tags: Tag[]): HudModel {
    const spec = this.run.spec;
    return {
      level: spec.level,
      goal: spec.goal,
      have: this.shownHave,
      moves: this.run.moves,
      score: this.shownScore,
      chain: this.shownChain,
      bestChain: this.bestChain,
      best: this.save.bestScore,
      time: this.time,
      hintReady: this.gameState === 'playing' && !this.stage.busy,
      gains: tags,
      pop: this.scorePop,
      bump: getPlayerSettings().reducedMotion ? 0 : this.fx.splash,
    };
  }

  private drawPot(ctx: CanvasRenderingContext2D): void {
    const tall = this.tall;
    if (tall && !tall.pot) return;
    const { goal } = this.run.spec;
    const model = {
      fill: this.shownHave / goal.need,
      color: lacquerFor(goal),
      heat: this.heat,
      splash: this.fx.splash,
      time: this.time,
    };
    if (tall?.pot) {
      this.pot.draw(ctx, tall.pot, model);
      return;
    }
    ctx.save();
    ctx.translate(SIDE_POT.x, SIDE_POT.y);
    ctx.scale(SIDE_POT.scale, SIDE_POT.scale);
    this.pot.draw(ctx, sidePotArt(), model);
    ctx.restore();
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    this.drawBench(ctx);
    const tags = this.gains();
    this.inTray(ctx, () => this.drawBoard(ctx, tags));
    if (this.tall) drawTallHud(ctx, this.hud(tags), this.tall);
    else drawHud(ctx, this.hud(tags));
    this.drawPot(ctx);
    this.fx.drawBeads(ctx);
    if (this.tall) this.fx.drawShout(ctx, 400, this.tall.lineY - 4, 50);
    this.drawTopLine(ctx);
    const spec = this.run.spec;
    if (this.gameState === 'won' && !this.boiled) {
      this.inTray(ctx, () =>
        drawBanner(
          ctx,
          `LEVEL ${spec.level} DONE`,
          this.run.moves > 0
            ? `${this.run.moves} spare moves boil over!`
            : 'With nothing to spare!',
          this.slide(0.2),
          this.slide(STAMP_TIME)
        )
      );
    } else if (this.gameState === 'order') {
      this.inTray(ctx, () =>
        drawOrder(
          ctx,
          spec,
          this.slide(0.3),
          this.touch ? 'Tap to start' : 'Click or press Space',
          this.tall ? 20 : undefined
        )
      );
    } else if (this.gameState === 'ending') {
      this.inTray(ctx, () =>
        drawShortfall(ctx, spec, this.run.have, this.slide(0.35))
      );
    } else if (
      this.gameState === 'playing' &&
      this.run.moves === 0 &&
      !this.run.goalMet
    ) {
      this.drawLine(
        ctx,
        'LAST MOVE',
        displayFont(this.tall ? 42 : 30, 800),
        30
      );
    }
  }

  private summary(): Summary {
    const run = this.run;
    const num = (n: number) => n.toLocaleString('en-US');
    const short = run.spec.goal.need - run.have;
    return {
      title: run.outOfMoves ? 'OUT OF MOVES' : 'RUN ENDED',
      failed: run.outOfMoves,
      stats: [
        ['LEVEL', num(run.level)],
        ['ORDERS FILLED', num(run.stats.levelsCleared)],
        ['SCORE', num(run.score)],
        ['BEST CHAIN', `x${run.stats.maxCombo}`],
        ['SPECIALS', num(run.stats.specialGems)],
        ['DROPS', num(run.stats.gemsCleared)],
      ],
      next:
        short > 0
          ? `${num(short)} short on level ${run.level}. Pour again.`
          : `Level ${run.level} was as good as done. Pour again.`,
    };
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    this.drawBench(ctx);
    this.inTray(ctx, () => {
      this.tray.drawCrust(ctx, this.run.board.crust);
      this.stage.draw(ctx, this.time, null, null);
      this.tray.drawDrips(ctx, this.time, this.tall);
    });
    if (this.tall) drawTallSummary(ctx, this.summary(), this.tall.height);
    else drawSummary(ctx, this.summary());
  }

  // ---- run lifecycle -------------------------------------------------------------

  protected onGameEnd(): void {
    const run = this.run;
    this.save.bestScore = Math.max(this.save.bestScore, run.score);
    this.save.bestLevel = Math.max(this.save.bestLevel, run.level);
    this.store.store(this.save);
    // Snap the tray to its real state for the closing picture.
    this.stage.load(run.grid);
    // Metric names are matched by achievements and challenges.
    this.extendedGameData = {
      level_reached: run.level,
      max_combo: run.stats.maxCombo,
      total_matches: run.stats.totalMatches,
      special_gems: run.stats.specialGems,
      gems_cleared: run.stats.gemsCleared,
      total_cascades: run.stats.bestCascade,
      levels_cleared: run.stats.levelsCleared,
      crust_broken: run.stats.crustBroken,
      prisms_fired: run.stats.prismsFired,
      special_combos: run.stats.specialCombos,
    };
  }

  protected onPause(): void {
    this.drag = null;
  }

  protected onResume(): void {
    this.armed = false;
    this.tracker.reset();
  }

  protected onRestart(): void {
    this.extendedGameData = null;
    this.armed = false;
    this.tracker.reset();
    this.begin();
  }
}

// Block Defense: lay drafted blocks to shape the maze, stand towers on them,
// and hold the toy box against the wind-up army. This class owns the run, the
// screens and the input; rules live in sim/, drawing in render/ and ui/.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import { copyOwed } from '@/games/shared/save/purse';
import type { GameManifest, RunPhase } from '@/lib/types';
import { SiegeAudio, type SfxName } from './audio/sfx';
import { BLUEPRINTS, type BlueprintId } from './content/blueprints';
import { ENEMIES } from './content/enemies';
import { MAPS } from './content/maps';
import { grip, orient } from './content/pieces';
import { TOWER_KINDS } from './content/towers';
import { BoardArt, type BoardView } from './render/board';
import { Effects } from './render/effects';
import {
  C,
  CELL,
  box,
  cog,
  frame,
  makeLayer,
  star,
  text,
  wrap,
  blit,
  type Layer,
} from './render/kit';
import { woodGrain } from './render/paper';
import { distanceLeft } from './sim/battle';
import { Campaign, type SheetResult } from './sim/campaign';
import { effectiveStats } from './sim/effective';
import {
  openMaps,
  parseSave,
  lifetimeMetrics,
  type SaveData,
} from './sim/save';
import {
  COLS,
  type Difficulty,
  type Enemy,
  type SimEvent,
} from './sim/types';
import { towerAt, type World } from './sim/world';
import { Battle, type BattleHooks } from './ui/battle';
import { infoCard, panel } from './ui/common';
import { deskWidgets, enemyInfo, type HudEnv } from './ui/hud';
import {
  DESK,
  PHONE,
  cellCentre,
  screenX,
  screenY,
  sheetX,
  sheetY,
  tallLayout,
  type Layout,
} from './ui/layout';
import { phoneWidgets } from './ui/phone';
import { shopWidgets, tableWidgets, type TableState } from './ui/table';
import { tallWidgets } from './ui/tall';
import { tallHelp, tallShop, tallTable } from './ui/tallTable';
import {
  button,
  contains,
  spatialNext,
  widgetAt,
  type Direction,
  type Widget,
} from './ui/widgets';

type Screen = 'table' | 'shop' | 'battle';

interface Ending {
  result: SheetResult;
  t: number;
}

interface Drag {
  /** Whether the pointer has left the drawer with the block. */
  out: boolean;
}

/** A finger down on the sheet with a block in hand: a tap, or a drag. */
interface SheetPress {
  x: number;
  y: number;
  cell: [number, number];
}

/** How far a finger may roll and still have tapped, on the tall canvas. */
const TAP_SLOP = 24;

const KEYS = [
  'Space',
  'Enter',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyR',
  'KeyQ',
  'KeyX',
  'Backspace',
  'KeyZ',
  'KeyG',
  'KeyF',
  'KeyH',
  'KeyU',
  'KeyI',
  'KeyC',
  'KeyV',
  'KeyE',
  'KeyT',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
] as const;

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

const ENDING_SECONDS = 3.2;
/** A finger covers what it holds, so a dragged block rides above it. */
const FINGER_LIFT = CELL * 1.6;

const EVENT_SOUND: Partial<Record<SimEvent['t'], SfxName>> = {
  shield: 'clink',
  leak: 'leak',
  boss: 'boss',
  bell: 'bell',
  tune: 'tune',
  wind: 'wind',
  burrow: 'dig',
  hop: 'sproing',
  crush: 'crush',
};

/** A first-sheet callout; `tail` is the side its pointer comes out of. */
interface CoachStep {
  say: string;
  x: number;
  y: number;
  tail: 'down' | 'up' | 'none';
}

export class BlockDefenseGame extends BaseGame {
  manifest: GameManifest = {
    id: 'block-defense',
    title: 'Block Defense',
    thumbnail: '/games/block-defense/block-defense-thumb.jpg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 250,
    tier: 3,
    description:
      'Shape a maze from drafted blocks, stand towers on them and hold the toy box against a clockwork army.',
  };

  protected renderBaseHud = false;

  private campaign!: Campaign;
  private battle: Battle | null = null;
  private screen: Screen = 'table';
  private readonly tracker = new PressTracker();
  private readonly art = new BoardArt();
  private readonly fx = new Effects();
  private readonly audio = new SiegeAudio(() => this.services?.audio);
  private readonly table: TableState = {
    sheet: 0,
    difficulty: 1,
    confirmScrap: false,
    blueprint: BLUEPRINTS[0].id,
  };
  private widgets: Widget[] = [];
  private focus: string | null = null;
  private hover: string | null = null;
  private pointer = { x: -1, y: -1 };
  private keyboard = false;
  private touch = false;
  /** A phone says so before the first touch, so nothing jumps under a finger. */
  private coarse = false;
  private primed = false;
  /** Seconds the pointer has rested on the same thing. */
  private dwell = 0;
  private longInfo = false;
  private drag: Drag | null = null;
  private sheetPress: SheetPress | null = null;
  /** The tall canvas's height on an upright phone, or 0 for 4:3. */
  private tallHeight = 0;
  /** The canvas's own pixels per unit. */
  private backing = 1;
  private pressed: string | null = null;
  private time = 0;
  private keepHurt = 0;
  private ending: Ending | null = null;
  /** Points this sitting at the sheet has earned, wave by wave. */
  private sheetGain = 0;
  private helpOpen = false;
  private desk: Layer | null = null;

  protected onInit(): void {
    this.coarse =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)')?.matches === true;
    this.campaign = new Campaign(
      new GameSave<SaveData>('block-defense', parseSave)
    );
    this.begin();
  }

  protected onRestart(): void {
    this.campaign.reload();
    this.begin();
  }

  protected onDestroy(): void {
    this.widgets = [];
    this.battle = null;
    this.desk = null;
    this.art.reset();
    this.fx.reset();
  }

  /** Everything that must be clean at the start of a run. */
  private begin(): void {
    this.endGameSound = null;
    this.endGameOutcome = 'completed';
    this.extendedGameData = lifetimeMetrics(this.campaign.save);
    this.tracker.reset();
    this.fx.reset();
    this.audio.reset();
    this.art.reset();
    this.battle = null;
    this.screen = 'table';
    this.focus = null;
    this.hover = null;
    this.keyboard = false;
    this.primed = false;
    this.dwell = 0;
    this.longInfo = false;
    this.drag = null;
    this.sheetPress = null;
    this.tallHeight = this.canvasTall();
    this.desk = null;
    this.pressed = null;
    this.ending = null;
    this.keepHurt = 0;
    this.helpOpen = false;
    this.table.confirmScrap = false;
    this.table.difficulty = this.campaign.save.difficulty;
    const saved = this.campaign.savedSheet();
    this.table.sheet = saved >= 0 ? saved : openMaps(this.campaign.save);
    this.refreshScore();
    this.layout();
  }

  // ---- The run -------------------------------------------------------------

  /** What this run has earned so far, for the shell to show and pay. */
  private refreshScore(): void {
    this.score = this.campaign.save.unpaid;
    this.pickups = this.campaign.save.unpaidStars;
    this.extendedGameData = {
      ...lifetimeMetrics(this.campaign.save),
      earnings: copyOwed(this.campaign.save.owed),
    };
  }

  /** The shell has a receipt by now, so what was owed can be cleared. */
  protected onGameEnd(): void {
    if (!this.tornDown) this.campaign.bank();
  }

  finishRun(): void {
    if (this.isRunning) {
      if (this.battle) this.campaign.checkpoint(this.battle.world);
      this.refreshScore();
    }
    super.finishRun();
  }

  destroy(): void {
    if (this.isRunning && this.campaign) {
      // Walking away is not a finished run: nothing is paid, so it stays owed.
      if (this.battle) this.campaign.checkpoint(this.battle.world);
      this.score = 0;
      this.pickups = 0;
    }
    super.destroy();
  }

  // ---- Sheets --------------------------------------------------------------

  private hooks(): BattleHooks {
    return {
      sound: name => this.audio.play(name),
      changed: world => {
        this.campaign.checkpoint(world);
        this.refreshScore();
      },
      laid: (cells, paint) => this.fx.laid(cells, paint),
      marched: world => {
        this.campaign.marched(world);
        if (!this.campaign.save.taught) {
          this.campaign.save.taught = true;
          this.campaign.persist();
        }
        this.refreshScore();
      },
      event: event => this.onSimEvent(event),
      cleared: world => {
        const gained = this.campaign.waveCleared(world);
        this.sheetGain += gained;
        this.audio.play('wave');
        this.refreshScore();
        if (this.battle) this.battle.message = null;
        this.fx.announce(
          'Wave held!',
          gained > 0 ? `+${gained} points` : 'Build for the next one'
        );
      },
      finished: world => this.onSheetEnd(world),
    };
  }

  private enter(world: World): void {
    this.fx.reset();
    this.art.reset();
    this.battle = new Battle(world, this.hooks());
    this.screen = 'battle';
    this.focus = null;
    this.hover = null;
    this.ending = null;
    this.sheetGain = 0;
    this.keepHurt = 0;
    this.table.confirmScrap = false;
    this.audio.play('scratch');
  }

  private startSheet(endless: boolean): void {
    const saved = this.campaign.savedSheet();
    if (saved >= 0 && !this.table.confirmScrap) {
      this.table.confirmScrap = true;
      this.audio.play('nope');
      return;
    }
    const world = this.campaign.start(
      this.table.sheet,
      this.table.difficulty,
      endless,
      Math.floor(Math.random() * 0x7fffffff)
    );
    if (world) this.enter(world);
    else this.audio.play('nope');
  }

  private resumeSheet(): void {
    const world = this.campaign.resume();
    if (world) this.enter(world);
    else this.audio.play('nope');
  }

  private toTable(): void {
    if (this.battle) {
      this.campaign.checkpoint(this.battle.world);
      this.table.sheet = this.battle.world.mapIndex;
    }
    this.battle = null;
    this.screen = 'table';
    this.focus = null;
    this.hover = null;
    this.helpOpen = false;
  }

  private onSheetEnd(world: World): void {
    const result = this.campaign.finished(world);
    this.refreshScore();
    const gained = this.sheetGain + result.gained;
    this.ending = { result: { ...result, gained }, t: 0 };
    this.endGameOutcome = result.won ? 'completed' : 'died';
    this.audio.play(result.won || result.endless ? 'win' : 'lose');
  }

  private onSimEvent(event: SimEvent): void {
    this.fx.event(event);
    // Sounds come from the side of the sheet they are seen on.
    const pan = (x: number, y: number) => {
      const { grid } = this.arrangement;
      return (grid.x(x, y) - grid.board.x) / grid.board.w - 0.5;
    };
    if (event.t === 'shot') {
      this.audio.play(event.kind, 0.5, pan(event.x, event.y));
      return;
    }
    if (event.t === 'die') {
      const boss = ENEMIES[event.kind].boss;
      this.audio.play('sproing', boss ? 1 : 0.6, pan(event.x, event.y));
      return;
    }
    if (event.t === 'leak' && this.battle) {
      this.keepHurt = 0.6;
      this.campaign.leaked(this.battle.world);
    }
    const sound = EVENT_SOUND[event.t];
    if (sound) this.audio.play(sound);
  }

  // ---- Widgets -------------------------------------------------------------

  private get fingers(): boolean {
    return this.coarse || this.touch || this.tallHeight > 0;
  }

  private get arrangement(): Layout {
    if (this.tallHeight) return tallLayout(this.tallHeight);
    return this.fingers ? PHONE : DESK;
  }

  private canvasTall(): number {
    const height = this.canvas?.height ?? 0;
    return height > 600 ? height : 0;
  }

  /** The phone can be turned mid-run: the screen changes, the run does not. */
  private fit(): void {
    const tall = this.canvasTall();
    if (tall === this.tallHeight) return;
    this.tallHeight = tall;
    // Whatever was under a finger is somewhere else now.
    this.drag = null;
    this.sheetPress = null;
    this.pressed = null;
    this.hover = null;
    this.longInfo = false;
    this.dwell = 0;
    this.primed = false;
    this.desk = null;
    this.fx.reset();
    this.art.reset();
    this.layout();
  }

  private layout(): void {
    const env = {
      campaign: this.campaign,
      state: this.table,
      art: this.art,
      time: idleTime(this.time),
      choose: (sheet: number) => {
        this.table.sheet = sheet;
        this.table.confirmScrap = false;
        this.audio.play('pick');
      },
      setDifficulty: (difficulty: Difficulty) => {
        this.table.difficulty = difficulty;
        this.audio.play('pick');
      },
      start: (endless: boolean) => this.startSheet(endless),
      resume: () => this.resumeSheet(),
      openShop: () => {
        this.screen = 'shop';
        this.focus = null;
        this.audio.play('scratch');
      },
      closeShop: () => {
        this.screen = 'table';
        this.focus = 'shop';
        this.audio.play('scratch');
      },
      buy: (id: BlueprintId) => this.buy(id),
      help: () => this.toggleHelp(),
      touch: this.fingers,
    };
    if (this.screen === 'battle' && this.battle) {
      const hud: HudEnv = {
        battle: this.battle,
        art: this.art,
        time: idleTime(this.time),
        touch: this.fingers,
        layout: this.arrangement,
        hurt: this.keepHurt,
        toTable: () => this.toTable(),
        help: () => this.toggleHelp(),
      };
      this.widgets = this.tallHeight
        ? tallWidgets(hud)
        : this.fingers
          ? phoneWidgets(hud)
          : deskWidgets(hud);
    } else if (this.screen === 'shop') {
      this.widgets = this.tallHeight
        ? tallShop(env, this.tallHeight)
        : shopWidgets(env);
    } else {
      this.widgets = this.tallHeight
        ? tallTable(env, this.tallHeight)
        : tableWidgets(env);
    }
    if (this.helpOpen) {
      this.widgets = this.tallHeight
        ? tallHelp(this.tallHeight, () => this.toggleHelp())
        : this.helpWidgets();
    }
  }

  /** The first press chooses a blueprint; pressing it again, or Buy, pays. */
  private buy(id: BlueprintId): void {
    if (this.table.blueprint !== id) {
      this.table.blueprint = id;
      this.audio.play('pick');
      return;
    }
    const outcome = this.campaign.buy(id);
    this.audio.play(outcome.ok ? 'fuse' : 'nope');
    this.refreshScore();
  }

  private toggleHelp(): void {
    this.helpOpen = !this.helpOpen;
    this.focus = this.helpOpen ? 'help-close' : null;
    this.audio.play('scratch');
  }

  private helpWidgets(): Widget[] {
    const rows: Array<[string, string]> = this.fingers
      ? [
          ['Lay', 'Drag a block on, then tap Lay it'],
          ['Turn', 'Tap Turn, or tap the block again'],
          ['Aside', 'Hold a block, tap the dashed slot'],
          ['Towers', 'Tap a block you laid'],
          ['Study', 'Hold anything to read about it'],
        ]
      : [
          ['Lay', '1-4 picks (E steps), aim, click or Space'],
          ['Turn', 'R or right click'],
          ['Aside', 'T, or click the dashed slot'],
          ['Towers', 'Click a block, then 1-6. U I upgrade, C sell, V aim'],
          ['Clock', 'G march, F speed, H hold, Z undo, X back'],
        ];
    const panelWidget: Widget = {
      id: 'help-panel',
      x: 0,
      y: 0,
      w: 800,
      h: 600,
      draw: ctx => {
        ctx.fillStyle = 'rgba(8,14,30,0.78)';
        ctx.fillRect(0, 0, 800, 600);
        panel(ctx, 50, 60, 700, 480, 16);
        text(ctx, 'How to hold the box', 400, 100, {
          size: 32,
          weight: 800,
          face: 'display',
          align: 'center',
        });
        const rules = [
          'Toys walk the shortest open way. Make it long.',
          'You may never seal the way completely.',
          'Six blocks in a line fuse into a bastion.',
        ];
        rules.forEach((rule, i) =>
          text(ctx, rule, 400, 144 + i * 30, {
            size: 21,
            align: 'center',
            color: C.brass,
          })
        );
        rows.forEach(([name, value], i) => {
          const y = 252 + i * 41;
          text(ctx, name, 80, y, { size: 21, weight: 800 });
          text(ctx, value, 200, y, { size: 20, weight: 600, max: 530 });
        });
      },
    };
    return [
      panelWidget,
      button('help-close', 310, 444, 180, 92, {
        label: 'Got it',
        size: 24,
        tone: 'go',
        press: () => this.toggleHelp(),
      }),
    ];
  }

  // ---- Input ---------------------------------------------------------------

  private onSheet(x: number, y: number): [number, number] | null {
    const layout = this.arrangement;
    return layout.grid.at(sheetX(layout, x), sheetY(layout, y));
  }

  /** How far above the finger a carried block is aimed. */
  private lift(battle: Battle): number {
    const layout = this.arrangement;
    const piece = battle.heldPiece();
    if (!layout.tall || !piece) return FINGER_LIFT;
    const shape = orient(piece.shape, piece.rot);
    const [gc, gr] = grip(shape);
    // The whole piece rides clear, however far it hangs below its grip.
    const below = Math.max(
      ...shape.map(([c, r]) => layout.grid.dir(c - gc, r - gr)[1])
    );
    return (below + 1.2) * CELL * layout.scale;
  }

  private read(dt: number): void {
    const { tracker } = this;
    tracker.update(this.services.input, KEYS, dt);
    const down = tracker.pointerDown();
    // Whatever is held as the run begins is not a press on the first screen.
    if (!this.primed) {
      if (!down && !KEYS.some(k => tracker.isDown(k))) this.primed = true;
      return;
    }
    const at = tracker.pointerPosition();
    this.touch = tracker.isTouch();
    const moved =
      Math.abs(at.x - this.pointer.x) > 1 ||
      Math.abs(at.y - this.pointer.y) > 1;
    this.pointer = at;
    if (moved || tracker.pointerJustPressed()) this.keyboard = false;

    if (this.ending) {
      this.readEnding();
      return;
    }
    this.readPointer(dt, moved);
    this.readKeys();
    if (tracker.rightJustPressed()) this.battle?.rotate();
  }

  private readEnding(): void {
    if (!this.ending || this.ending.t < 1.2) return;
    const { tracker } = this;
    if (
      tracker.pointerJustPressed() ||
      tracker.anyJustPressed(['Space', 'Enter', 'KeyX'])
    ) {
      this.ending.t = ENDING_SECONDS;
    }
  }

  private press(widget: Widget): void {
    widget.press?.();
  }

  private readPointer(dt: number, moved: boolean): void {
    const { tracker, battle } = this;
    const at = this.pointer;
    const under = this.keyboard
      ? undefined
      : widgetAt(this.widgets, at.x, at.y);
    const cell =
      battle && this.screen === 'battle' && !this.helpOpen
        ? this.onSheet(at.x, at.y)
        : null;
    // The crest choice lies over the sheet.
    const sheet = battle?.world.pending ? null : cell;

    // A lifted finger is over nothing: leave the studied card where it is.
    const resting = this.touch && !tracker.pointerDown() && this.longInfo;
    const hover = resting ? this.hover : under?.info ? under.id : null;
    if (hover !== this.hover) {
      this.hover = hover;
      this.dwell = 0;
      this.longInfo = false;
    } else {
      this.dwell += dt;
    }

    if (tracker.longPressed() && under?.info) this.longInfo = true;

    if (tracker.pointerJustPressed()) {
      this.pressed = null;
      this.longInfo = false;
      const slot = under?.press ? this.slotPiece(under.id) : null;
      if (under && slot !== null) {
        // Picking up happens at once, so the block can be dragged out.
        const already =
          battle?.selection.kind === 'piece' && slot === battle.selection.uid;
        this.pressed = already ? under.id : null;
        if (!already) this.press(under);
        this.drag = { out: false };
      } else if (under?.press) {
        this.pressed = under.id;
      } else if (sheet && battle) {
        // Upright, a finger on the sheet may be about to carry the block, so
        // a tap acts when it lifts.
        const carrying =
          this.touch &&
          !!this.arrangement.tall &&
          battle.selection.kind === 'piece';
        if (carrying) this.sheetPress = { x: at.x, y: at.y, cell: sheet };
        else this.pressSheet(sheet);
      }
    }

    const press = this.sheetPress;
    if (
      press &&
      tracker.pointerDown() &&
      Math.hypot(at.x - press.x, at.y - press.y) > TAP_SLOP
    ) {
      this.sheetPress = null;
      this.drag = { out: false };
    }

    // Holding a block and moving: it follows.
    if (battle && battle.selection.kind === 'piece' && !battle.world.pending) {
      if (this.drag && tracker.pointerDown()) {
        // Nothing moves until the block is pulled out of the drawer.
        const pulled = at.y < this.arrangement.footY;
        const lifted = this.touch ? at.y - this.lift(battle) : at.y;
        const target = pulled ? this.onSheet(at.x, lifted) : null;
        if (target) {
          battle.aimAt(...target);
          this.drag.out = true;
        }
      } else if (!this.touch && sheet && moved) {
        battle.aimAt(...sheet);
      } else if (
        this.touch &&
        !this.arrangement.tall &&
        sheet &&
        tracker.pointerDown() &&
        !this.drag &&
        moved
      ) {
        battle.aimAt(...sheet);
      }
    }

    if (tracker.pointerJustReleased()) {
      if (this.sheetPress) {
        const { cell: tapped } = this.sheetPress;
        this.sheetPress = null;
        if (battle?.selection.kind === 'piece') this.pressSheet(tapped);
      } else if (this.drag) {
        const out = this.drag.out;
        this.drag = null;
        // A mouse drag lays where it lets go; a finger confirms first.
        if (out && !this.touch && sheet) battle?.place();
        else if (!out && this.pressed && under?.id === this.pressed) {
          this.press(under);
        }
      } else if (this.pressed && under && under.id === this.pressed) {
        if (!(this.longInfo && this.touch)) this.press(under);
      }
      this.pressed = null;
      // What was held to be read stays up until the next touch.
      if (this.touch && !this.longInfo) this.hover = null;
    }
  }

  /**
   * The block a press on this widget would pick up. The shelf only picks up
   * when nothing from the drawer is waiting to be set on it.
   */
  private slotPiece(id: string): number | null {
    const battle = this.battle;
    if (!battle) return null;
    const { hand, shelf } = battle.world;
    if (id.startsWith('hand')) return hand[Number(id.slice(4))]?.uid ?? null;
    const held = battle.heldPiece();
    return id === 'shelf' && shelf && (!held || held === shelf)
      ? shelf.uid
      : null;
  }

  private pressSheet([col, row]: [number, number]): void {
    const battle = this.battle as Battle;
    if (battle.selection.kind !== 'piece') {
      battle.press(col, row);
      return;
    }
    if (!this.touch) {
      battle.aimAt(col, row);
      battle.place();
      return;
    }
    // By finger: the first tap shows it, a tap on the block itself lays it.
    const cell = row * COLS + col;
    if (battle.ghost()?.cells.includes(cell)) battle.place();
    else battle.aimAt(col, row);
  }

  private moveFocus(direction: Direction): void {
    this.focus = spatialNext(this.widgets, this.focus, direction);
    this.hover = null;
    this.dwell = 0;
    this.audio.play('pick', 0.3);
  }

  private readKeys(): void {
    const { tracker, battle } = this;
    const arrow = Object.keys(ARROWS).find(k => tracker.justPressed(k));
    const confirm = tracker.anyJustPressed(['Space', 'Enter']);
    const back = tracker.anyJustPressed(['KeyX', 'Backspace']);
    if (KEYS.some(k => tracker.justPressed(k))) this.keyboard = true;

    if (this.screen !== 'battle' || !battle || this.helpOpen) {
      if (arrow) this.moveFocus(ARROWS[arrow]);
      if (confirm) this.pressFocused();
      if (back) {
        if (this.helpOpen) this.toggleHelp();
        else if (this.screen === 'shop') {
          this.screen = 'table';
          this.focus = 'shop';
        }
      }
      return;
    }

    if (battle.world.pending) {
      if (arrow) this.moveFocus(ARROWS[arrow]);
      if (!this.focus?.startsWith('crest') && arrow) this.focus = 'crest0';
      if (tracker.justPressed('Digit1'))
        battle.crest(battle.world.pending.offers[0]);
      else if (tracker.justPressed('Digit2')) {
        battle.crest(battle.world.pending.offers[1]);
      } else if (confirm) {
        if (this.focus?.startsWith('crest')) this.pressFocused();
        else this.focus = 'crest0';
      }
      return;
    }

    if (tracker.justPressed('KeyG')) battle.march();
    if (tracker.justPressed('KeyF')) battle.setSpeed();
    if (tracker.justPressed('KeyH')) battle.hold();
    if (tracker.justPressed('KeyZ')) battle.undo();
    if (tracker.anyJustPressed(['KeyR', 'KeyQ'])) battle.rotate();
    if (tracker.justPressed('KeyE')) battle.nextPiece();
    if (tracker.justPressed('KeyT')) battle.setAside();
    if (tracker.justPressed('KeyU')) {
      // With a block in hand there is nothing to upgrade: it is set aside.
      if (battle.heldPiece()) battle.setAside();
      else battle.improve(false);
    }
    if (tracker.justPressed('KeyI')) battle.improve(true);
    if (tracker.justPressed('KeyC')) battle.sell();
    if (tracker.justPressed('KeyV')) battle.cycleAim();

    const inShop = battle.selection.kind === 'cell' && !battle.tower();
    for (let i = 0; i < 6; i++) {
      if (!tracker.justPressed(`Digit${i + 1}`)) continue;
      if (inShop) battle.build(TOWER_KINDS[i]);
      else battle.pick(i);
    }

    if (back) {
      this.focus = null;
      if (battle.selection.kind !== 'none' || battle.hammering) battle.clear();
    }
    // Focus on the bench steers its buttons; otherwise the arrows move on paper.
    if (this.focus && !this.widgets.some(w => w.id === this.focus && w.press)) {
      this.focus = null;
    }
    if (arrow) {
      if (this.focus) this.moveFocus(ARROWS[arrow]);
      else {
        const [sx, sy] = {
          left: [-1, 0],
          right: [1, 0],
          up: [0, -1],
          down: [0, 1],
        }[ARROWS[arrow]];
        // The arrows move it the way they point, however the sheet is turned.
        const [dc, dr] = this.arrangement.grid.fieldDir(sx, sy);
        if (battle.selection.kind === 'cell') battle.clear();
        battle.nudge(dc, dr);
      }
    }
    if (confirm) {
      if (this.focus) this.pressFocused();
      else if (battle.selection.kind === 'piece') {
        if (battle.aimed) battle.place();
        else battle.aimed = true;
      } else {
        battle.press(...battle.aim);
        // On a block, step straight onto the bench.
        const chosen = battle.selection as { kind: string; cell?: number };
        if (chosen.kind === 'cell') {
          this.layout();
          const id = towerAt(battle.world, chosen.cell as number)
            ? this.widgets.find(w => w.press && /^up|^aim/.test(w.id))?.id
            : 'buy-pegger';
          this.focus = id ?? null;
        }
      }
    }
  }

  private pressFocused(): void {
    const widget = this.widgets.find(w => w.id === this.focus);
    if (widget?.press) this.press(widget);
    else {
      // The first press shows where the keys are: on the way into play, not on "?".
      const open = this.widgets.filter(w => w.press).map(w => w.id);
      this.focus =
        ['resume', 'start'].find(id => open.includes(id)) ?? open[0] ?? null;
    }
  }

  // ---- Time ----------------------------------------------------------------

  protected runPhase(): RunPhase {
    if (this.ending) return 'decided';
    return this.screen === 'battle' && !this.helpOpen ? 'play' : 'menu';
  }

  protected onUpdate(dt: number): void {
    this.fit();
    this.time += dt;
    this.audio.update(dt);
    // Input is judged against the buttons as last drawn.
    this.read(dt);
    if (!this.isRunning) return;

    const battle = this.battle;
    if (battle && this.screen === 'battle' && !this.helpOpen) {
      battle.update(dt);
      this.tick(battle, dt);
    }
    this.fx.update(dt);
    this.keepHurt = Math.max(0, this.keepHurt - dt);
    if (this.ending) {
      this.ending.t += dt;
      if (this.ending.t >= ENDING_SECONDS) {
        this.finishRun();
        return;
      }
    }
    this.layout();
  }

  /** The workshop clock ticks faster as toys close on the box. */
  private tick(battle: Battle, dt: number): void {
    const world = battle.world;
    if (world.phase !== 'wave' || battle.held || world.pending) return;
    let nearest = 30;
    for (const e of world.enemies) {
      if (e.alive) nearest = Math.min(nearest, distanceLeft(world, e));
    }
    const low = 1 - world.keepHp / world.keepMax;
    const danger = Math.max(0, Math.min(1, (10 - nearest) / 10 + low * 0.3));
    this.audio.heartbeat(dt, danger);
  }

  // ---- Drawing -------------------------------------------------------------

  private deskLayer(): Layer {
    if (!this.desk) {
      const height = this.tallHeight || 600;
      this.desk = makeLayer(
        800,
        height,
        this.tallHeight ? this.backing : 2,
        true
      );
      woodGrain(this.desk.ctx, 0, 0, 800, height, C.desk, 3, 0.22);
    }
    return this.desk;
  }

  private hoveredToy(world: World): Enemy | null {
    if (this.keyboard) return null;
    const layout = this.arrangement;
    const x = sheetX(layout, this.pointer.x);
    const y = sheetY(layout, this.pointer.y);
    let best: Enemy | null = null;
    let near = 0.6 * CELL;
    for (const e of world.enemies) {
      const d = Math.hypot(
        layout.grid.x(e.x, e.y) - x,
        layout.grid.y(e.x, e.y) - y
      );
      if (e.alive && d < near) {
        near = d;
        best = e;
      }
    }
    return best;
  }

  private view(battle: Battle): BoardView {
    const world = battle.world;
    const ghost = battle.ghost();
    const selection = battle.selection;
    let range: number | null = null;
    const shown = this.widgets.find(
      w => w.id === (this.keyboard ? this.focus : this.hover)
    );
    if (selection.kind === 'cell') {
      const tower = towerAt(world, selection.cell);
      range =
        shown?.info?.range ??
        (tower ? effectiveStats(world, tower).range : null);
    }
    const cursor =
      this.keyboard && !this.focus && selection.kind !== 'piece'
        ? battle.aim
        : battle.hammering && this.onSheet(this.pointer.x, this.pointer.y);
    return {
      time: this.time,
      ghost: ghost && {
        cells: ghost.cells,
        paint: ghost.piece.paint,
        ok: ghost.check.ok,
        field: ghost.check.ok ? ghost.check.field : null,
      },
      selected: selection.kind === 'cell' ? selection.cell : null,
      range,
      cursor: cursor || null,
      hovered: this.hoveredToy(world),
      keepHurt: this.keepHurt,
      hammering: battle.hammering,
      bold: this.arrangement.touch,
      grid: this.arrangement.grid,
      // Still layers are painted at the size they are shown.
      detail: this.arrangement.tall
        ? Math.max(1, Math.min(2.5, this.arrangement.scale * this.backing))
        : 2,
      band: this.band(),
    };
  }

  /** The tall canvas between what is coming and the buttons, in sheet pixels. */
  private band(): BoardView['band'] {
    const layout = this.arrangement;
    const { tall } = layout;
    if (!tall) return null;
    const top = tall.strip.y + tall.strip.h;
    // The buttons' backing starts a little above the first row of them.
    const foot = tall.row.y - 8;
    return {
      x: sheetX(layout, 0),
      y: sheetY(layout, top),
      w: 800 / layout.scale,
      h: (foot - top) / layout.scale,
    };
  }

  /** The board and the verdict, with no buttons, coaching or key hints. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.fit();
    this.backing = backingScale(ctx);
    this.fx.grid = this.arrangement.grid;
    const over = !this.isRunning;
    const battle = this.screen === 'battle' ? this.battle : null;
    const layout = this.arrangement;
    let toy: Enemy | null = null;
    if (battle) {
      const view = this.view(battle);
      toy = view.hovered;
      // The sheet's own layer covers the canvas until it is moved aside. A
      // tall screen's picture brings its own desk.
      if (layout === PHONE) blit(ctx, this.deskLayer(), 0, 0);
      ctx.save();
      ctx.translate(layout.dx, layout.dy);
      ctx.scale(layout.scale, layout.scale);
      this.fx.shake.apply(ctx);
      this.art.draw(ctx, battle.world, view, this.fx);
      ctx.restore();
    } else {
      blit(ctx, this.deskLayer(), 0, 0);
    }
    const active = this.keyboard ? this.focus : this.hover;
    for (const w of this.widgets) {
      if (!over || !w.press) w.draw(ctx, w.id === active && !!w.press);
    }
    if (!over && this.keyboard && this.focus) {
      const w = this.widgets.find(other => other.id === this.focus);
      if (w) frame(ctx, w.x - 3, w.y - 3, w.w + 6, w.h + 6, 9, '#ffffff', 3);
    }
    if (battle) {
      ctx.save();
      ctx.translate(layout.dx, layout.dy);
      ctx.scale(layout.scale, layout.scale);
      this.art.drawHurt(ctx, this.keepHurt);
      ctx.restore();
      if (!over) {
        this.drawCoach(ctx, battle);
        this.drawMessage(ctx, battle);
      }
    }
    if (!over) this.drawInfo(ctx, toy);
    if (this.ending) this.drawEnding(ctx, this.ending);
  }

  /** The card explaining whatever is being studied. */
  private drawInfo(ctx: CanvasRenderingContext2D, toy: Enemy | null): void {
    if (this.ending || this.helpOpen) return;
    const id = this.keyboard ? this.focus : this.hover;
    const widget = this.widgets.find(w => w.id === id);
    const patient = this.keyboard || this.longInfo || this.dwell > 0.3;
    const layout = this.arrangement;
    const battle = this.battle;
    if (widget?.info && patient && !(this.touch && !this.longInfo)) {
      const picked = battle?.selection;
      let ringed: { x: number; y: number } | undefined;
      if (layout.touch && widget.info.range && picked?.kind === 'cell') {
        const [x, y] = cellCentre(layout, picked.cell);
        ringed = { x, y };
      }
      infoCard(ctx, widget.info, widget, layout, ringed);
      return;
    }
    const onButton =
      !!widget?.press && contains(widget, this.pointer.x, this.pointer.y);
    if (!toy || !battle || onButton) return;
    const r = ENEMIES[toy.kind].size * CELL + 6;
    const anchor = {
      x: screenX(layout, layout.grid.x(toy.x, toy.y) - r),
      y: screenY(layout, layout.grid.y(toy.x, toy.y) - r),
      w: r * 2,
      h: r * 2,
    };
    infoCard(ctx, enemyInfo(toy.kind, toy), anchor, layout);
  }

  /** The first sheet teaches by pointing at the next thing to do. */
  private coach(battle: Battle): CoachStep | null {
    const world = battle.world;
    if (this.campaign.save.taught || world.wave > 0 || this.helpOpen)
      return null;
    if (world.phase !== 'build' || world.pending) return null;
    const busy = battle.selection.kind !== 'none';
    const used = world.blocks.filter(b => b && b.piece > 0).length;
    const layout = this.arrangement;
    const { tall } = layout;
    /** Point down at the top of a widget, wherever this screen has it. */
    const at = (id: string, say: string): CoachStep | null => {
      const w = this.widgets.find(o => o.id === id);
      if (!w) return null;
      if (!tall) return { say, x: w.x + w.w / 2, y: w.y - 40, tail: 'down' };
      // Upright the buttons stack, so it points from the foot of the sheet,
      // clear of the toy box in the middle of it.
      const x = id === 'march' ? 610 : w.x + w.w / 2;
      return { say, x, y: tall.map.y + tall.map.h - 46, tail: 'down' };
    };
    /** With nothing to point at: the sheet's near corner, off the doors. */
    const corner = (say: string): CoachStep | null =>
      tall
        ? { say, x: tall.map.x + 150, y: tall.map.y + 60, tail: 'none' }
        : null;
    if (world.towers.length === 0) {
      // Mid-placement the block itself is the lesson.
      if (used > 0 && battle.selection.kind === 'piece') return null;
      if (used === 0) {
        if (battle.selection.kind !== 'piece') {
          return at('hand0', 'Pick up a block');
        }
        // Upright, the words leave once the block is on the sheet.
        if (tall) {
          return battle.aimed ? null : corner('Lay it across\nthe dotted way');
        }
        return {
          say: 'Lay it across the dotted way',
          x: screenX(layout, 240),
          y: screenY(layout, 190),
          tail: 'down',
        };
      }
      if (battle.selection.kind === 'cell') {
        // Once a card is being read, the lesson gets out of its way.
        const reading = this.keyboard ? this.focus : this.hover;
        if (reading?.startsWith('buy-')) return null;
        // High on the right, over bare paper.
        const x = layout.touch ? 490 : 520;
        return (
          corner('Choose\na tower') ?? {
            say: 'Choose a tower',
            x,
            y: 108,
            tail: 'none',
          }
        );
      }
      return this.besideBlock(
        world,
        this.fingers ? 'Tap your block' : 'Click your block'
      );
    }
    // Not while the bench is open: it would cover its buttons.
    return busy ? null : at('march', 'Now let them march!');
  }

  /**
   * A callout on the block the player just laid, above or below it, whichever
   * hides less of what is already on the sheet.
   */
  private besideBlock(world: World, say: string): CoachStep | null {
    const mine = world.blocks.flatMap((b, i) => (b && b.piece > 0 ? [i] : []));
    if (!mine.length) return null;
    const layout = this.arrangement;
    const { grid } = layout;
    // Columns and rows as the player sees them.
    const col = (cell: number) =>
      Math.round((grid.left(cell) - grid.board.x) / CELL);
    const row = (cell: number) =>
      Math.round((grid.top(cell) - grid.board.y) / CELL);
    const side = (tail: 'down' | 'up') => {
      const rows = mine.map(row);
      const edge = tail === 'down' ? Math.min(...rows) : Math.max(...rows);
      const cols = mine.filter(c => row(c) === edge).map(col);
      const mid = (Math.min(...cols) + Math.max(...cols) + 1) / 2;
      // The two rows of squares the callout and its tail would lie over.
      const near = tail === 'down' ? [edge - 2, edge - 1] : [edge + 1, edge + 2];
      let hidden = 0;
      for (let cell = 0; cell < world.blocks.length; cell++) {
        if (!near.includes(row(cell))) continue;
        if (Math.abs(col(cell) + 0.5 - mid) > 2.5) continue;
        if (world.blocks[cell] || world.layout.terrain[cell] !== 'paper') hidden++;
      }
      const fits = tail === 'down' ? edge > 0 : edge + 1 < grid.rows;
      const top = grid.board.y + (tail === 'down' ? edge : edge + 1) * CELL;
      const gap = layout.tall ? 54 : 34;
      const y = screenY(layout, top) + (tail === 'down' ? -gap : gap);
      return {
        hidden: fits ? hidden : Infinity,
        step: {
          say,
          x: screenX(layout, grid.board.x + mid * CELL),
          y,
          tail,
        } as CoachStep,
      };
    };
    const above = side('down');
    const below = side('up');
    return below.hidden < above.hidden ? below.step : above.step;
  }

  /** The lowest a card may reach and leave the sheet's small print readable. */
  private overSmallPrint(): number {
    const { grid, scale } = this.arrangement;
    const { board } = grid;
    return screenY(this.arrangement, board.y + board.h) - 48 * scale;
  }

  private drawCoach(ctx: CanvasRenderingContext2D, battle: Battle): void {
    const step = this.coach(battle);
    if (!step) return;
    const bob = Math.sin(idleTime(this.time) * 6) * 4;
    const tall = !!this.arrangement.tall;
    const size = tall ? 34 : 21;
    const line = size + 8;
    const lines = step.say.split('\n');
    const h = (tall ? 60 : 40) + (lines.length - 1) * line;
    const half = h / 2;
    ctx.font = `bold ${size}px sans-serif`;
    const wide = Math.max(...lines.map(l => ctx.measureText(l).width));
    const w = Math.max(180, wide + 44);
    const x = Math.max(6, Math.min(794 - w, step.x - w / 2));
    const clear = this.overSmallPrint();
    const sheet = clear + 48 * this.arrangement.scale;
    // A card resting on the foot of the sheet steps up off the small print.
    const onPrint = step.y + half > clear && step.y - half < sheet;
    const y = (onPrint ? clear - half - 4 : step.y) + bob;
    box(ctx, x, y - half, w, h, 10, C.cream);
    frame(ctx, x, y - half, w, h, 10, C.woodDark, 2);
    lines.forEach((words, i) =>
      text(ctx, words, x + w / 2, y + 1 + (i - (lines.length - 1) / 2) * line, {
        size,
        weight: 800,
        color: C.ink,
        align: 'center',
      })
    );
    if (step.tail !== 'none') {
      const way = step.tail === 'down' ? 1 : -1;
      ctx.fillStyle = C.cream;
      ctx.beginPath();
      ctx.moveTo(step.x - 12, y + way * (half - 1));
      ctx.lineTo(step.x + 12, y + way * (half - 1));
      ctx.lineTo(step.x, y + way * (half + 14));
      ctx.fill();
    }
  }

  private drawMessage(ctx: CanvasRenderingContext2D, battle: Battle): void {
    const message = battle.message;
    if (!message || this.ending) return;
    // With a block in hand the path preview matters more than old news.
    if (!message.bad && battle.selection.kind === 'piece') return;
    // The banner has the sheet to itself.
    if (!message.bad && this.fx.announcing) return;
    const layout = this.arrangement;
    const { tall } = layout;
    const size = tall ? 32 : 21;
    const h = tall ? 54 : 36;
    ctx.font = `bold ${size}px sans-serif`;
    const { board } = layout.grid;
    const mid = screenX(layout, board.x + board.w / 2);
    const w = Math.min(tall ? 760 : 560, ctx.measureText(message.text).width + 60);
    const x = mid - w / 2;
    const y = this.overSmallPrint() - h;
    ctx.globalAlpha = message.t > 2.1 ? Math.max(0, (2.6 - message.t) * 2) : 1;
    box(ctx, x, y, w, h, 9, 'rgba(20,10,6,0.9)');
    frame(ctx, x, y, w, h, 9, message.bad ? C.bad : C.brass, 2);
    text(ctx, message.text, mid, y + h / 2 + 1, {
      size: size - 1,
      color: message.bad ? '#ffb3a8' : C.cream,
      align: 'center',
      max: w - 24,
    });
    ctx.globalAlpha = 1;
  }

  /** The sheet's verdict, kept high so the run summary can sit beneath. */
  private drawEnding(ctx: CanvasRenderingContext2D, ending: Ending): void {
    const { result, t } = ending;
    const grow = Math.min(1, t * 3);
    const height = this.tallHeight || 600;
    // Upright, the shell shrinks the picture under its summary: all is larger.
    const k = this.tallHeight ? 1.5 : 1;
    const won = result.won || result.endless;
    ctx.fillStyle = `rgba(6,10,24,${0.55 * grow})`;
    ctx.fillRect(0, 0, 800, height);
    const y = (this.tallHeight ? height * 0.16 : 70) - (1 - grow) * 60;
    ctx.globalAlpha = grow;
    const pw = Math.min(776, 480 * k);
    const left = 400 - pw / 2;
    panel(ctx, left, y, pw, 250 * k, 18);
    const title = result.endless
      ? 'The night is over'
      : result.won
        ? 'Sheet held!'
        : 'The box is raided';
    text(ctx, title, 400, y + 48 * k, {
      size: 40 * k,
      weight: 800,
      face: 'display',
      align: 'center',
      color: won ? C.cream : C.bad,
      max: pw - 40,
    });
    if (result.won && !result.endless) {
      for (let i = 0; i < 3; i++) {
        const at = t - 0.45 - i * 0.35;
        const earned = i < result.stars && at > 0;
        const pop = earned ? 1 + Math.max(0, 0.6 - at * 3) : 1;
        star(
          ctx,
          400 + (i - 1) * 90 * k,
          y + (126 - (i === 1 ? 10 : 0)) * k,
          36 * k * pop,
          earned ? C.brass : '#5a3f2b',
          C.ink
        );
      }
    } else {
      const world = this.battle?.world;
      const waves = world ? MAPS[world.mapIndex].waves.length : 0;
      const line = result.endless
        ? `${result.wavesCleared} waves held`
        : `Held ${result.wavesCleared} of ${waves} waves`;
      text(ctx, line, 400, y + 122 * k, {
        size: 28 * k,
        align: 'center',
        max: pw - 40,
      });
    }
    text(ctx, `+${result.gained} points`, 400, y + 190 * k, {
      size: 30 * k,
      weight: 800,
      color: C.brass,
      align: 'center',
    });
    const note = result.newStars
      ? `${result.newStars} new ${result.newStars > 1 ? 'stars' : 'star'} for blueprints`
      : result.gained
        ? 'Saved to your desk'
        : 'Beat your best to earn more';
    wrap(ctx, note, pw - 30, 22 * k, 700)
      .slice(0, 1)
      .forEach(line =>
        text(ctx, line, 400, y + 224 * k, {
          size: 22 * k,
          color: C.creamDim,
          align: 'center',
          max: pw - 30,
        })
      );
    ctx.globalAlpha = 1;
    if (won) this.drawConfetti(ctx, t, height);
  }

  /** Cogs and stars rain on a sheet that held. */
  private drawConfetti(
    ctx: CanvasRenderingContext2D,
    t: number,
    height: number
  ): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < 46; i++) {
      // A fixed scatter: no dice are thrown while drawing.
      const x = ((i * 173) % 781) + 10;
      const speed = 190 + ((i * 97) % 170);
      const y = -40 - ((i * 59) % 260) + t * speed;
      if (y < -20 || y > height) continue;
      const sway = Math.sin(t * 4 + i) * 14;
      if (i % 3 === 0) {
        star(ctx, x + sway, y, 9 + (i % 5), C.brass, C.ink);
      } else {
        cog(ctx, x + sway, y, 7 + (i % 6), t * 5 + i, i % 2 ? C.cream : C.brass);
      }
    }
  }
}

/** The canvas's own pixels per game unit, on a surface that reports logical. */
function backingScale(ctx: CanvasRenderingContext2D): number {
  try {
    const a = CanvasRenderingContext2D.prototype.getTransform.call(ctx).a;
    return a > 1 ? Math.min(2, a) : 1;
  } catch {
    return 1;
  }
}

// RUSTLINE: the cabinet. Owns the menus, the fixed-step loop and the run; the
// rules live in sim/, the pictures in render/ and ui/.

import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import type { GameManifest, RunPhase } from '@/lib/types';
import { SoundDirector } from './audio/director';
import { MAX_FRAME, STEP } from './core/constants';
import { STAGES } from './content';
import { advance, bankScrap, newRun, RUSH, settle, worldFor, type Run, type Tally } from './meta/run';
import { parseSave, type RustlineSave, type UpgradeId } from './meta/save';
import { buyUpgrade, pickMod, pickSecondary } from './meta/workshop';
import { clearSprites } from './render/cache';
import { card, drawCard } from './render/cards';
import { Effects } from './render/fx';
import { drawHud, type HudState } from './render/hud';
import { drawTallHud } from './render/hudTall';
import { layoutFor, type Layout } from './render/layout';
import { SceneRenderer } from './render/scene';
import { ALLY } from './render/palette';
import type { DifficultyId, Intent, ModeId, ModId, RunnerId, SimEvent, StageId, WeaponId, World } from './sim/types';
import { stepWorld } from './sim/world';
import { FreshKeys } from './ui/keys';
import { Menu, type Screen } from './ui/menu';
import type { UiModel } from './ui/model';
import { releaseBackdrops } from './render/backgrounds';
import { briefScreen } from './ui/screens/brief';
import { resultsScreen } from './ui/screens/results';
import { stagesScreen } from './ui/screens/stages';
import { tallBrief, tallCaption, tallFinal, tallResults, tallStages, tallTitle, tallWorkshop } from './ui/screens/tall';
import { titleScreen } from './ui/screens/title';
import { workshopCaption, workshopScreen } from './ui/screens/workshop';
import { footer } from './ui/widgets';

export type View = 'title' | 'stages' | 'brief' | 'workshop' | 'play' | 'results';

const BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ'],
  fire: ['KeyJ', 'KeyX'],
  dash: ['KeyL', 'KeyC', 'ShiftLeft'],
  melee: ['KeyK', 'KeyV'],
  swap: ['KeyQ', 'KeyE'],
  lock: ['KeyF', 'KeyI'],
} as const;

const CODES: readonly string[] = Object.values(BINDINGS).flat();

/** Seconds a finished stage stays on screen before the tally. */
const CLEAR_HOLD = 2.6;
const OVER_HOLD = 1.6;

export class SideScrollGame extends BaseGame {
  manifest: GameManifest = {
    id: 'side-scroll-action',
    title: 'Side-Scroll Action',
    thumbnail: '/games/side-scroll-action/side-scroll-action-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 250,
    tier: 4,
    category: 'Action',
    tagline: 'Run-and-gun, left to right',
    description: 'Run and gun down the last iron road: four stages, eight bosses.',
  };

  protected renderBaseHud = false;

  private readonly store = new GameSave<RustlineSave>('side-scroll-action', parseSave);
  private save: RustlineSave = parseSave(null);
  private view: View = 'title';
  private mode: ModeId = 'campaign';
  private stage: StageId = 'yard';
  private workshopFrom: View = 'title';
  /** Which half of the workshop an upright phone is showing. */
  private tab: 'plates' | 'guns' = 'plates';
  private world: World | null = null;
  private run: Run | null = null;
  /** The run as it stood when the current stage began, for retries. */
  private stageStart: Run | null = null;
  private tally: Tally | null = null;
  private screen: Screen | null = null;

  private readonly menu = new Menu();
  private readonly press = new PressTracker();
  private readonly keys = new FreshKeys();
  private readonly fx = new Effects();
  private readonly scene = new SceneRenderer();
  private director!: SoundDirector;

  private pending = { jump: false, dash: false, melee: false, swap: false };
  private accumulator = 0;
  private age = 0;
  private clock = 0;
  private endTimer = 0;
  private shownScore = 0;
  private bossGhost = 1;
  private coarse = false;
  private metrics = this.freshMetrics();

  private freshMetrics() {
    return {
      rustline_stages: 0,
      rustline_bosses: 0,
      rustline_flawless: 0,
      rustline_parries: 0,
      rustline_tags: 0,
      rustline_chain: 0,
      rustline_campaign: 0,
      rustline_rush: 0,
      rustline_ironline: 0,
      max_combo: 0,
    };
  }

  protected onInit(): void {
    this.endGameSound = null;
    this.save = this.store.load();
    this.director = new SoundDirector(
      (recipe, options) => this.services.audio.playSfx?.(recipe, options),
      (recipe, options) => this.services.audio.playLoop?.(recipe, options)
    );
    // The same test the shell uses to show its touch buttons, so prompts name them.
    this.coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse), (max-width: 640px)').matches === true;
    this.extendedGameData = this.metrics;
    this.keys.attach();
    this.open('title');
  }

  protected onRestart(): void {
    this.world = null;
    this.run = null;
    this.stageStart = null;
    this.tally = null;
    this.metrics = this.freshMetrics();
    this.extendedGameData = this.metrics;
    this.endGameOutcome = 'died';
    this.fx.reset();
    this.director.reset();
    this.releaseInput();
    this.save = this.store.load();
    // Straight back to the briefing: one press rides the same line again.
    this.open(this.view === 'title' ? 'title' : 'brief');
  }

  protected onPause(): void {
    this.releaseInput();
  }

  protected onResume(): void {
    this.releaseInput();
  }

  protected onDestroy(): void {
    this.keys.detach();
    this.fx.reset();
    releaseBackdrops();
    clearSprites();
    this.world = null;
  }

  protected onGameEnd(): void {
    // Ending a run mid-stage keeps the salvage already picked up.
    if (this.view === 'play' && this.world && bankScrap(this.save, this.world) > 0) this.persist();
  }

  private releaseInput(): void {
    this.keys.clear();
    this.pending = { jump: false, dash: false, melee: false, swap: false };
  }

  private persist(): void {
    this.store.store(this.save);
  }

  private get touch(): boolean {
    return this.coarse || this.press.isTouch();
  }

  private get autoFire(): boolean {
    return this.save.autoFire ?? this.touch;
  }

  /** Read from the canvas each time: the phone can turn at any moment. */
  private get layout(): Layout {
    return layoutFor(this.canvas.height);
  }

  private model(): UiModel {
    return {
      save: this.save,
      run: this.run,
      tally: this.tally,
      touch: this.touch,
      age: this.age,
      time: this.clock,
      mode: this.mode,
      stage: this.stage,
      autoFire: this.autoFire,
      height: this.canvas.height,
      tab: this.tab,
    };
  }

  private build(): Screen {
    const m = this.model();
    const { tall, height } = this.layout;
    if (tall) {
      switch (this.view) {
        case 'stages':
          return tallStages(m, height);
        case 'brief':
          return tallBrief(m, height);
        case 'workshop':
          return tallWorkshop(m, height);
        case 'results':
          return tallResults(m, height);
        default:
          return tallTitle(m, height);
      }
    }
    switch (this.view) {
      case 'stages':
        return stagesScreen(m);
      case 'brief':
        return briefScreen(m);
      case 'workshop':
        return workshopScreen(m);
      case 'results':
        return resultsScreen(m);
      default:
        return titleScreen(m);
    }
  }

  private open(view: View): void {
    this.view = view;
    this.age = 0;
    if (view === 'play') {
      this.screen = null;
      return;
    }
    this.screen = this.build();
    this.menu.open(this.screen);
  }

  /** Stage clocks already banked, plus the one still running. */
  getClockMs(): number {
    const live = this.view === 'play' ? (this.world?.time ?? 0) : 0;
    return Math.round(((this.run?.time ?? 0) + live) * 1000);
  }


  protected runPhase(): RunPhase {
    return this.view === 'play' ? 'play' : 'menu';
  }

  protected onUpdate(dt: number): void {
    this.press.update(this.services.input, CODES, dt);
    const fresh = this.keys.take();
    this.age += dt;
    this.clock += dt;
    this.director.tick(dt);
    if (this.view === 'play') this.updatePlay(dt);
    else this.updateMenu(fresh);
  }

  private updateMenu(fresh: ReadonlySet<string>): void {
    this.screen = this.build();
    const event = this.menu.update(this.screen, fresh, this.press);
    if (!event) return;
    if (event.type === 'move') {
      this.director.sound('uiMove', 0.5);
      return;
    }
    // A beat before a new screen listens, so a stray press cannot skip it.
    if (this.age < (this.view === 'results' ? 0.7 : 0.15)) return;
    if (event.type === 'deny') {
      this.director.sound('uiDeny', 0.6, 0, 0);
      return;
    }
    this.director.sound(event.id === 'back' ? 'uiBack' : 'uiSelect', 0.7, 0, 0.02);
    this.act(event.id);
  }

  private act(id: string): void {
    const [kind, a, b] = id.split(':');
    switch (kind) {
      case 'mode':
        this.mode = a as ModeId;
        if (this.mode === 'rush') this.stage = 'yard';
        this.open(this.mode === 'rush' ? 'brief' : 'stages');
        break;
      case 'stage':
        this.stage = a as StageId;
        this.open('brief');
        break;
      case 'workshop':
      case 'shop':
        this.workshopFrom = this.view;
        this.open('workshop');
        break;
      case 'tab':
        this.tab = a as 'plates' | 'guns';
        this.screen = this.build();
        break;
      case 'back':
        if (this.view === 'workshop') this.open(this.workshopFrom);
        else if (this.view === 'brief') this.open(this.mode === 'rush' ? 'title' : 'stages');
        else this.open('title');
        break;
      case 'runner':
        this.save.runner = a as RunnerId;
        this.persist();
        break;
      case 'diff':
        this.save.difficulty = a as DifficultyId;
        this.persist();
        break;
      case 'assist':
        if (a === 'auto') this.save.autoFire = !this.autoFire;
        else this.save.extraHealth = !this.save.extraHealth;
        this.persist();
        break;
      case 'go':
        this.run = newRun(this.mode, this.stage, this.save, this.autoFire, Math.floor(Math.random() * 1e9));
        this.startStage();
        break;
      case 'up':
        this.spend(buyUpgrade(this.save, a as UpgradeId));
        break;
      case 'mod':
        this.spend(pickMod(this.save, a as WeaponId, b as ModId));
        break;
      case 'carry':
        this.spend(pickSecondary(this.save, a as WeaponId));
        break;
      case 'next': {
        const next = this.run && advance(this.run, this.save, this.world?.player.hp ?? 1);
        if (next) {
          this.run = next;
          this.startStage();
        }
        break;
      }
      case 'retry':
        if (this.stageStart) {
          this.run = { ...this.stageStart };
          this.startStage();
        }
        break;
      case 'end':
        // Stopping with stages still ahead is not a completed run.
        if (
          this.endGameOutcome === 'completed' &&
          this.run &&
          advance(this.run, this.save, 1)
        ) {
          this.endingWords = 'quit';
        }
        this.finishRun();
        break;
    }
  }

  private spend(next: RustlineSave | null): void {
    if (!next) {
      this.director.sound('uiDeny', 0.6, 0, 0);
      return;
    }
    this.save = next;
    this.persist();
  }

  private startStage(): void {
    const run = this.run!;
    this.stage = run.stage;
    this.stageStart = { ...run };
    this.world = worldFor(run, this.save);
    this.tally = null;
    this.accumulator = 0;
    this.endTimer = 0;
    this.bossGhost = 1;
    this.shownScore = run.score;
    this.score = run.score;
    this.pickups = run.tags;
    this.fx.reset();
    this.director.reset();
    this.releaseInput();
    this.open('play');
    if (run.mode !== 'rush') {
      const stage = STAGES[run.stage];
      this.fx.show(card('stage', stage.name.toUpperCase(), stage.tagline, 2.6));
    }
    if (run.stage === 'train') this.director.sound('whistle', 0.7, 0, 0);
  }

  private readPresses(): void {
    const pressed = (codes: readonly string[]) => this.press.anyJustPressed(codes);
    this.pending.jump ||= pressed(BINDINGS.jump);
    this.pending.dash ||= pressed(BINDINGS.dash);
    this.pending.melee ||= pressed(BINDINGS.melee);
    this.pending.swap ||= pressed(BINDINGS.swap);
  }

  private intent(): Intent {
    const down = (codes: readonly string[]) => codes.some(c => this.press.isDown(c));
    const moveX = ((down(BINDINGS.right) ? 1 : 0) - (down(BINDINGS.left) ? 1 : 0)) as Intent['moveX'];
    const aimY = ((down(BINDINGS.down) ? 1 : 0) - (down(BINDINGS.up) ? 1 : 0)) as Intent['aimY'];
    return {
      moveX,
      aimY,
      jumpPressed: false,
      jumpHeld: down(BINDINGS.jump),
      fireHeld: down(BINDINGS.fire),
      dashPressed: false,
      meleePressed: false,
      swapPressed: false,
      lockHeld: down(BINDINGS.lock),
    };
  }

  private updatePlay(dt: number): void {
    const world = this.world!;
    this.readPresses();
    this.fx.update(dt, world);
    this.accumulator = Math.min(this.accumulator + this.fx.hitStop.filter(dt), MAX_FRAME);
    const intent = this.intent();
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      intent.jumpPressed = this.pending.jump;
      intent.dashPressed = this.pending.dash;
      intent.meleePressed = this.pending.melee;
      intent.swapPressed = this.pending.swap;
      this.pending = { jump: false, dash: false, melee: false, swap: false };
      stepWorld(world, intent);
      for (const event of world.events) this.react(world, event);
      world.events.length = 0;
    }
    this.director.body(world.player, world.cam.x);

    const run = this.run!;
    this.score = run.score + Math.round(world.score);
    this.pickups = run.tags + world.stats.tags;
    this.shownScore += (this.score - this.shownScore) * Math.min(1, dt * 12);
    if (this.score - this.shownScore < 1) this.shownScore = this.score;
    const boss = world.boss ? Math.max(0, world.boss.hp / world.boss.maxHp) : 1;
    this.bossGhost = boss >= this.bossGhost || !world.boss ? boss : Math.max(boss, this.bossGhost - dt * 0.35);

    if (world.status === 'cleared') {
      if (world.statusT >= CLEAR_HOLD) this.finishStage();
    } else if (world.status === 'over') {
      this.endTimer += dt;
      if (this.endTimer >= OVER_HOLD) this.finishStage();
    }
  }

  private react(world: World, event: SimEvent): void {
    this.fx.handle(event, world);
    this.director.handle(event, world.cam.x);
    if (event.type === 'checkpoint' && bankScrap(this.save, world) > 0) {
      this.persist();
      this.fx.note(event.x, event.y - 138, 'SCRAP BANKED', ALLY);
    }
    if (event.type !== 'pickup' || event.tag !== 'weapon') return;
    const found = world.player.slots[1]?.id;
    if (found && !this.save.weapons.includes(found)) {
      this.save.weapons = [...this.save.weapons, found];
      this.persist();
      this.fx.annotate('NOW IN THE WORKSHOP');
    }
  }

  private finishStage(): void {
    const world = this.world!;
    const result = settle(this.run!, this.save, world);
    this.run = result.run;
    this.save = result.save;
    this.tally = result.tally;
    this.persist();

    const run = result.run;
    this.score = run.score;
    this.pickups = run.tags;
    const rushDone = run.mode === 'rush' && result.tally.cleared && run.rushIndex === RUSH.length - 1;
    Object.assign(this.metrics, {
      rustline_stages: run.stagesCleared,
      rustline_bosses: run.bosses,
      rustline_flawless: run.flawless,
      rustline_parries: run.parries,
      rustline_tags: run.tags,
      rustline_chain: run.maxCombo,
      rustline_campaign: run.mode === 'campaign' && run.stagesCleared >= 4 ? 1 : 0,
      rustline_rush: rushDone ? 1 : 0,
      rustline_ironline: run.difficulty === 'ironline' ? run.stagesCleared : 0,
      max_combo: run.maxCombo,
    });
    this.endGameOutcome = result.tally.cleared ? 'completed' : 'died';
    if (!result.tally.cleared) this.director.sound('uiDeny', 0.8, 0, 0);
    this.open('results');
  }

  /** The same picture, without the buttons and prompts that no longer work. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const over = !this.isRunning;
    const layout = this.layout;
    if (this.view === 'play' && this.world) {
      this.scene.draw(ctx, this.world, this.fx, this.touch, !over, layout);
      // Under the panel, so health and score stay readable through a callout.
      if (!over) drawCard(ctx, this.fx.card, layout);
      const hud: HudState = {
        score: this.shownScore,
        bossGhost: this.bossGhost,
        swapHint: over ? '' : this.touch ? 'SWAP' : 'Q',
        banked: this.save.scrap,
        lost: this.fx.lostPlate,
      };
      if (layout.tall) drawTallHud(ctx, this.world, hud, layout);
      else drawHud(ctx, this.world, hud);
      return;
    }
    // The finished sheet is read once and still: every line in, nothing mid-move.
    if (over && this.view === 'results') {
      if (layout.tall) return tallFinal(ctx, this.model(), layout.height);
      resultsScreen({ ...this.model(), age: 99 }).paint(ctx, undefined);
      return footer(ctx, '');
    }
    // Built for the canvas as it is now: the phone may have turned since the update.
    const screen = this.build();
    const focus = this.menu.focused(screen);
    screen.paint(ctx, focus);
    // The footer under every menu only says which keys work, so blank it too.
    if (over) return layout.tall ? undefined : footer(ctx, '');
    for (const item of screen.items) item.draw(ctx, item.id === focus?.id);
    if (this.view !== 'workshop') return;
    if (layout.tall) tallCaption(ctx, focus?.id, layout.height);
    else workshopCaption(ctx, focus?.id, this.touch);
  }

  /** Read by tests and the capture harness. */
  snapshot(): { view: View; world: World | null; run: Run | null; save: RustlineSave; focus: string | undefined } {
    return {
      view: this.view,
      world: this.world,
      run: this.run,
      save: this.save,
      focus: this.screen ? this.menu.focused(this.screen)?.id : undefined,
    };
  }
}

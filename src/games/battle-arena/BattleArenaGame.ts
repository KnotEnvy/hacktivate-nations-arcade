// Battle Arena: the screens and the glue. Rules live in sim/, art in render/,
// the played bout and what it leaves behind in flow/.

import { BaseGame } from '@/games/shared/BaseGame';
import { HitStop } from '@/games/shared/fx/juice';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import { Sound } from './audio/sound';
import { draftBoons, type Boon } from './content/boons';
import {
  HEAVY_LEVEL,
  keepsakes,
  masteryLevel,
  paletteCount,
  SPECIAL_LEVEL,
  unlocked,
} from './content/mastery';
import { TRIALS, trialById } from './content/trials';
import { Attract } from './flow/attract';
import { Coach } from './flow/coach';
import { Fight } from './flow/fight';
import { recordBout, snapshot, summarise, type Start } from './flow/record';
import { dropCheckpoint, keepCheckpoint, Session } from './flow/session';
import { Controls } from './input/controls';
import { drawHud, drawReady } from './render/hud';
import { Scene } from './render/scene';
import { CREAM, setView, upright } from './render/view';
import { fromCheckpoint } from './save/checkpoint';
import { progressSave, type Progress } from './save/progress';
import {
  bracketHots,
  draftHots,
  drawBracket,
  drawDraft,
  drawEnding,
  drawIntro,
  drawResults,
  drawVerdict,
  endingHots,
  resultsHots,
  type Summary,
} from './screens/between';
import { Menu, type Hot } from './screens/menu';
import { drawSelect, selectHots, shownKind } from './screens/select';
import { drawTitle, titleHots } from './screens/title';
import { drawTrials, trialHots } from './screens/trials';
import {
  afterBout,
  GAUNTLET_LENGTH,
  newRun,
  planBout,
  type AfterBout,
  type BoutPlan,
  type ModeId,
  type Run,
} from './sim/run';
import { STEP } from './sim/tuning';
import {
  emptyIntent,
  type Difficulty,
  type KindId,
  type World,
} from './sim/types';
import { stepWorld } from './sim/world';

export type Screen =
  | 'title'
  | 'select'
  | 'trials'
  | 'intro'
  | 'fight'
  | 'verdict'
  | 'draft'
  | 'bracket'
  | 'ending'
  | 'results';

const DIFFICULTIES: Difficulty[] = ['squire', 'gladiator', 'champion'];
/** Seconds both sides stand before the first blow of a bout. */
const READY_SECONDS = 1.2;
/** Any blow button, or a tap, cuts the wait short. Walking keys do not. */
const START_NOW = [
  'confirm',
  'attack',
  'heavy',
  'dodge',
  'parry',
  'sig',
] as const;
const MODE_NAMES: Record<ModeId, string> = {
  gauntlet: 'Gauntlet',
  tournament: 'Tournament',
  survival: 'Survival',
  trials: 'Trials',
};

export class BattleArenaGame extends BaseGame {
  manifest: GameManifest = {
    id: 'battle-arena',
    title: 'Battle Arena',
    thumbnail: '/games/battle-arena/battle-arena-thumb.png',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 260,
    tier: 4,
    description: 'Last fighter standing in the sun-bleached colosseum.',
  };

  private readonly controls = new Controls();
  private readonly scene = new Scene();
  private readonly sound = new Sound();
  private readonly menu = new Menu();
  private readonly hitStop = new HitStop();
  private readonly attract = new Attract(this.scene, () => this.seed());
  private readonly session = new Session();

  screen: Screen = 'title';
  progress!: Progress;
  fight: Fight | null = null;
  offers: Boon[] = [];
  summary: Summary | null = null;

  private age = 0;
  /** Seconds left before the first blow; below zero once it may land. */
  private ready = 0;
  private clock = 0;
  private acc = 0;
  private next: AfterBout = 'lost';
  private won = false;
  private verdictLine = '';
  private start: Start | null = null;
  private coach: Coach | null = null;
  private contextMenu: ((e: Event) => void) | null = null;

  get run(): Run | null {
    return this.session.run;
  }

  get plan(): BoutPlan | null {
    return this.fight?.plan ?? null;
  }

  /** The sand on screen: the bout, or the brawl behind the menus. */
  get world(): World {
    return this.fight?.world ?? this.attract.world;
  }

  get focus(): string {
    return this.menu.focus;
  }

  /** An upright phone is a touch screen even before its first tap on it. */
  private get touch(): boolean {
    return this.controls.touch || upright();
  }

  protected onInit(): void {
    setView(this.canvas.height);
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.progress = progressSave.load();
    this.sound.attach(this.services.audio);
    // Right click is the heavy blow, not the browser's menu.
    this.contextMenu = (e: Event) => e.preventDefault();
    this.canvas.addEventListener('contextmenu', this.contextMenu);
    this.attract.start();
    this.go(
      'title',
      this.progress.checkpoint ? 'continue' : this.progress.mode
    );
  }

  protected onRestart(): void {
    this.progress = progressSave.load();
    this.session.reset();
    this.fight = null;
    this.summary = null;
    this.coach = null;
    this.offers = [];
    this.extendedGameData = null;
    this.controls.reset();
    this.hitStop.reset();
    this.attract.start();
    // One press from the results to the next run.
    const p = this.progress;
    if (p.checkpoint) this.go('title', 'continue');
    else if (p.mode === 'trials') this.go('trials');
    else this.go('select', 'fight');
  }

  protected onDestroy(): void {
    if (this.contextMenu) {
      this.canvas.removeEventListener('contextmenu', this.contextMenu);
      this.contextMenu = null;
    }
  }

  private go(screen: Screen, focus = ''): void {
    this.screen = screen;
    this.scene.follow = screen === 'fight' || screen === 'verdict';
    this.age = 0;
    this.menu.focus = focus;
  }

  private seed(): number {
    return Math.floor(Math.random() * 1e9);
  }

  // --------------------------------------------------------------- runs ----

  startRun(kind: KindId = this.progress.fighter): void {
    const p = this.progress;
    const mode = p.mode === 'trials' ? 'gauntlet' : p.mode;
    const level = masteryLevel(p.xp[kind]);
    const run = newRun(
      mode,
      kind,
      p.difficulty,
      this.seed(),
      keepsakes(kind, level)
    );
    const chosen = p.moves[kind] ?? {};
    run.alt = {
      heavy: !!chosen.heavy && level >= HEAVY_LEVEL,
      special: !!chosen.special && level >= SPECIAL_LEVEL,
    };
    dropCheckpoint(p, mode);
    progressSave.store(p);
    this.enter(run, false);
    if (mode === 'tournament') {
      this.fight = null;
      this.go('bracket', 'go');
    } else this.startBout();
  }

  startTrial(id: string): void {
    const trial = trialById(id);
    if (!trial) return;
    const p = this.progress;
    const run = newRun('trials', trial.fighter, p.difficulty, this.seed());
    run.trial = id;
    this.enter(run, false);
    this.startBout();
  }

  /** Picks a saved gauntlet or survival run up where it was set down. */
  resumeRun(): void {
    const cp = this.progress.checkpoint;
    if (!cp) return;
    const run = fromCheckpoint(cp, this.seed());
    this.enter(run, true);
    if (cp.drafting) {
      this.fight = null;
      this.offerBoons();
    } else this.startBout();
  }

  private enter(run: Run, resumed: boolean): void {
    const p = this.progress;
    this.session.begin(run, resumed);
    this.start = snapshot(p, run.kind);
    this.summary = null;
    this.coach = p.taught || run.mode === 'trials' ? null : new Coach();
    this.scene.colours = Math.min(
      p.colours[run.kind] ?? 0,
      paletteCount(masteryLevel(p.xp[run.kind])) - 1
    );
    this.sync();
  }

  private startBout(): void {
    const run = this.run!;
    const p = this.progress;
    const plan = planBout(run);
    if (run.trial) {
      plan.call = trialById(run.trial)!.tip[this.touch ? 1 : 0];
    }
    this.fight = new Fight(run, plan, {
      seed: this.seed(),
      lockOn: p.lockOn,
      damageAssist: p.damageAssist,
      softness: run.difficulty === 'squire' ? p.mercy * 0.12 : 0,
      gentle: !!this.coach && run.boutsWon === 0,
    });
    this.session.live = this.fight.world.tally;
    this.scene.reset();
    this.hitStop.reset();
    this.sound.play('horn', 0.55);
    this.ready = READY_SECONDS;
    this.go('intro');
  }

  private offerBoons(): void {
    const run = this.run!;
    this.offers = draftBoons(run.boons, run.rng);
    this.go('draft', this.offers[1]?.id);
  }

  private sync(): void {
    this.score = this.session.score;
    this.pickups = this.session.pickups;
  }

  // ------------------------------------------------------------- update ----

  private choose(hots: Hot[]): string | null {
    const c = this.controls;
    const before = this.menu.focus;
    const choice = this.menu.update(hots, {
      left: c.pressed('left'),
      right: c.pressed('right'),
      up: c.pressed('up'),
      down: c.pressed('down'),
      confirm: c.pressed('confirm'),
      pointer: c.pointer,
      moved: c.pointerMoved,
      clicked: c.clicked,
    });
    if (choice) this.sound.play('choose', 0.7);
    else if (before && before !== this.menu.focus) this.sound.play('move', 0.5);
    return choice;
  }

  private get skip(): boolean {
    return this.controls.pressed('confirm') || this.controls.clicked;
  }

  protected runPhase(): RunPhase {
    const screen = this.screen;
    if (screen === 'title' || screen === 'select' || screen === 'trials') {
      return 'menu';
    }
    if (screen === 'ending') return 'decided';
    // A lesson's card offers the next one, so the run is still open there.
    if (screen === 'results') return this.run?.trial ? 'menu' : 'decided';
    return 'play';
  }

  protected onUpdate(dt: number): void {
    // The phone can turn mid-run: only the picture changes with it.
    setView(this.canvas.height);
    this.controls.update(this.services.input, dt);
    this.clock += dt;
    this.age += dt;
    switch (this.screen) {
      case 'title':
        this.updateTitle(dt);
        break;
      case 'select':
        this.updateSelect(dt);
        break;
      case 'trials':
        this.updateTrials(dt);
        break;
      case 'intro':
        this.scene.update(dt, this.world);
        // A scene with words in it waits longer for a slow reader.
        if (
          (this.age > 0.4 && this.skip) ||
          this.age > (this.plan!.scene ? 10 : 4.5)
        ) {
          this.go('fight');
        }
        break;
      case 'fight':
        this.updateFight(dt);
        break;
      case 'verdict':
        this.updateVerdict(dt);
        break;
      case 'draft':
        this.updateDraft();
        break;
      case 'bracket':
        if (this.age > 0.35 && this.choose(bracketHots())) this.startBout();
        break;
      case 'ending':
        if (this.age > 1.5 && this.choose(endingHots())) {
          this.go('results', 'done');
        }
        break;
      case 'results':
        this.updateResults();
        break;
    }
  }

  private updateTitle(dt: number): void {
    this.attract.update(dt);
    const p = this.progress;
    const choice = this.choose(titleHots(p));
    if (!choice) return;
    if (choice === 'continue') return this.resumeRun();
    if (choice === 'difficulty') {
      const i = DIFFICULTIES.indexOf(p.difficulty);
      p.difficulty = DIFFICULTIES[(i + 1) % DIFFICULTIES.length];
    } else if (choice === 'lockOn') p.lockOn = !p.lockOn;
    else if (choice === 'damageAssist') p.damageAssist = !p.damageAssist;
    else {
      p.mode = choice as ModeId;
      if (p.mode === 'trials') {
        const fresh = TRIALS.find(t => !p.trials.includes(t.id));
        this.go('trials', (fresh ?? TRIALS[0]).id);
      } else this.go('select', p.fighter);
    }
    progressSave.store(p);
  }

  private updateSelect(dt: number): void {
    this.attract.update(dt);
    const p = this.progress;
    if (this.controls.pressed('back')) return this.go('title', p.mode);
    const choice = this.choose(selectHots());
    if (!choice) return;
    if (choice === 'back') this.go('title', p.mode);
    else if (choice === 'colours') {
      const kind = shownKind(p, this.menu.focus);
      const count = paletteCount(masteryLevel(p.xp[kind]));
      p.colours[kind] = ((p.colours[kind] ?? 0) + 1) % count;
      progressSave.store(p);
    } else if (choice === 'heavy' || choice === 'special') {
      const need = choice === 'heavy' ? HEAVY_LEVEL : SPECIAL_LEVEL;
      if (masteryLevel(p.xp[p.fighter]) >= need) {
        const chosen = p.moves[p.fighter] ?? {};
        p.moves[p.fighter] = { ...chosen, [choice]: !chosen[choice] };
        progressSave.store(p);
      }
    } else if (choice === 'fight') {
      if (unlocked(p.fighter, p.totals)) this.startRun();
    } else if (unlocked(choice as KindId, p.totals)) {
      p.fighter = choice as KindId;
      this.menu.focus = 'fight';
      progressSave.store(p);
    }
  }

  private updateTrials(dt: number): void {
    this.attract.update(dt);
    if (this.controls.pressed('back')) return this.go('title', 'trials');
    const choice = this.choose(trialHots());
    if (!choice) return;
    if (choice === 'back') this.go('title', 'trials');
    else this.startTrial(choice);
  }

  private updateFight(dt: number): void {
    const fight = this.fight!;
    if (this.ready > 0) return this.standReady(dt);
    this.ready -= dt;
    fight.read(this.controls, this.scene);
    if (this.controls.pressed('lock')) fight.cycleLock();
    const result = fight.update(dt, {
      scene: this.scene,
      sound: this.sound,
      hitStop: this.hitStop,
      coach: this.coach,
    });
    this.sync();
    if (result !== null) this.finishBout(result);
  }

  /**
   * The rules are not stepped, so both sides stand where they entered. The
   * press that ends the wait is not passed on as a blow.
   */
  private standReady(dt: number): void {
    const c = this.controls;
    const hurried =
      this.age > 0.2 &&
      (c.clicked || c.rightClicked || START_NOW.some(a => c.pressed(a)));
    this.ready = hurried ? 0 : this.ready - dt;
    this.scene.update(dt, this.world);
    this.sound.drums(this.world.favour, false);
  }

  private finishBout(won: boolean): void {
    const run = this.run!;
    const p = this.progress;
    const fight = this.fight!;
    const { world, plan } = fight;
    this.won = won;
    this.next = afterBout(run, world, plan, won);
    this.session.live = null;
    recordBout(p, run, world.tally, won, !!plan.champion);
    if (run.mode !== 'trials') p.taught = true;
    this.coach = null;
    if (run.over) dropCheckpoint(p, run.mode);
    else if (this.next === 'draft') keepCheckpoint(p, run, true);
    progressSave.store(p);
    this.sync();

    fight.celebrate(won);
    this.sound.play(won ? 'horn' : 'fall', 0.75);
    this.sound.play('crowd', won ? 0.9 : 0.4);
    if (won) this.scene.overlay.confetti(400, 120, 70, ['#fff4d8', '#e2649f']);
    this.verdictLine = this.verdictFor(won);
    this.go('verdict');
  }

  private verdictFor(won: boolean): string {
    const run = this.run!;
    const fight = this.fight!;
    if (!won) return fight.fellTo || 'The sand keeps what it takes';
    if (run.mode === 'trials') return 'Lesson learned';
    if (run.mode === 'gauntlet' && !run.over) {
      return `${run.round} of ${GAUNTLET_LENGTH} behind you`;
    }
    if (run.mode === 'survival') return `Wave ${run.round} broken`;
    return `${fight.world.tally.kos} felled by your hand`;
  }

  private updateVerdict(dt: number): void {
    this.acc += dt * 0.6;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      stepWorld(this.world, emptyIntent(), STEP);
      this.world.events.length = 0;
    }
    this.scene.update(dt, this.world);
    if (this.age < 2.6 && !(this.age > 0.7 && this.skip)) return;
    const run = this.run!;
    if (this.next === 'draft') return this.offerBoons();
    if (this.next === 'rematch') return this.startBout();
    this.summary = summarise(
      this.progress,
      run,
      this.start!,
      this.fight!.world.time
    );
    this.endGameOutcome = run.victory ? 'completed' : 'died';
    if (run.mode === 'gauntlet' && run.victory) this.go('ending', 'on');
    else if (run.trial) this.go('results', run.victory ? 'next' : 'retry');
    else this.go('results', 'done');
  }

  private updateDraft(): void {
    // Long enough that the last swing of a fight cannot pick a card.
    if (this.age < 0.75) return;
    const run = this.run!;
    const choice = this.offers.length
      ? this.choose(draftHots(this.offers))
      : 'none';
    if (!choice) return;
    if (choice !== 'none') run.boons.push(choice);
    keepCheckpoint(this.progress, run, false);
    progressSave.store(this.progress);
    if (run.mode === 'tournament') this.go('bracket', 'go');
    else this.startBout();
  }

  private updateResults(): void {
    if (this.age < 0.9) return;
    const choice = this.choose(resultsHots(this.summary!));
    if (!choice) return;
    const trial = this.run!.trial;
    if (trial && choice === 'retry') this.startTrial(trial);
    else if (trial && choice === 'next') {
      const i = TRIALS.findIndex(t => t.id === trial);
      this.startTrial(TRIALS[(i + 1) % TRIALS.length].id);
    } else this.endGame();
  }

  getScore(): GameScore {
    this.extendedGameData = this.session.metrics(this.progress);
    return super.getScore();
  }

  // ------------------------------------------------------------- render ----

  protected onRender(ctx: CanvasRenderingContext2D): void {
    setView(this.canvas.height);
    this.scene.draw(ctx, this.world);
    const focus = this.menu.focus;
    switch (this.screen) {
      case 'title':
        drawTitle(ctx, this.progress, focus, this.clock);
        break;
      case 'select':
        drawSelect(
          ctx,
          this.progress,
          focus,
          this.clock,
          MODE_NAMES[this.progress.mode]
        );
        break;
      case 'trials':
        drawTrials(ctx, this.progress, focus, this.clock);
        break;
      case 'intro':
        drawIntro(ctx, this.plan!, this.age, this.clock);
        break;
      case 'fight':
        this.hud(ctx);
        this.coach?.draw(ctx, this.touch);
        drawReady(ctx, this.ready, this.touch);
        this.scene.moments.drawOver(ctx, this.clock);
        break;
      case 'verdict':
        this.hud(ctx);
        drawVerdict(ctx, this.won, this.age, this.verdictLine);
        break;
      case 'draft':
        drawDraft(ctx, this.run!, this.offers, focus, this.age);
        break;
      case 'bracket':
        drawBracket(ctx, this.run!, focus, this.scene.colours);
        break;
      case 'ending':
        drawEnding(
          ctx,
          this.run!.kind,
          this.scene.colours,
          this.age,
          this.clock,
          focus
        );
        break;
      case 'results':
        drawResults(ctx, this.summary!, focus, this.age);
        break;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    setView(this.canvas.height);
    this.scene.draw(ctx, this.world);
    if (this.summary) drawResults(ctx, this.summary, '', 9, false);
  }

  private hud(ctx: CanvasRenderingContext2D): void {
    const run = this.run!;
    const { plan, director, world } = this.fight!;
    drawHud(ctx, world, {
      title: plan.title,
      score: this.session.runScore,
      boons: run.boons,
      touch: this.touch,
      colour: this.scene.colours,
      time: this.clock,
      waiting:
        plan.reserve.length +
        plan.waves.reduce((n, wave) => n + wave.rivals.length, 0),
      director,
      coaching: !!this.coach && !this.coach.complete,
    });
  }
}

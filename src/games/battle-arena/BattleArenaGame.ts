// Battle Arena: the screens and the glue. Rules live in sim/, art in render/.

import { BaseGame } from '@/games/shared/BaseGame';
import { createRng, HitStop } from '@/games/shared/fx/juice';
import type { GameManifest, GameScore } from '@/lib/types';
import { Sound } from './audio/sound';
import { draftBoons, type Boon } from './content/boons';
import { KIND_IDS } from './content/fighters';
import {
  keepsakes,
  masteryLevel,
  paletteCount,
  unlocked,
} from './content/mastery';
import { makeEntrants } from './content/rivals';
import { Coach } from './flow/coach';
import { recordBout, snapshot, summarise, type Start } from './flow/record';
import { Controls } from './input/controls';
import { drawHud } from './render/hud';
import { Scene } from './render/scene';
import { CREAM, SQUASH, sx, sy } from './render/view';
import { progressSave, type Progress } from './save/progress';
import {
  bracketHots,
  draftHots,
  drawBracket,
  drawDraft,
  drawIntro,
  drawResults,
  drawVerdict,
  gauntletLine,
  resultsHots,
  type Summary,
} from './screens/between';
import { Menu, type MenuInput } from './screens/menu';
import { drawSelect, selectHots, shownKind } from './screens/select';
import { drawTitle, titleHots } from './screens/title';
import { alive, setState } from './sim/fighter';
import {
  afterBout,
  boutLost,
  boutWon,
  buildWorld,
  newRun,
  planBout,
  reinforce,
  spawnRival,
  type AfterBout,
  type BoutPlan,
  type Run,
} from './sim/run';
import { STEP } from './sim/tuning';
import {
  emptyIntent,
  type ArenaId,
  type Difficulty,
  type Intent,
  type KindId,
  type World,
} from './sim/types';
import { createWorld, stepWorld } from './sim/world';

export type Screen =
  | 'title'
  | 'select'
  | 'intro'
  | 'fight'
  | 'verdict'
  | 'draft'
  | 'bracket'
  | 'results';

const DIFFICULTIES: Difficulty[] = ['squire', 'gladiator', 'champion'];
const ARENA_IDS: ArenaId[] = ['ring', 'brass', 'ember', 'salt', 'crown'];
const FELL_TO = {
  hazard: 'A trap finished you. Each one warns before it bites.',
  ring: 'The closing ring wore you down. Stay inside it.',
  wall: 'Thrown into the wall. Keep the sand at your back.',
  burn: 'You burned out.',
};
const MODE_NAMES = {
  gauntlet: 'Gauntlet',
  tournament: 'Tournament',
  survival: 'Survival',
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

  screen: Screen = 'title';
  progress!: Progress;
  world!: World;
  run: Run | null = null;
  plan: BoutPlan | null = null;
  offers: Boon[] = [];
  summary: Summary | null = null;

  private age = 0;
  private clock = 0;
  private acc = 0;
  private slow = 0;
  private decided: boolean | null = null;
  private decidedFor = 0;
  private next: AfterBout = 'lost';
  private verdictLine = '';
  /** What ended the fighter, in words, for the fall card. */
  private fellTo = '';
  private folded = true;
  private start: Start | null = null;
  private coach: Coach | null = null;
  private pending = emptyIntent();
  private contextMenu: ((e: Event) => void) | null = null;

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.progress = progressSave.load();
    this.sound.attach(this.services.audio);
    // Right click is the heavy blow, not the browser's menu.
    this.contextMenu = (e: Event) => e.preventDefault();
    this.canvas.addEventListener('contextmenu', this.contextMenu);
    this.startAttract();
    this.go('title', this.progress.mode);
  }

  protected onRestart(): void {
    this.progress = progressSave.load();
    this.run = null;
    this.plan = null;
    this.summary = null;
    this.coach = null;
    this.folded = true;
    this.extendedGameData = null;
    this.controls.reset();
    this.hitStop.reset();
    this.startAttract();
    // One press from the results to the next run.
    this.go('select', 'fight');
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

  // ------------------------------------------------------------ worlds ----

  private seed(): number {
    return Math.floor(Math.random() * 1e9);
  }

  /** A brawl to watch behind the menus. */
  private startAttract(): void {
    const seed = this.seed();
    const rng = createRng(seed);
    this.world = createWorld({
      arena: ARENA_IDS[Math.floor(rng() * ARENA_IDS.length)],
      difficulty: 'gladiator',
      seed,
      ringDelay: 24,
    });
    const entrants = makeEntrants(6, KIND_IDS, rng);
    entrants.forEach((entrant, i) => {
      const a = (i / entrants.length) * Math.PI * 2;
      spawnRival(
        this.world,
        { entrant, hpScale: 0.8 },
        Math.cos(a) * 190,
        Math.sin(a) * 190
      );
    });
    this.scene.reset();
    this.acc = 0;
  }

  private watchAttract(dt: number): void {
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      stepWorld(this.world, emptyIntent(), STEP);
      for (const e of this.world.events) this.scene.react(e, this.world);
      this.world.events.length = 0;
    }
    this.scene.update(dt, this.world);
    const standing = this.world.fighters.filter(alive).length;
    if (standing <= 1 || this.world.time > 50) this.startAttract();
  }

  startRun(kind: KindId = this.progress.fighter): void {
    const level = masteryLevel(this.progress.xp[kind]);
    this.run = newRun(
      this.progress.mode,
      kind,
      this.progress.difficulty,
      this.seed(),
      keepsakes(kind, level)
    );
    this.start = snapshot(this.progress, kind);
    this.score = 0;
    this.pickups = 0;
    this.coach = this.progress.taught ? null : new Coach();
    this.scene.colours = Math.min(
      this.progress.colours[kind] ?? 0,
      paletteCount(level) - 1
    );
    if (this.run.mode === 'tournament') this.go('bracket', 'go');
    else this.startBout();
  }

  private startBout(): void {
    const run = this.run!;
    const plan = planBout(run);
    const gentle = !!this.coach && run.boutsWon === 0;
    if (gentle) {
      // A patient, readable opponent while the controls are new.
      for (const r of plan.rivals) r.entrant.persona = 'bully';
    }
    this.plan = plan;
    this.world = buildWorld(run, plan, {
      seed: this.seed(),
      lockOn: this.progress.lockOn,
      damageAssist: this.progress.damageAssist,
    });
    if (gentle) {
      for (const f of this.world.fighters) {
        if (!f.ai) continue;
        f.ai.tokenRest = 3.5;
        f.windup = Math.max(f.windup, 1.8);
        f.power *= 0.7;
      }
    }
    this.scene.reset();
    this.hitStop.reset();
    this.acc = 0;
    this.slow = 0;
    this.decided = null;
    this.fellTo = '';
    this.folded = false;
    this.pending = emptyIntent();
    this.sound.play('horn', 0.55);
    this.go('intro');
  }

  // ------------------------------------------------------------ update ----

  private menuInput(): MenuInput {
    const c = this.controls;
    return {
      left: c.pressed('left'),
      right: c.pressed('right'),
      up: c.pressed('up'),
      down: c.pressed('down'),
      confirm: c.pressed('confirm'),
      pointer: c.pointer,
      moved: c.pointerMoved,
      clicked: c.clicked,
    };
  }

  private choose(input: MenuInput, hots: ReturnType<typeof titleHots>) {
    const before = this.menu.focus;
    const choice = this.menu.update(hots, input);
    if (choice) this.sound.play('choose', 0.7);
    else if (before && before !== this.menu.focus) this.sound.play('move', 0.5);
    return choice;
  }

  protected onUpdate(dt: number): void {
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
      case 'intro': {
        this.scene.update(dt, this.world);
        const pressed =
          this.controls.pressed('confirm') || this.controls.clicked;
        if ((this.age > 0.4 && pressed) || this.age > 4.5) this.go('fight');
        break;
      }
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
        if (this.age > 0.35 && this.choose(this.menuInput(), bracketHots())) {
          this.startBout();
        }
        break;
      case 'results':
        if (this.age > 0.9 && this.choose(this.menuInput(), resultsHots())) {
          this.finish();
        }
        break;
    }
  }

  private updateTitle(dt: number): void {
    this.watchAttract(dt);
    const choice = this.choose(this.menuInput(), titleHots());
    if (!choice) return;
    const p = this.progress;
    if (choice === 'difficulty') {
      const i = DIFFICULTIES.indexOf(p.difficulty);
      p.difficulty = DIFFICULTIES[(i + 1) % DIFFICULTIES.length];
    } else if (choice === 'lockOn') p.lockOn = !p.lockOn;
    else if (choice === 'damageAssist') p.damageAssist = !p.damageAssist;
    else {
      p.mode = choice as Progress['mode'];
      this.go('select', p.fighter);
    }
    progressSave.store(p);
  }

  private updateSelect(dt: number): void {
    this.watchAttract(dt);
    const p = this.progress;
    if (this.controls.pressed('back')) {
      this.go('title', p.mode);
      return;
    }
    const choice = this.choose(this.menuInput(), selectHots());
    if (!choice) return;
    if (choice === 'back') this.go('title', p.mode);
    else if (choice === 'colours') {
      const kind = shownKind(p, this.menu.focus);
      const count = paletteCount(masteryLevel(p.xp[kind]));
      p.colours[kind] = ((p.colours[kind] ?? 0) + 1) % count;
      progressSave.store(p);
    } else if (choice === 'fight') {
      if (unlocked(p.fighter, p.totals)) {
        progressSave.store(p);
        this.startRun();
      }
    } else if (unlocked(choice as KindId, p.totals)) {
      p.fighter = choice as KindId;
      this.menu.focus = 'fight';
      progressSave.store(p);
    }
  }

  private cycleLock(): void {
    const me = this.world.fighters.find(f => f.isPlayer);
    if (!me) return;
    const near = this.world.fighters
      .filter(f => !f.isPlayer && alive(f))
      .sort(
        (a, b) =>
          Math.hypot(a.x - me.x, a.y - me.y) -
          Math.hypot(b.x - me.x, b.y - me.y)
      );
    const i = near.findIndex(f => f.id === this.world.lockedId);
    this.world.lockedId = near[i + 1]?.id ?? 0;
  }

  /** Presses are latched so that none is lost while the action is frozen. */
  private readFight(): Intent {
    const c = this.controls;
    const p = this.pending;
    const mouse = !c.touch;
    p.attack ||= c.pressed('attack') || (mouse && c.clicked);
    p.heavy ||= c.pressed('heavy') || (mouse && c.rightClicked);
    p.dodge ||= c.pressed('dodge');
    p.parry ||= c.pressed('parry');
    p.sig ||= c.pressed('sig');
    const axis = c.axis();
    p.mx = axis.x;
    p.my = axis.y;
    p.heavyHeld = c.held('heavy') || (mouse && c.rightHeld);
    p.aim = null;
    const me = this.world.fighters.find(f => f.isPlayer);
    if (me && c.aiming) {
      const at = c.pointer;
      const view = this.scene.camera;
      p.aim = Math.atan2(
        (view.viewY(at.y) - (sy(me.y) - 24)) / SQUASH,
        view.viewX(at.x) - sx(me.x)
      );
    }
    return p;
  }

  private updateFight(dt: number): void {
    const w = this.world;
    const run = this.run!;
    const intent = this.readFight();
    if (this.controls.pressed('lock')) this.cycleLock();
    let real = this.hitStop.filter(dt);
    if (this.slow > 0) {
      this.slow -= dt;
      real *= 0.3;
    }
    this.acc += real;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.coach?.watch(intent);
      stepWorld(w, intent, STEP);
      intent.attack = intent.heavy = intent.dodge = false;
      intent.parry = intent.sig = false;
      for (const e of w.events) {
        this.scene.react(e, w);
        this.sound.react(e, w);
        this.coach?.see(e);
        if (e.t === 'ko' && e.player) {
          const by = w.fighters.find(f => f.id === e.by);
          this.fellTo =
            e.cause === 'blow'
              ? by
                ? `${by.name} landed the last blow`
                : ''
              : FELL_TO[e.cause];
        }
        if (e.t === 'parry' && e.player) this.hitStop.trigger(0.09);
        if (e.t === 'ko' && (e.byPlayer || e.player)) {
          this.hitStop.trigger(0.11);
        }
        if (e.t === 'hit' && e.player && e.heavy) this.hitStop.trigger(0.05);
      }
      w.events.length = 0;
      if (run.mode === 'survival' && this.decided === null) {
        const fresh = reinforce(w, this.plan!);
        if (fresh) this.scene.fx.dust(sx(fresh.x), sy(fresh.y), 14, 2);
      }
      if (
        w.lockedId &&
        !w.fighters.some(f => f.id === w.lockedId && alive(f))
      ) {
        w.lockedId = 0;
      }
    }
    this.scene.update(this.slow > 0 ? dt * 0.4 : dt, w);
    this.sound.drums(w.favour, false);
    this.score = run.score + w.tally.score;

    if (this.decided === null) {
      if (boutLost(w)) this.decide(false);
      else if (boutWon(w, this.plan!)) this.decide(true);
    } else {
      this.decidedFor += dt;
      if (this.decidedFor > 1.1) this.finishBout(this.decided);
    }
  }

  private decide(won: boolean): void {
    this.decided = won;
    this.decidedFor = 0;
    this.slow = 0.8;
  }

  private finishBout(won: boolean): void {
    const run = this.run!;
    const w = this.world;
    const plan = this.plan!;
    this.next = afterBout(run, w, plan, won);
    this.folded = true;
    this.score = run.score;
    this.pickups = run.champions;
    recordBout(this.progress, run, w.tally, won, !!plan.champion);
    this.progress.taught = true;
    this.coach = null;
    progressSave.store(this.progress);

    for (const f of w.fighters) {
      if (alive(f) && f.isPlayer === won) setState(f, 'victory');
    }
    this.sound.play(won ? 'horn' : 'fall', 0.75);
    this.sound.play('crowd', won ? 0.9 : 0.4);
    if (won) this.scene.overlay.confetti(400, 120, 70, ['#fff4d8', '#e2649f']);
    this.verdictLine = won
      ? run.mode === 'gauntlet' && !run.over
        ? gauntletLine(run.round)
        : `${w.tally.kos} felled by your hand`
      : this.fellTo || 'The sand keeps what it takes';
    this.go('verdict');
  }

  private updateVerdict(dt: number): void {
    this.acc += dt * 0.6;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      stepWorld(this.world, emptyIntent(), STEP);
      this.world.events.length = 0;
    }
    this.scene.update(dt, this.world);
    const skip =
      this.age > 0.7 &&
      (this.controls.pressed('confirm') || this.controls.clicked);
    if (!skip && this.age < 2.6) return;
    const run = this.run!;
    if (this.next === 'draft') {
      this.offers = draftBoons(run.boons, run.rng);
      this.go('draft', this.offers[1]?.id);
    } else if (this.next === 'rematch') {
      this.startBout();
    } else {
      this.summary = summarise(this.progress, run, this.start!);
      this.endGameOutcome = run.victory ? 'completed' : 'died';
      this.go('results', 'done');
    }
  }

  private updateDraft(): void {
    if (this.age < 0.45) return;
    const run = this.run!;
    const choice = this.offers.length
      ? this.choose(this.menuInput(), draftHots(this.offers))
      : 'none';
    if (!choice) return;
    if (choice !== 'none') run.boons.push(choice);
    if (run.mode === 'tournament') this.go('bracket', 'go');
    else this.startBout();
  }

  private finish(): void {
    this.endGame();
  }

  // ------------------------------------------------------------ report ----

  private metrics(): Record<string, number> {
    const run = this.run;
    if (!run) return {};
    const live = this.folded ? null : this.world.tally;
    const kos = run.kos + (live?.kos ?? 0);
    return {
      arenaBoutsWon: run.boutsWon,
      arenaKos: kos,
      arenaParries: run.parries + (live?.parries ?? 0),
      arenaPeakFavour: Math.round(
        Math.max(run.peakFavour, live?.peakFavour ?? 0)
      ),
      arenaChampions: run.champions,
      arenaBiggestMelee: run.biggestMelee,
      arenaFlawless: run.flawless,
      arenaGauntletClears: run.mode === 'gauntlet' && run.victory ? 1 : 0,
      arenaTournamentWins: run.mode === 'tournament' && run.victory ? 1 : 0,
      arenaSurvivalKos: run.mode === 'survival' ? kos : 0,
      arenaFightersWon: this.progress.wonWith.length,
    };
  }

  getScore(): GameScore {
    this.extendedGameData = this.run ? this.metrics() : null;
    return super.getScore();
  }

  // ------------------------------------------------------------ render ----

  protected onRender(ctx: CanvasRenderingContext2D): void {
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
      case 'intro':
        drawIntro(ctx, this.plan!, this.age, this.clock);
        break;
      case 'fight':
        this.hud(ctx);
        this.coach?.draw(ctx, this.controls.touch);
        break;
      case 'verdict':
        this.hud(ctx);
        drawVerdict(ctx, !!this.decided, this.age, this.verdictLine);
        break;
      case 'draft':
        drawDraft(ctx, this.run!, this.offers, focus, this.age);
        break;
      case 'bracket':
        drawBracket(ctx, this.run!, focus, this.scene.colours);
        break;
      case 'results':
        drawResults(ctx, this.summary!, focus, this.age);
        break;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.scene.draw(ctx, this.world);
    if (this.summary) drawResults(ctx, this.summary, '', 9);
  }

  private hud(ctx: CanvasRenderingContext2D): void {
    const run = this.run!;
    drawHud(ctx, this.world, {
      title: this.plan!.title,
      subtitle: this.plan!.subtitle,
      score: this.score,
      boons: run.boons,
      touch: this.controls.touch,
      time: this.clock,
      reserve: this.plan!.reserve.length,
    });
  }
}

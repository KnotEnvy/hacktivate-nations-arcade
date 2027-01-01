/**
 * The shell-facing game. The battle itself lives in sim/, its pictures in
 * render/; this class feeds one input, one clock and the other's events.
 */
import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import { dimScenery } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest } from '@/lib/types';
import { Sound } from './audio/sfx';
import { VIEW } from './data/constants';
import { stageFor } from './data/stages';
import { Backdrop } from './render/backdrops';
import { Effects } from './render/effects';
import {
  drawCard,
  drawHint,
  drawHud,
  type Card,
  type Learned,
  deckHasRoom,
  drawAlarm,
  drawDeckShade,
  sunburst,
} from './render/hud';
import { makeLayer, stamp, type Layer } from './render/layer';
import { layoutFor, type Layout } from './render/layout';
import { drawBattle, drawMarks } from './render/scene';
import { drawDebrief, drawEnd, drawHangar } from './render/screens';
import { paintSprites, type SpriteSheet } from './render/sprites';
import { TITLE_HOLD } from './sim/director';
import type { GameEvent, Phase } from './sim/types';
import { gradeStage, World } from './sim/world';
import { Input, type Intent } from './ui/input';
import {
  cardAt,
  debriefButtonFor,
  inside,
  LAUNCH,
  moveSelection,
} from './ui/menu';

/** A bomb asked for during a hit-stop still goes off. */
const BOMB_BUFFER = 0.15;
const DEBRIEF_LOCK = 1;
const DEBRIEF_AUTO = 12;
const HANGAR_LOCK = 0.4;
/** The start hints are gone by this, or at the first thing the player does. */
const HINT_SECONDS = 4.4;

export interface SpaceShooterOptions {
  seed?: number;
}

export class SpaceShooterGame extends BaseGame {
  manifest: GameManifest = {
    id: 'space',
    title: 'Space Shooter',
    thumbnail: '/games/space/space-thumb.svg',
    inputSchema: ['keyboard'],
    assetBudgetKB: 100,
    tier: 2,
    description:
      'Fly four stages of a painted space war: enemy squadrons, three gun paths, wingmen, air strikes and flagship bosses.',
  };

  private world!: World;
  private input = new Input();
  private effects = new Effects();
  private backdrop = new Backdrop();
  private sound = new Sound(undefined);
  private art!: SpriteSheet;
  private vignette: Layer | null = null;
  private grain: Layer | null = null;

  private card: Card | null = null;
  private learned: Learned = untaught();
  private time = 0;
  private bombQueued = 0;
  private screenPhase: Phase = 'wave';
  private screenTime = 0;
  private selected = LAUNCH;
  /** When the player first did anything, by `time`. */
  private actedAt: number | null = null;
  private layout: Layout = layoutFor(VIEW.h);

  constructor(private readonly options: SpaceShooterOptions = {}) {
    super();
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.sound = new Sound(this.services.audio);
    this.art = paintSprites();
    this.effects.paint();
    this.vignette = paintVignette();
    this.grain = paintGrain();
    const seed = this.options.seed ?? Date.now() % 2147483647;
    this.world = new World(createRng(seed));
    this.begin();
  }

  protected onRestart(): void {
    this.world.reset();
    this.effects.clear();
    this.extendedGameData = null;
    this.begin();
  }

  /**
   * The canvas can change shape mid-run. Only the picture changes: the field,
   * and everything in it, stays as it was.
   */
  private fitScreen(): Layout {
    const next = layoutFor(this.canvas.height);
    if (next !== this.layout) {
      this.layout = next;
      this.input.liftFinger();
    }
    return next;
  }

  private begin(): void {
    this.input.prime(this.services.input);
    // Touch devices fire on their own: the pad has no fire button.
    this.input.touch = isCoarse();
    this.card = null;
    this.learned = untaught();
    this.actedAt = null;
    this.time = 0;
    this.bombQueued = 0;
    this.screenPhase = 'wave';
    this.screenTime = 0;
    this.selected = LAUNCH;
    this.backdrop.show(stageFor(1));
    this.consume();
    this.sync();
  }

  protected onUpdate(rawDt: number): void {
    const dt = Math.min(rawDt, 1 / 30);
    const world = this.world;
    this.time += dt;
    this.sound.update(dt, world);
    const { k } = this.fitScreen();
    const intent = this.input.read(this.services.input, dt, k);

    this.screenTime += dt;

    if (world.phase === 'debrief') this.debrief(intent);
    else if (world.phase === 'hangar') this.hangar(intent);
    else this.fight(dt, intent);
    // after the step, so a new screen never draws with the last one's clock
    if (world.phase !== this.screenPhase) {
      // the flagship arrives with a jolt
      if (this.screenPhase === 'boss-warning' && world.phase === 'boss') {
        this.effects.shake.add(0.6);
      }
      this.screenPhase = world.phase;
      this.screenTime = 0;
      if (world.phase === 'hangar') this.selected = LAUNCH;
    }

    this.consume();
    this.effects.update(dt);
    this.backdrop.update(dt, getPlayerSettings().reducedMotion);
    if (this.card) {
      this.card.t += dt;
      if (this.card.t >= this.card.seconds) this.card = null;
    }
    this.sync();
    if (world.phase === 'over') {
      this.endGameOutcome = 'died';
      this.endGame();
    }
  }

  private fight(dt: number, intent: Intent): void {
    const { left, right, up, down, dragX, dragY, fire, bomb } = intent.play;
    if (left || right || up || down || dragX || dragY)
      this.learned.moved = true;
    // A touch screen fires by itself, so that line is read rather than done
    if (fire && (!this.input.touch || this.time > 4)) this.learned.fired = true;
    if (bomb) this.learned.bombed = true;
    const moving = left || right || up || down || dragX || dragY;
    if (moving || bomb || (fire && !this.input.touch)) {
      this.actedAt ??= this.time;
    }
    if (intent.play.bomb) this.bombQueued = BOMB_BUFFER;
    const step = this.effects.hitStop.filter(dt);
    if (step > 0) {
      intent.play.bomb = this.bombQueued > 0;
      this.bombQueued = 0;
      this.world.step(step, intent.play);
    } else {
      this.bombQueued = Math.max(0, this.bombQueued - dt);
    }
  }

  private debrief(intent: Intent): void {
    if (this.screenTime < DEBRIEF_LOCK) return;
    const button = debriefButtonFor(this.canvas.height);
    const tapped = intent.tap && inside(button, intent.tap.x, intent.tap.y);
    if (intent.confirm || tapped || this.screenTime > DEBRIEF_AUTO) {
      this.world.finishDebrief();
      this.sound.menu('move');
    }
  }

  private hangar(intent: Intent): void {
    if (this.screenTime < HANGAR_LOCK) return;
    if (intent.hover) {
      const { x, y } = intent.hover;
      const over = cardAt(x, y, this.canvas.height);
      if (over >= 0) this.selected = over;
    }
    if (intent.dx || intent.dy) {
      this.selected = moveSelection(this.selected, intent.dx, intent.dy);
      this.sound.menu('move');
    }
    let chosen = intent.confirm ? this.selected : -1;
    if (intent.tap) {
      const hit = cardAt(intent.tap.x, intent.tap.y, this.canvas.height);
      if (hit >= 0) chosen = this.selected = hit;
    }
    if (intent.back) chosen = LAUNCH;
    if (chosen === LAUNCH) {
      this.effects.clear();
      this.world.launch();
      this.backdrop.show(stageFor(this.world.stage));
      this.input.prime(this.services.input);
    } else if (chosen >= 0) {
      this.sound.menu(this.world.buy(chosen) ? 'fit' : 'no');
    }
  }

  private consume(): void {
    const events = this.world.events;
    for (const event of events) {
      // the flagship's bounty is lettered on its card, not popped as well
      const bounty =
        event.type === 'popup' &&
        event.tone === 'elite' &&
        this.card?.kind === 'down';
      if (!bounty) this.effects.handle(event);
      this.sound.handle(event);
      this.announce(event);
    }
    events.length = 0;
  }

  private announce(event: GameEvent): void {
    if (event.type === 'wave') {
      const opening = event.wave === 1;
      this.card = {
        kind: opening ? 'stage' : 'wave',
        t: 0,
        seconds: opening ? TITLE_HOLD : 1.8,
      };
    } else if (event.type === 'bossWarning') {
      this.card = { kind: 'boss', t: 0, seconds: 2.2 };
    } else if (event.type === 'bossPhase') {
      this.card = { kind: 'phase', t: 0, seconds: 1.4 };
    } else if (event.type === 'death') {
      this.card = null;
    } else if (event.type === 'bossDown') {
      this.card = { kind: 'down', t: 0, seconds: 2.6 };
    } else if (
      event.type === 'popup' &&
      event.tone === 'elite' &&
      this.card?.kind === 'down'
    ) {
      this.card.note = event.text;
    }
  }

  /** How strongly the start hints show: nothing once the player has begun. */
  private hintAlpha(): number {
    const world = this.world;
    if (world.stage !== 1 || world.wave !== 0) return 0;
    if (world.phase === 'debrief' || world.phase === 'hangar') return 0;
    const alpha = Math.min(
      (this.time - 0.2) * 4,
      (HINT_SECONDS - this.time) * 2.5
    );
    if (this.actedAt === null) return alpha;
    return Math.min(alpha, 1 - (this.time - this.actedAt) * 5);
  }

  /** Keeps the shell's numbers and the achievement facts current. */
  private sync(): void {
    const w = this.world;
    this.score = w.score;
    this.pickups = w.coins;
    const t = w.totals;
    this.extendedGameData = {
      maxCombo: w.maxCombo,
      totalKills: t.kills,
      level: w.stage,
      wave: w.wave + 1,
      waves_completed: t.wavesCompleted,
      bosses_defeated: t.bossesDefeated,
      max_stage: w.stage,
      enemies_destroyed: t.kills,
      powerups_collected: t.powerUps,
      survival_time: Math.floor(t.playTime),
      space_wingmen: t.maxWingmen,
      space_flawless: t.flawlessBosses,
      space_tour: t.stagesCleared,
    };
  }

  protected onResume(): void {
    this.input.prime(this.services.input);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const world = this.world;
    const settings = getPlayerSettings();
    const layout = this.fitScreen();
    const { h, tall, top, fieldH, k } = layout;

    ctx.save();
    this.effects.shake.apply(ctx);
    this.backdrop.draw(ctx, settings.flashes, h);
    dimScenery(ctx, -40, -40, VIEW.w + 80, h + 80);
    if (tall) {
      // the field, between the panels: off it is off the screen, as on 4:3
      ctx.beginPath();
      ctx.rect(0, top, VIEW.w, fieldH);
      ctx.clip();
      ctx.translate(0, top);
    }
    // Advice goes under the ships and their fire, so it never hides either
    const hint = this.hintAlpha();
    const deck = deckHasRoom(layout);
    const touched = this.input.touch;
    if (!deck) drawHint(ctx, touched, this.learned, hint, layout);
    const boss = world.boss;
    if (boss && world.phase === 'boss-down') {
      const alpha = Math.min(0.5, world.phaseClock * 0.4);
      sunburst(ctx, boss.x, boss.y * k, 560, this.time, alpha);
    }
    drawBattle(
      ctx,
      this.art,
      world,
      this.time,
      k,
      tall ? undefined : () => drawDeckShade(ctx),
      () => {
        this.effects.draw(ctx, k);
        this.effects.drawPopups(ctx, k);
      }
    );
    drawMarks(ctx, world, k);
    ctx.restore();

    stamp(ctx, this.vignette, VIEW.w / 2, top + fieldH / 2, VIEW.w, fieldH);
    if (this.grain) {
      const still = settings.reducedMotion;
      const frame = still ? 0 : Math.floor(this.time * 12);
      const ox = (frame * 97) % 256;
      const oy = (frame * 61) % 256;
      for (let x = -ox; x < VIEW.w; x += 256) {
        for (let y = -oy; y < h; y += 256) {
          ctx.drawImage(this.grain.canvas, x, y, 256, 256);
        }
      }
    }
    if (world.phase === 'boss-warning') {
      drawAlarm(ctx, top, fieldH, this.time);
    }
    this.effects.drawFlash(ctx, h);

    const touch = this.input.touch;
    if (world.phase === 'debrief') {
      const grade = gradeStage(world.stats);
      drawDebrief(ctx, world, grade, this.screenTime, touch, h);
    } else if (world.phase === 'hangar') {
      drawHangar(ctx, world, this.selected, touch, h);
    } else {
      drawHud(ctx, world, touch, layout, this.learned.moved);
      if (deck) drawHint(ctx, touch, this.learned, hint, layout);
      if (this.card) drawCard(ctx, world, this.card, layout);
    }
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    const { h, top, k } = this.fitScreen();
    this.backdrop.draw(ctx, false, h);
    dimScenery(ctx, 0, 0, VIEW.w, h);
    ctx.save();
    ctx.translate(0, top);
    drawBattle(ctx, this.art, this.world, this.time, k);
    ctx.restore();
    // over the whole picture: there are no panels to hide a step at its edge
    stamp(ctx, this.vignette, VIEW.w / 2, h / 2, VIEW.w, h);
    drawEnd(ctx, this.world, h);
  }

  finishRun(): void {
    if (!this.isRunning) return;
    this.sync();
    this.endGameOutcome = 'completed';
    super.finishRun();
  }

  protected onDestroy(): void {
    this.effects.clear();
  }
}

const untaught = (): Learned => ({ moved: false, fired: false, bombed: false });

/** True on devices whose main pointer is a finger. */
function isCoarse(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)')?.matches === true
  );
}

function paintVignette(): Layer | null {
  return makeLayer(
    VIEW.w,
    VIEW.h,
    ctx => {
      const g = ctx.createRadialGradient(400, 300, 230, 400, 300, 540);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(0, 0, 6, 0.62)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    },
    1
  );
}

/** Film grain: a tile of fine speckle drifted across the picture. */
function paintGrain(): Layer | null {
  return makeLayer(
    256,
    256,
    ctx => {
      const rng = createRng(21);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle =
          rng() < 0.5 ? 'rgba(255, 244, 220, 0.07)' : 'rgba(0, 0, 0, 0.13)';
        ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 256), 1, 1);
      }
    },
    1
  );
}

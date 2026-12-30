import { BaseGame } from '@/games/shared/BaseGame';
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest } from '@/lib/types';
import { Sound } from './audio/sfx';
import { Effects } from './render/effects';
import { drawBanner, drawHints, drawHud, type Learned } from './render/hud';
import { Phosphor } from './render/phosphor';
import { drawCraft, drawMarks, drawScene } from './render/scene';
import { drawEnd, drawRefit } from './render/screens';
import { World } from './sim/world';
import { Input, type Intent } from './ui/input';
import { cardRects, inside } from './ui/layout';

/** Refit cards ignore presses briefly, so a held trigger cannot pick one. */
const REFIT_LOCK = 0.6;
const WARP_BUFFER = 0.1;

export interface AsteroidsOptions {
  seed?: number;
}

export class AsteroidsGame extends BaseGame {
  manifest: GameManifest = {
    id: 'asteroids',
    title: 'Asteroids',
    thumbnail: '/games/asteroids/asteroids-thumb.svg',
    inputSchema: ['keyboard'],
    assetBudgetKB: 120,
    tier: 2,
    description:
      'Fly by pure inertia across a vector monitor: split rocks, duel saucers, refit between sectors and take on the monolith and the mothership.',
  };

  private world!: World;
  private readonly phosphor = new Phosphor();
  private readonly effects = new Effects();
  private readonly input = new Input();
  private sound!: Sound;
  private time = 0;
  private refitTime = 0;
  private selected = 1;
  private warpQueued = 0;
  private touch = false;
  /** The guns hold their own trigger: on to begin with where the trigger is a thumb. */
  private autoFire = isCoarse();
  /** First-sector hints go as each thing is done. */
  private learned: Learned = untaught();
  private aborted = false;

  constructor(private readonly options: AsteroidsOptions = {}) {
    super();
  }

  protected onInit(): void {
    this.renderBaseHud = false;
    this.endGameSound = null;
    this.sound = new Sound(this.services.audio);
    this.phosphor.paint();
    const seed = this.options.seed ?? Date.now() % 2147483647;
    this.world = new World(createRng(seed));
    this.begin();
  }

  protected onRestart(): void {
    this.extendedGameData = null;
    this.begin();
  }

  private begin(): void {
    this.world.reset();
    this.effects.clear();
    this.phosphor.clear();
    this.input.prime(this.services.input);
    this.touch = isCoarse();
    this.time = 0;
    this.refitTime = 0;
    this.selected = 1;
    this.warpQueued = 0;
    this.aborted = false;
    this.learned = untaught();
    this.consume();
    this.sync();
  }

  protected onUpdate(rawDt: number): void {
    const dt = Math.min(rawDt, 1 / 30);
    const world = this.world;
    this.time += dt;
    const intent = this.input.read(this.services.input, dt);
    if (this.services.input.getTouches().length) this.touch = true;

    if (intent.auto) this.autoFire = !this.autoFire;
    if (world.phase === 'upgrade') this.refit(dt, intent);
    else this.fly(dt, intent);

    this.consume();
    this.effects.update(dt);
    this.sound.loop(dt, world);
    this.phosphor.advance(dt);
    this.sync();
    if (world.phase === 'over') {
      this.endGameOutcome = 'died';
      this.endGame();
    }
  }

  private fly(dt: number, intent: Intent): void {
    this.refitTime = 0;
    const { left, right, thrust, fire, warp } = intent.play;
    if (left || right) this.learned.turned = true;
    if (thrust) this.learned.thrust = true;
    if (fire) this.learned.fired = true;
    if (warp) this.learned.warped = true;
    if (this.autoFire) intent.play.fire = true;
    if (intent.play.warp) this.warpQueued = WARP_BUFFER;
    const step = this.effects.hitStop.filter(dt);
    if (step <= 0) {
      this.warpQueued = Math.max(0, this.warpQueued - dt);
      return;
    }
    intent.play.warp = this.warpQueued > 0;
    this.warpQueued = 0;
    this.world.step(step, intent.play);
  }

  private refit(dt: number, intent: Intent): void {
    if (this.refitTime === 0) this.selected = 1;
    this.refitTime += dt;
    const count = this.world.offers.length;
    if (intent.step) {
      this.selected = (this.selected + intent.step + count) % count;
      this.sound.move();
    }
    const over = (at: { x: number; y: number } | null) =>
      at ? cardRects.findIndex(r => inside(r, at.x, at.y)) : -1;
    const hovered = over(intent.hover);
    if (hovered >= 0 && hovered < count) this.selected = hovered;
    if (this.refitTime < REFIT_LOCK) return;

    const tapped = over(intent.tap);
    let choice = -1;
    if (intent.pick >= 0 && intent.pick < count) choice = intent.pick;
    else if (tapped >= 0 && tapped < count) choice = tapped;
    else if (intent.confirm) choice = this.selected;
    if (choice >= 0 && this.world.chooseUpgrade(choice)) {
      this.sound.choose();
      this.refitTime = 0;
    }
  }

  private consume(): void {
    for (const event of this.world.events) {
      this.effects.handle(event);
      this.sound.event(event);
    }
    this.world.events.length = 0;
  }

  /** Mirrors the run into the fields the platform reads. */
  private sync(): void {
    const w = this.world;
    this.score = w.score;
    this.pickups = w.pickups;
    this.extendedGameData = {
      maxCombo: w.maxCombo,
      totalKills: w.totals.kills,
      wave: w.wave,
      lives: w.lives,
      ast_waves: w.totals.wavesCleared,
      ast_sector: w.wave,
      ast_rocks: w.totals.rocks,
      ast_saucers: w.totals.saucers,
      ast_hunters: w.totals.hunters,
      ast_combo: w.maxCombo,
      ast_flawless: w.totals.flawless,
      ast_upgrades: w.totals.upgrades,
      ast_monoliths: w.totals.monoliths,
      ast_motherships: w.totals.motherships,
    };
  }

  protected onResume(): void {
    this.input.prime(this.services.input);
    this.warpQueued = 0;
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const world = this.world;
    ctx.save();
    if (getPlayerSettings().screenShake) this.effects.shake.apply(ctx);
    this.phosphor.present(
      ctx,
      beam => {
        drawScene(beam, world, this.time);
        this.effects.draw(beam);
      },
      beam => {
        if (world.phase !== 'upgrade') {
          drawCraft(beam, world, this.time);
          drawMarks(beam, world);
        }
        this.effects.drawPopups(beam);
        if (world.phase === 'upgrade') {
          drawRefit(
            beam,
            world,
            this.selected,
            this.refitTime >= REFIT_LOCK,
            this.touch
          );
          return;
        }
        drawHud(beam, world, this.touch, this.autoFire);
        drawBanner(beam, world);
        if (world.wave === 1)
          drawHints(beam, world, this.touch, this.autoFire, this.learned);
      }
    );
    ctx.restore();
    this.effects.drawFlash(ctx);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.phosphor.present(
      ctx,
      () => {},
      beam => {
        const c = beam.ctx;
        c.save();
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(1, 6, 4, 0.86)';
        c.fillRect(0, 0, 800, 600);
        c.restore();
        drawEnd(beam, this.world, this.aborted);
      }
    );
  }

  finishRun(): void {
    if (!this.isRunning) return;
    this.sync();
    this.aborted = true;
    this.endGameOutcome = 'completed';
    super.finishRun();
  }

  protected onDestroy(): void {
    this.effects.clear();
  }
}

const untaught = (): Learned => ({
  turned: false,
  thrust: false,
  fired: false,
  warped: false,
});

/** True on devices whose main pointer is a finger. */
function isCoarse(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)')?.matches === true
  );
}

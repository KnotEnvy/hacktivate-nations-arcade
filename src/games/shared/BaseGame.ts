// ===== src/games/shared/BaseGame.ts =====
import {
  GameModule,
  GameManifest,
  Services,
  GameScore,
  type RunEnding,
  type RunPhase,
} from '@/lib/types';
import { getGameDefinition } from '@/games/definitions';
import type { SoundName } from '@/services/AudioManager';
import type { SessionOutcome } from '@/services/Analytics';
import { GAME_CONFIG } from '@/lib/constants';
import { announceRun } from '@/services/runReceipts';
import { contrastText } from './fx/comfort';

export abstract class BaseGame implements GameModule {
  protected canvas!: HTMLCanvasElement;
  protected ctx!: CanvasRenderingContext2D;
  protected services!: Services;

  protected isRunning: boolean = false;
  protected isPaused: boolean = false;
  /** Every second the game has been updated, menus included. */
  protected gameTime: number = 0;
  /** Seconds of real play, which is what a run is timed and paid by. */
  protected playTime = 0;
  /** Play time when the run was decided; see stopRunClock. */
  private decidedAt: number | null = null;
  private resultTaken = false;
  /** Set by a game whose outcome does not say how the run reads. */
  protected endingWords: RunEnding | null = null;
  /**
   * No receipt was kept for this end (torn down mid-run, or never played), so
   * a game must not clear anything it still owes.
   */
  protected tornDown = false;

  protected score: number = 0;
  protected pickups: number = 0;
  protected startTime: number = 0;

  // Extended game data for achievements
  protected extendedGameData: Record<string, unknown> | null = null;

  // HUD controls and helpers
  protected renderBaseHud: boolean = true; // allow games to disable base HUD if desired

  // What endGame() plays and reports. Defaults match the historical
  // behaviour (every run ended on the losing sound as a death); a game that
  // can be WON sets these before calling endGame() so a victory does not
  // end on 'game_over'.
  protected endGameSound: SoundName | null = 'game_over';
  protected endGameOutcome: SessionOutcome = 'died';
  protected getHudStartY(): number {
    return 100;
  } // where game-specific HUD should start drawing

  abstract manifest: GameManifest;

  init(canvas: HTMLCanvasElement, services: Services): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.services = services;

    // Set canvas size
    this.resize(GAME_CONFIG.CANVAS_WIDTH, GAME_CONFIG.CANVAS_HEIGHT);

    this.startTime = Date.now();
    this.isRunning = true;

    // Initialize game-specific logic
    this.onInit();
  }

  update(dt: number): void {
    if (!this.isRunning || this.isPaused) return;

    this.gameTime += dt;
    const before = this.runPhase();
    if (before === 'play') this.countPlay(dt);
    this.onUpdate(dt);
    const after = this.runPhase();
    // The very press that starts play may also settle it.
    if (before === 'menu' && after !== 'menu') this.countPlay(dt);
    if (after === 'decided' && this.hasPlayed()) this.stopRunClock();
  }

  private countPlay(dt: number): void {
    // A visit becomes a game played here, not when the cabinet is opened.
    if (this.playTime === 0) {
      this.services?.analytics?.trackGameStart?.(this.manifest.id);
    }
    this.playTime += dt;
  }

  /**
   * Where the run stands. A game with a title, menus, training or its own recap
   * says so here: none of those is play.
   */
  protected runPhase(): RunPhase {
    return getGameDefinition(this.manifest.id)?.runPhase?.(this) ?? 'play';
  }

  opensOnTitle(): boolean {
    return getGameDefinition(this.manifest.id)?.ownTitle ?? false;
  }

  /** False until real play starts: such a visit is never recorded. */
  hasPlayed(): boolean {
    return this.playTime > 0;
  }

  /** The result is settled, whether or not the recap has been closed. */
  isDecided(): boolean {
    return this.decidedAt !== null;
  }

  /** How the run ended, for the shell to word. */
  getEnding(): RunEnding {
    if (!this.hasPlayed()) return 'quit';
    const own =
      this.endingWords ?? getGameDefinition(this.manifest.id)?.ending?.(this);
    if (own) return own;
    if (this.endGameOutcome === 'completed') return 'won';
    return this.endGameOutcome === 'abandoned' ? 'quit' : 'lost';
  }

  /**
   * The finished run to record. Handed over once, so no exit can record it
   * twice, and never for a visit that was not played.
   */
  takeRunResult(): GameScore | null {
    if (this.isRunning || this.resultTaken || !this.hasPlayed()) return null;
    this.resultTaken = true;
    return this.getScore();
  }

  render(ctx: CanvasRenderingContext2D): void {
    // A finished run keeps its last frame on screen under the run shell's
    // summary, unless the game draws its own ending.
    if (!this.isRunning && !this.onRenderEnded) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // High contrast rims every word the frame writes, in every game.
    const restoreText = contrastText(ctx);
    try {
      if (!this.isRunning) {
        this.onRenderEnded?.(ctx);
        return;
      }

      this.onRender(ctx);

      // Render UI overlay
      this.renderUI(ctx);
    } finally {
      restoreText();
    }
  }

  pause(): void {
    this.isPaused = true;
    this.onPause?.();
  }

  resume(): void {
    this.isPaused = false;
    this.onResume?.();
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
    this.onResize?.(width, height);
  }

  destroy(): void {
    if (this.isRunning) {
      // Leaving the cabinet is not a defeat: no game-over sting.
      this.endGameSound = null;
      this.endGameOutcome = 'abandoned';
      this.tornDown = true;
      this.endGame();
    }
    this.onDestroy?.();
  }

  isGameOver(): boolean {
    return !this.isRunning;
  }

  getScore(): GameScore {
    // Play time accumulates dt only while playing — wall clock would count
    // hidden-tab/idle hours as play.
    const timePlayedMs = this.runTimeMs();
    const coinsEarned = this.hasPlayed() ? this.coinsSoFar() : 0;

    const baseScore = {
      score: this.score,
      pickups: this.pickups,
      timePlayedMs,
      coinsEarned,
    };

    // Return extended data if available (for achievements), otherwise base score
    return this.extendedGameData
      ? { ...baseScore, ...this.extendedGameData }
      : baseScore;
  }

  /** What the run has earned so far: the number the player is paid. */
  protected coinsSoFar(): number {
    return (
      this.services?.currency?.calculateGameReward?.(
        {
          gameId: this.manifest.id,
          score: this.score,
          pickups: this.pickups,
          timePlayedMs: this.runTimeMs(),
        },
        this.services.currency.getBonusMultiplier?.() ?? 1
      ) ?? 0
    );
  }

  /** The coins a change to score or pickups is worth, for "+N coins" text. */
  protected coinsFrom(change: () => void): number {
    const before = this.coinsSoFar();
    change();
    return this.coinsSoFar() - before;
  }

  /**
   * Call when the run is decided but the game still shows its own summary, so
   * reading that screen changes neither the play time nor the coins on it.
   */
  protected stopRunClock(): void {
    this.decidedAt ??= this.playTime;
  }

  private runTimeMs(): number {
    return Math.round((this.decidedAt ?? this.playTime) * 1000);
  }

  restart(): void {
    this.tornDown = false;
    this.score = 0;
    this.pickups = 0;
    this.gameTime = 0;
    this.playTime = 0;
    this.decidedAt = null;
    this.resultTaken = false;
    this.endingWords = null;
    this.startTime = Date.now();
    this.isRunning = true;
    this.isPaused = false;

    this.onRestart?.();
  }

  /** End the run early but keep what was earned. */
  finishRun(): void {
    this.endGame();
  }

  /** The player chose to stop: the run is over, not lost. */
  quitRun(): void {
    if (!this.isRunning) return;
    if (!this.isDecided()) {
      this.endingWords = 'quit';
      this.endGameSound = null;
    }
    this.finishRun();
  }

  protected endGame(): void {
    if (!this.isRunning) return;

    this.isRunning = false;
    const finalScore = this.getScore();
    // Nothing was played: nothing to sound, pay, report or keep a receipt for.
    if (!this.hasPlayed()) {
      this.tornDown = true;
      this.onGameEnd?.(finalScore);
      return;
    }

    // First of all: onGameEnd may clear what this run earned from the save.
    if (!this.tornDown) announceRun(this.manifest.id, finalScore);

    // The end-of-run sound (see endGameSound).
    if (this.endGameSound) this.services?.audio?.playSound?.(this.endGameSound);

    // Award coins
    this.services?.currency?.addCoins?.(
      finalScore.coinsEarned,
      `game_${this.manifest.id}`
    );

    // Track analytics
    this.services?.analytics?.trackGameEnd?.(
      this.manifest.id,
      finalScore.score,
      finalScore.coinsEarned,
      this.endGameOutcome
    );

    this.services?.analytics?.trackCurrencyTransaction?.(
      finalScore.coinsEarned,
      `game_${this.manifest.id}`,
      this.services?.currency?.getCurrentCoins?.() ?? 0
    );

    this.onGameEnd?.(finalScore);
    // Many games add their achievement figures in onGameEnd.
    if (!this.tornDown) announceRun(this.manifest.id, this.getScore());
  }

  protected renderUI(ctx: CanvasRenderingContext2D): void {
    if (this.renderBaseHud) {
      // Score display
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px Arial';
      ctx.textAlign = 'left';
      ctx.fillText(`Score: ${this.score}`, 20, 40);
      // Pickups display
      ctx.fillText(`Coins: ${this.coinsSoFar()}`, 20, 70);
    }

    // Game-specific UI
    this.onRenderUI?.(ctx);
  }

  // Abstract methods for subclasses
  protected abstract onInit(): void;
  protected abstract onUpdate(dt: number): void;
  protected abstract onRender(ctx: CanvasRenderingContext2D): void;

  // Optional lifecycle hooks
  protected onPause?(): void;
  protected onResume?(): void;
  protected onResize?(width: number, height: number): void;
  protected onDestroy?(): void;
  protected onRestart?(): void;
  protected onGameEnd?(finalScore: GameScore): void;
  protected onRenderUI?(ctx: CanvasRenderingContext2D): void;
  /**
   * Draw the frame shown once the run has ended (after endGame). Optional:
   * without it the last live frame stays on screen. Keep it static —
   * the loop stops shortly after game over, so nothing here animates.
   */
  protected onRenderEnded?(ctx: CanvasRenderingContext2D): void;
}

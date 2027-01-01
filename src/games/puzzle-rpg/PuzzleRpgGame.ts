// The Unlit Road: trace ink across runes, relight a mountain's lanterns.

import { BaseGame } from '@/games/shared/BaseGame';
import { GameSave } from '@/games/shared/save/GameSave';
import { idleTime } from '@/games/shared/fx/comfort';
import type { GameManifest, GameScore, RunPhase } from '@/lib/types';
import { Sounds } from './audio/sfx';
import { levelFor } from './progress/campaign';
import { parseSave, type SaveData } from './progress/save';
import { clearSheets, fitSheets, holdPainting, paintAhead, paintSoon } from './render/paint';
import { Input, type Host, type Screen } from './scenes/common';
import { screenFor } from './scenes/open';
import { TitleScreen } from './scenes/title';
import { BattleScreen } from './scenes/battle';
import { PuzzleScreen } from './scenes/puzzle';

/** The longest session the server will believe. */
const MAX_SESSION_MS = (4 * 60 - 1) * 60 * 1000;

export class PuzzleRpgGame extends BaseGame implements Host {
  manifest: GameManifest = {
    id: 'puzzle-rpg',
    title: 'Puzzle RPG',
    thumbnail: '/games/puzzle-rpg/puzzle-rpg-thumb.webp',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 260,
    tier: 4,
    category: 'RPG',
    tagline: 'Solve puzzles, level a party',
    description:
      'The Unlit Road: trace one brush stroke across the runes, solve lantern, ink and ward puzzles, and relight a mountain.',
  };

  protected renderBaseHud = false;

  private readonly store = new GameSave<SaveData>('puzzle-rpg', parseSave);
  save: SaveData = parseSave(null);
  input = new Input();
  sounds = new Sounds(() => this.services);
  screen!: Screen;
  private seconds = 0;
  tall: number | null = null;

  /** Times idle motion only, so it stands still with Reduce motion on. */
  get clock(): number {
    return idleTime(this.seconds);
  }

  protected onInit(): void {
    this.endGameSound = null;
    this.reset();
  }

  protected onRestart(): void {
    this.reset();
  }

  private reset(): void {
    this.tall = this.canvas.height > 600 ? this.canvas.height : null;
    this.save = this.store.load();
    this.input.disarm();
    this.seconds = 0;
    this.go(new TitleScreen(this));
  }

  protected runPhase(): RunPhase {
    const screen = this.screen;
    if (screen instanceof BattleScreen || screen instanceof PuzzleScreen) {
      return 'play';
    }
    // Towns and maps count once there has been a fight to go with them.
    return screen instanceof TitleScreen || !this.hasPlayed() ? 'menu' : 'play';
  }

  /** The shell makes the canvas taller on a phone held upright, and back. */
  private fitScreen(): void {
    const tall = this.canvas.height > 600 ? this.canvas.height : null;
    if (tall === this.tall) return;
    this.tall = tall;
    this.screen.resized();
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.seconds += dt;
    this.input.update(this.services.input, dt);
    this.screen.update(dt);
  }

  get over(): boolean {
    return !this.isRunning;
  }

  /** The same scene, without the buttons that no longer work. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    fitSheets(ctx.canvas);
    ctx.save();
    this.screen.draw(ctx);
    ctx.restore();
    paintAhead();
  }

  protected onPause(): void {
    // Whatever is held now must be pressed again after the menu closes.
    this.input.disarm();
    this.persist();
  }

  protected onDestroy(): void {
    this.persist();
    paintSoon([]);
    clearSheets();
  }

  // --- what the screens ask of the game -------------------------------------

  persist(): void {
    if (this.save.started) this.store.store(this.save);
  }

  go(screen: Screen): void {
    this.screen = screen;
    holdPainting();
  }

  enter(): void {
    this.go(screenFor(this));
  }

  award(score: number, pickups = 0): void {
    this.score += Math.round(score);
    this.pickups += pickups;
  }

  stat(type: string, value: number): void {
    this.services?.achievements?.trackGameSpecificStat?.('puzzle-rpg', type, value);
  }

  bank(outcome: 'completed' | 'died'): void {
    this.persist();
    this.endGameOutcome = outcome;
    if (outcome === 'completed') this.endingWords = 'quit';
    this.endGame();
  }

  seed(): number {
    return 1 + Math.floor(Math.random() * 2147483000);
  }

  // --- the arcade's view -----------------------------------------------------

  private metrics(): Record<string, number> {
    const { stats, cleared, solved, seen, xp } = this.save;
    return {
      prpg_battles: stats.battles,
      prpg_puzzles: solved.length,
      prpg_bosses: stats.bosses,
      prpg_story: seen.includes('ending') ? 1 : 0,
      prpg_tower_floor: stats.towerBest,
      prpg_rings: stats.rings,
      prpg_clean_puzzles: stats.cleanPuzzles,
      prpg_nodes: cleared.length,
      prpg_max_level: levelFor(xp),
    };
  }

  getScore(): GameScore {
    this.extendedGameData = this.metrics();
    const score = super.getScore();
    return { ...score, timePlayedMs: Math.min(score.timePlayedMs, MAX_SESSION_MS) };
  }
}

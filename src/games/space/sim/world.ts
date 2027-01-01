// The whole battle as data. No drawing, no sound, no clocks of its own: the
// caller steps it and reads `events`.
import { VIEW } from '../data/constants';
import { stageFor, tourOf, WAVES_PER_STAGE } from '../data/stages';
import { noUpgrades, UPGRADES, upgradeCost } from '../data/upgrades';
import { createBoss, updateBoss } from './bosses';
import { resolveCollisions } from './combat';
import { Director, TITLE_HOLD } from './director';
import { updateEnemies } from './enemies';
import {
  fireGuns,
  freshPlayer,
  movePlayer,
  moveShots,
  dropBomb,
} from './player';
import type {
  Boss,
  Controls,
  Enemy,
  FoeShot,
  GameEvent,
  Hazard,
  Hulk,
  Phase,
  Pickup,
  Player,
  Shot,
  StageStats,
  Upgrades,
  Wingman,
} from './types';

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

const DYING_SECONDS = 1.9;

const noStats = (): StageStats => ({
  salvage: 0,
  kills: 0,
  damageTaken: 0,
  powerUps: 0,
  maxCombo: 0,
  bossTime: 0,
  groupClears: 0,
});

const noTotals = () => ({
  kills: 0,
  powerUps: 0,
  wavesCompleted: 0,
  bossesDefeated: 0,
  stagesCleared: 0,
  flawlessBosses: 0,
  maxWingmen: 0,
  playTime: 0,
});

export function gradeStage(s: StageStats): Grade {
  let points = [30, 22, 14, 8][s.damageTaken] ?? 4;
  points += Math.min(20, s.maxCombo);
  points += Math.min(35, s.groupClears * 2.5);
  points += s.bossTime < 45 ? 15 : s.bossTime < 75 ? 11 : 6;
  if (points >= 90) return 'S';
  if (points >= 76) return 'A';
  if (points >= 62) return 'B';
  if (points >= 45) return 'C';
  return 'D';
}

export class World {
  readonly events: GameEvent[] = [];
  readonly shots: Shot[] = [];
  readonly foeShots: FoeShot[] = [];
  readonly enemies: Enemy[] = [];
  readonly hazards: Hazard[] = [];
  readonly items: Pickup[] = [];
  readonly wingmen: Wingman[] = [];
  readonly squads = new Map<number, { size: number; killed: number }>();
  boss: Boss | null = null;
  hulk: Hulk | null = null;
  player!: Player;
  upgrades: Upgrades = noUpgrades();

  phase: Phase = 'wave';
  phaseClock = 0;
  stage = 1;
  /** 0-based index into the stage's waves. */
  wave = 0;
  score = 0;
  /** Coins picked up this run: what the arcade pays out on. */
  coins = 0;
  /** Coins still to spend in the hangar. */
  wallet = 0;
  private stageStartCoins = 0;
  combo = 0;
  comboClock = 0;
  maxCombo = 0;
  totals = noTotals();
  stats = noStats();

  private director = new Director();
  private ids = 0;
  private waveBeat = 0;

  constructor(readonly rng: () => number) {
    this.reset();
  }

  reset(): void {
    this.upgrades = noUpgrades();
    this.player = freshPlayer(this);
    this.clearField();
    this.wingmen.length = 0;
    this.items.length = 0;
    this.events.length = 0;
    this.stage = 1;
    this.score = 0;
    this.coins = 0;
    this.wallet = 0;
    this.stageStartCoins = 0;
    this.combo = 0;
    this.comboClock = 0;
    this.maxCombo = 0;
    this.totals = noTotals();
    this.stats = noStats();
    this.startWave(0);
  }

  nextId(): number {
    return ++this.ids;
  }

  emit(event: GameEvent): void {
    this.events.push(event);
  }

  /** Enemy rounds quicken a little each stage. */
  /** How much faster hostile guns cycle as the campaign goes round. */
  get aggression(): number {
    return Math.min(2.2, 1 + (this.stage - 1) * 0.11);
  }

  get bulletPace(): number {
    return Math.min(1.5, 0.86 + (this.stage - 1) * 0.07);
  }

  addScore(points: number): void {
    if (this.phase === 'dying' || this.phase === 'over') return;
    this.score += points;
  }

  breakCombo(): void {
    this.combo = 0;
    this.comboClock = 0;
  }

  private clearField(): void {
    this.shots.length = 0;
    this.foeShots.length = 0;
    this.enemies.length = 0;
    this.hazards.length = 0;
    this.squads.clear();
    this.boss = null;
    this.hulk = null;
  }

  private setPhase(phase: Phase, seconds = 0): void {
    this.phase = phase;
    this.phaseClock = seconds;
  }

  startWave(index: number): void {
    this.wave = index;
    this.setPhase('wave');
    this.waveBeat = 0;
    this.squads.clear();
    this.director.load(
      stageFor(this.stage).waves[index],
      index === 0 ? TITLE_HOLD : 0
    );
    this.emit({ type: 'wave', stage: this.stage, wave: index + 1 });
  }

  private startBossWarning(): void {
    this.setPhase('boss-warning', 2.2);
    this.emit({ type: 'bossWarning', name: stageFor(this.stage).bossName });
  }

  killBoss(): void {
    const b = this.boss;
    if (!b || this.phase !== 'boss') return;
    const bounty = 5000 + this.stage * 2000;
    this.addScore(bounty);
    this.coins += 20;
    this.totals.bossesDefeated++;
    if (this.stats.damageTaken === 0) this.totals.flawlessBosses++;
    this.foeShots.length = 0;
    this.hazards.length = 0;
    this.enemies.length = 0;
    this.setPhase('boss-down', 2.8);
    this.emit({ type: 'bossDown', x: b.x, y: b.y });
    this.emit({
      type: 'popup',
      x: b.x,
      y: b.y,
      text: `+${bounty}`,
      tone: 'elite',
    });
  }

  die(): void {
    this.setPhase('dying', DYING_SECONDS);
    this.foeShots.length = 0;
    this.emit({ type: 'death', x: this.player.x, y: this.player.y });
  }

  private openDebrief(): void {
    this.totals.stagesCleared++;
    this.stats.salvage = this.coins - this.stageStartCoins;
    this.wallet += this.stats.salvage;
    this.stageStartCoins = this.coins;
    this.clearField();
    this.setPhase('debrief');
  }

  finishDebrief(): void {
    if (this.phase === 'debrief') this.setPhase('hangar');
  }

  priceOf(index: number): number | null {
    const def = UPGRADES[index];
    const level = this.upgrades[def.id];
    return level >= def.maxLevel ? null : upgradeCost(def, level);
  }

  buy(index: number): boolean {
    const price = this.priceOf(index);
    if (this.phase !== 'hangar' || price === null || price > this.wallet) {
      return false;
    }
    this.wallet -= price;
    this.upgrades[UPGRADES[index].id]++;
    return true;
  }

  launch(): void {
    if (this.phase !== 'hangar') return;
    this.stage++;
    this.stats = noStats();
    this.items.length = 0;
    this.breakCombo();
    const old = this.player;
    this.player = freshPlayer(this);
    // Guns and bombs carry over; the hull is patched up in the hangar.
    this.player.path = old.path;
    this.player.level = Math.max(old.level, this.player.level);
    this.player.bombs = Math.max(old.bombs, this.player.bombs);
    this.player.invulnerable = 1.5;
    for (const wing of this.wingmen) {
      wing.x = this.player.x + wing.side * 48;
      wing.y = this.player.y + 22;
    }
    this.startWave(0);
  }

  step(dt: number, c: Controls): void {
    switch (this.phase) {
      case 'debrief':
      case 'hangar':
      case 'over':
        return;
      case 'dying':
        this.phaseClock -= dt;
        updateEnemies(this, dt * 0.35);
        moveShots(this, dt * 0.35);
        if (this.phaseClock <= 0) this.setPhase('over');
        return;
    }

    this.totals.playTime += dt;
    if (this.comboClock > 0) {
      this.comboClock -= dt;
      if (this.comboClock <= 0) this.combo = 0;
    }

    movePlayer(this, dt, c);
    if (c.bomb) dropBomb(this);
    fireGuns(this, dt, c);
    moveShots(this, dt);
    updateEnemies(this, dt);
    updateBoss(this, dt);
    resolveCollisions(this, dt);
    // `die` may have been called while resolving.
    if ((this.phase as Phase) === 'dying') return;
    this.advance(dt);
  }

  private advance(dt: number): void {
    switch (this.phase) {
      case 'wave': {
        this.director.update(this, dt);
        const empty = this.enemies.length === 0 && this.hazards.length === 0;
        if (!this.director.done || !empty) {
          this.waveBeat = 0;
          return;
        }
        if (this.waveBeat === 0) {
          this.totals.wavesCompleted++;
          this.emit({
            type: 'popup',
            x: VIEW.w / 2,
            y: 330,
            text: 'WAVE CLEAR',
            tone: 'good',
          });
        }
        this.waveBeat += dt;
        if (this.waveBeat < 0.9) return;
        if (this.wave + 1 < WAVES_PER_STAGE) this.startWave(this.wave + 1);
        else this.startBossWarning();
        return;
      }
      case 'boss-warning':
        this.phaseClock -= dt;
        if (this.phaseClock <= 0) {
          this.boss = createBoss(
            this,
            stageFor(this.stage),
            tourOf(this.stage)
          );
          this.setPhase('boss');
        }
        return;
      case 'boss-down':
        this.phaseClock -= dt;
        if (this.phaseClock <= 1.6) this.boss = null;
        if (this.phaseClock <= 0) this.openDebrief();
        return;
    }
  }
}

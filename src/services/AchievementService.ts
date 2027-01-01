// ===== src/services/AchievementService.ts =====
import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { ACHIEVEMENTS } from '@/data/Achievements';
export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  gameId?: string;
  category: 'gameplay' | 'progression' | 'skill' | 'collection';
  requirement: {
    type: string;
    value: number;
  };
  reward: number;
  unlocked: boolean;
  unlockedAt?: Date;
}

export class AchievementService {
  /** The most recently initialised service, for dialogs opened without one. */
  static current: AchievementService | null = null;
  private achievements: Achievement[] = [];
  private unlockedAchievements: Set<string> = new Set();
  private listeners: Array<(achievements: Achievement[]) => void> = [];
  private runMetrics = new Map<string, Record<string, number>>();
  private readonly tracksOnly: boolean;

  /**
   * `tracksOnly` for a guest: a run's figures are collected, but nothing is
   * unlocked, read or stored, because achievements are kept with an account.
   */
  constructor({ tracksOnly = false }: { tracksOnly?: boolean } = {}) {
    this.tracksOnly = tracksOnly;
  }

  init(): void {
    this.setupAchievements();
    if (this.tracksOnly) return;
    this.loadProgress();
    AchievementService.current = this;
  }

  private setupAchievements(): void {
    this.achievements = ACHIEVEMENTS.map(a => ({ ...a }));
  }

  private loadProgress(): void {
    this.unlockedAchievements = new Set();
    this.runMetrics.clear();
    const saved = readDevice('hacktivate-achievements');
    if (saved) {
      try {
        const unlockedIds = JSON.parse(saved);
        this.unlockedAchievements = new Set(unlockedIds);
        this.achievements.forEach(achievement => {
          if (this.unlockedAchievements.has(achievement.id)) {
            achievement.unlocked = true;
          }
        });
      } catch (error) {
        console.warn('Failed to load achievements:', error);
      }
    }
  }

  private saveProgress(): void {
    const unlockedIds = Array.from(this.unlockedAchievements);
    writeDevice('hacktivate-achievements', JSON.stringify(unlockedIds));
  }

  checkAchievement(type: string, value: number, gameId?: string): Achievement[] {
    const newlyUnlocked: Achievement[] = [];
    if (this.tracksOnly) return newlyUnlocked;

    this.achievements.forEach(achievement => {
      if (achievement.unlocked) return;
      if (achievement.requirement.type !== type) return;
      if (achievement.gameId && achievement.gameId !== gameId) return;

      if (value >= achievement.requirement.value) {
        achievement.unlocked = true;
        achievement.unlockedAt = new Date();
        this.unlockedAchievements.add(achievement.id);
        newlyUnlocked.push(achievement);
        console.log(`🏆 Achievement unlocked: ${achievement.title}`);
      }
    });

    if (newlyUnlocked.length > 0) {
      this.saveProgress();
      this.notifyListeners();
    }

    return newlyUnlocked;
  }

  setUnlockedAchievements(unlocks: Array<{ id: string; unlockedAt?: Date | string | null }>): void {
    const unlockedIds = unlocks.map(entry => entry.id);
    this.unlockedAchievements = new Set(unlockedIds);

    const unlockedAtMap = new Map(
      unlocks.map(entry => [
        entry.id,
        entry.unlockedAt ? new Date(entry.unlockedAt) : undefined,
      ])
    );

    this.achievements.forEach(achievement => {
      if (this.unlockedAchievements.has(achievement.id)) {
        achievement.unlocked = true;
        achievement.unlockedAt = unlockedAtMap.get(achievement.id);
      } else {
        achievement.unlocked = false;
        achievement.unlockedAt = undefined;
      }
    });

    this.saveProgress();
    this.notifyListeners();
  }

  getUnlockedAchievementIds(): string[] {
    return Array.from(this.unlockedAchievements);
  }

  // Enhanced stat tracking methods
  trackGameSpecificStat(gameId: string, statType: string, value: number): Achievement[] {
    // Kept so the run report carries stats a game only tracks mid-run.
    if (Number.isFinite(value) && value >= 0) {
      const metrics = this.runMetrics.get(gameId) ?? {};
      metrics[statType] = Math.max(metrics[statType] ?? 0, value);
      this.runMetrics.set(gameId, metrics);
    }
    return this.checkAchievement(statType, value, gameId);
  }

  /** The stats tracked so far, left in place for takeRunMetrics. */
  peekRunMetrics(gameId: string): Record<string, number> {
    return { ...this.runMetrics.get(gameId) };
  }

  /** The stats tracked since the last call for this game. */
  takeRunMetrics(gameId: string): Record<string, number> {
    const metrics = this.peekRunMetrics(gameId);
    this.runMetrics.delete(gameId);
    return metrics;
  }

  trackCrossGameStat(statType: string, value: number): Achievement[] {
    return this.checkAchievement(statType, value);
  }

  // Helper methods for complex achievement types
  checkHighScoreAcrossGames(gameScores: Record<string, number>): Achievement[] {
    const gamesWithHighScores = Object.values(gameScores).filter(score => score >= 1000).length;
    return this.checkAchievement('high_scores_across_games', gamesWithHighScores);
  }

  checkUniqueGamesPlayed(gameIds: string[]): Achievement[] {
    const uniqueGames = [...new Set(gameIds)].length;
    return this.checkAchievement('unique_games_played', uniqueGames);
  }

  checkConsecutiveDays(days: number): Achievement[] {
    return this.checkAchievement('consecutive_days', days);
  }

  getAchievements(): Achievement[] {
    return [...this.achievements];
  }

  getUnlockedAchievements(): Achievement[] {
    return this.achievements.filter(a => a.unlocked);
  }

  getLockedAchievements(): Achievement[] {
    return this.achievements.filter(a => !a.unlocked);
  }

  onAchievementsChanged(callback: (achievements: Achievement[]) => void): () => void {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) this.listeners.splice(index, 1);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach(callback => callback(this.getAchievements()));
  }
}

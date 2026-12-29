// ===== src/services/ChallengeService.ts =====
import { readDevice, writeDevice } from '@/lib/deviceStorage';
import {
  type ChallengeRequirement,
  applyChallengeProgress,
  createDailyChallengeId,
  getChallengeTemplate,
  getDailyChallengeExpiresAt,
  getDayKey,
  pickDailyChallenges,
} from '@/lib/challenges';
import { DEFAULT_UNLOCKED_GAME_IDS } from '@/lib/unlocks';

export interface Challenge {
  id: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly';
  gameId?: string; // null for cross-game challenges
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
  expiresAt: Date;
  requirement?: ChallengeRequirement;
}

interface StoredChallenge {
  id: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly';
  gameId?: string;
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
  expiresAt: string;
  requirement?: ChallengeRequirement;
}

export class ChallengeService {
  private challenges: Challenge[] = [];
  private listeners: Array<(challenges: Challenge[]) => void> = [];
  private completionListeners: Array<(challenge: Challenge) => void> = [];
  private seed = 'guest';
  private ownedGameIds: readonly string[] = DEFAULT_UNLOCKED_GAME_IDS;
  /** Whose seed made the local stand-in now held; unset once a set is given. */
  private standInFor: string | undefined;

  /** Whose day this is, so an offline set matches the one the server would store. */
  setPlayer(userId: string, ownedGameIds: readonly string[]): void {
    this.seed = userId;
    this.ownedGameIds = ownedGameIds;
    // Made before the player was known: redo it while nothing is earned on it.
    if (this.standInFor && this.standInFor !== userId && this.challenges.every(c => !c.progress)) {
      this.challenges = [];
      this.generateDailyChallenges();
    }
  }

  /**
   * Swap a finished day's set for today's. Call it at midnight and when a tab
   * wakes; listeners hear of the new set, its expiry and its bonus at once.
   * Returns whether the day had turned.
   */
  rollOver(now: Date = new Date()): boolean {
    const stale = this.challenges.every(c => c.expiresAt <= now);
    if (stale) {
      this.cleanupExpiredChallenges();
      this.generateDailyChallenges();
    }
    return stale;
  }

  init(): void {
    this.loadChallenges();
    this.generateDailyChallenges();
  }

  private loadChallenges(): void {
    this.challenges = [];
    const saved = readDevice('hacktivate-challenges');
    if (saved) {
      try {
        const data = JSON.parse(saved) as StoredChallenge[];
        this.challenges = data.map(c =>
          this.normalizeChallenge({
            ...c,
            expiresAt: new Date(c.expiresAt),
          })
        );
        this.cleanupExpiredChallenges();
      } catch (error) {
        console.warn('Failed to load challenges:', error);
        this.challenges = [];
      }
    }
  }

  private saveChallenges(): void {
    writeDevice('hacktivate-challenges', JSON.stringify(this.challenges));
  }

  private cleanupExpiredChallenges(): void {
    const now = new Date();
    this.challenges = this.challenges.filter(c => c.expiresAt > now);
  }

  generateDailyChallenges(): void {
    const dayKey = getDayKey();
    const expiresAt = new Date(
      getDailyChallengeExpiresAt(createDailyChallengeId(dayKey, 'any'))!
    );
    const hasTodaysChallenges = this.challenges.some(
      c => c.type === 'daily' && getDayKey(c.expiresAt) === getDayKey(expiresAt)
    );
    if (hasTodaysChallenges) return;

    // A stand-in until the server's set arrives: the same choice it would make.
    this.challenges = this.challenges.filter(c => c.type !== 'daily');
    this.challenges.push(
      ...pickDailyChallenges({ seed: this.seed, dayKey, ownedGameIds: this.ownedGameIds }).map(
        template => ({
          id: createDailyChallengeId(dayKey, template.templateId),
          title: template.title,
          description: template.description,
          type: template.type,
          gameId: template.gameId,
          target: template.target,
          progress: 0,
          reward: template.reward,
          completed: false,
          expiresAt,
          requirement: template.requirement,
        })
      )
    );
    this.standInFor = this.seed;
    this.saveChallenges();
    this.notifyListeners();
  }

  setChallenges(challenges: Challenge[]): void {
    this.standInFor = undefined;
    this.challenges = challenges.map(challenge => this.normalizeChallenge(challenge));
    this.saveChallenges();
    this.notifyListeners();
  }

  updateProgress(gameId: string, metric: string, value: number): void {
    let updated = false;

    this.challenges.forEach(challenge => {
      if (challenge.completed) return;

      // Check if challenge applies
      if (challenge.gameId && challenge.gameId !== gameId) return;

      const requirement =
        challenge.requirement ?? getChallengeTemplate(challenge.id)?.requirement;
      if (!requirement || requirement.metric !== metric) {
        return;
      }

      const nextProgress = applyChallengeProgress(
        challenge.progress,
        challenge.target,
        requirement,
        value
      );
      const shouldUpdate = nextProgress !== challenge.progress;

      if (shouldUpdate) {
        challenge.progress = nextProgress;
        if (challenge.progress >= challenge.target && !challenge.completed) {
          challenge.completed = true;
          this.completeChallengeReward(challenge);
          this.notifyCompletion(challenge);
        }
        updated = true;
      }
    });

    if (updated) {
      this.saveChallenges();
      this.notifyListeners();
    }
  }

  private completeChallengeReward(challenge: Challenge): void {
    // This will be handled by the currency service
    console.log(`🏆 Challenge completed: ${challenge.title} - Reward: ${challenge.reward} coins`);
  }

  private normalizeChallenge(challenge: Challenge): Challenge {
    const template = getChallengeTemplate(challenge.id);

    return {
      ...challenge,
      requirement: challenge.requirement ?? template?.requirement,
    };
  }

  getChallenges(): Challenge[] {
    return [...this.challenges];
  }

  getCompletedChallenges(): Challenge[] {
    return this.challenges.filter(c => c.completed);
  }

  areAllDailyChallengesCompleted(): boolean {
    const daily = this.challenges.filter(c => c.type === 'daily');
    return daily.length > 0 && daily.every(c => c.completed);
  }

  onChallengeCompleted(callback: (challenge: Challenge) => void): () => void {
    this.completionListeners.push(callback);
    return () => {
      const index = this.completionListeners.indexOf(callback);
      if (index > -1) this.completionListeners.splice(index, 1);
    };
  }

  onChallengesChanged(callback: (challenges: Challenge[]) => void): () => void {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) this.listeners.splice(index, 1);
    };
  }

  private notifyCompletion(challenge: Challenge): void {
    this.completionListeners.forEach(cb => cb(challenge));
  }

  private notifyListeners(): void {
    this.listeners.forEach(callback => callback(this.getChallenges()));
  }
}

// ===== src/services/CurrencyService.ts =====
import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { runCoins, type RunFacts } from '@/lib/payout';

export interface CurrencyTransaction {
  amount: number;
  source: string;
  timestamp: Date;
}

export interface RewardModifiers {
  coinMultiplier: number;
  minCoinsPerGame: number;
  bonusCoinsPerScore: number;
}

export class CurrencyService {
  private currentCoins: number = 0;
  private transactions: CurrencyTransaction[] = [];
  private listeners: Array<(coins: number, loaded: boolean) => void> = [];
  private bonusMultiplier: number = 1;
  private rewardModifiers: RewardModifiers = {
    coinMultiplier: 1,
    minCoinsPerGame: 0,
    bonusCoinsPerScore: 0,
  };
  private readonly persist: boolean;

  /** `persist: false` for a guest, whose coins are not an account's balance. */
  constructor({ persist = true }: { persist?: boolean } = {}) {
    this.persist = persist;
  }

  init(): void {
    if (!this.persist) return;
    // Load from localStorage for now
    const saved = readDevice('hacktivate-coins');
    if (saved) {
      this.currentCoins = parseInt(saved, 10) || 0;
    }
  }

  getCurrentCoins(): number {
    return this.currentCoins;
  }

  /** `loaded`: the balance was read, so nothing was earned or spent just now. */
  setBalance(amount: number, { loaded = false }: { loaded?: boolean } = {}): void {
    this.currentCoins = amount;
    this.saveToStorage();
    this.notifyListeners(loaded);
  }

  getBonusMultiplier(): number {
    return this.bonusMultiplier;
  }

  setBonusMultiplier(multiplier: number): void {
    this.bonusMultiplier = multiplier;
  }

  setRewardModifiers(modifiers: RewardModifiers): void {
    this.rewardModifiers = { ...modifiers };
  }

  getRewardModifiers(): RewardModifiers {
    return { ...this.rewardModifiers };
  }

  // Reset method for development
  resetCoins(): void {
    this.currentCoins = 0;
    this.transactions = [];
    this.saveToStorage();
    this.notifyListeners();
  }

  addCoins(amount: number, source: string): void {
    this.currentCoins += amount;
    this.saveToStorage();
    
    const transaction: CurrencyTransaction = {
      amount,
      source,
      timestamp: new Date(),
    };
    
    this.transactions.push(transaction);
    this.notifyListeners();
  }

  spendCoins(amount: number, purpose: string): boolean {
    if (this.currentCoins < amount) {
      return false; // Insufficient funds
    }

    this.currentCoins -= amount;
    this.saveToStorage();
    
    const transaction: CurrencyTransaction = {
      amount: -amount,
      source: purpose,
      timestamp: new Date(),
    };
    
    this.transactions.push(transaction);
    this.notifyListeners();
    return true;
  }

  /** What this run pays, with the player's perks and today's bonus. */
  calculateGameReward(run: RunFacts, bonusMultiplier: number = this.bonusMultiplier): number {
    return runCoins(run, this.rewardModifiers, bonusMultiplier);
  }

  onCoinsChanged(callback: (coins: number, loaded: boolean) => void): () => void {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  private saveToStorage(): void {
    if (!this.persist) return;
    writeDevice('hacktivate-coins', this.currentCoins.toString());
  }

  private notifyListeners(loaded = false): void {
    this.listeners.forEach(callback => callback(this.currentCoins, loaded));
  }

  getTransactionHistory(): CurrencyTransaction[] {
    return [...this.transactions];
  }
}

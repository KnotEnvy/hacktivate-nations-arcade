'use client';

// Unlocks. A purchase is tied to the price on the button, is stored before it is
// sent, and either happens in full or leaves coins and ownership as they were.

import { useCallback, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { AVAILABLE_GAMES } from '@/data/Games';
import type { CurrencyService } from '@/services/CurrencyService';
import type { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';
import type {
  Delivery,
  OutboxOperation,
  StoredOutboxOperation,
} from '@/services/SupabaseSyncOutbox';

export type Purchase =
  | { kind: 'tier'; tier: number; cost: number }
  | { kind: 'game'; gameId: string; cost: number };

interface UnlockResult {
  balance: number;
  unlockedTiers: number[];
  unlockedGames: string[];
  achievementIds?: string[];
}

interface ArcadePurchasesOptions {
  currencyService: CurrencyService;
  unlocksRef: MutableRefObject<{ tiers: number[]; games: string[] }>;
  saveUnlockState: (tiers: number[], games: string[], options?: { sync?: boolean }) => void;
  reconcileTrustedBalance: (balance: number) => void;
  deliver: (operation: OutboxOperation) => Promise<Delivery>;
  cancelDelivery: (match: (entry: StoredOutboxOperation) => boolean) => void;
  refreshAccount: () => Promise<boolean>;
  onUnlocked: (title: string, message: string, achievementIds: string[]) => void;
  reportProblem: (problem: string) => void;
}

const keyOf = (purchase: Purchase): string =>
  purchase.kind === 'tier' ? `tier:${purchase.tier}` : `game:${purchase.gameId}`;

export const purchaseName = (purchase: Purchase): string =>
  purchase.kind === 'tier'
    ? `Tier ${purchase.tier}`
    : (AVAILABLE_GAMES.find(game => game.id === purchase.gameId)?.title ?? 'That game');

const toOperation = (purchase: Purchase): OutboxOperation =>
  purchase.kind === 'tier'
    ? { kind: 'trusted-tier-unlock', payload: { tier: purchase.tier, cost: purchase.cost } }
    : {
        kind: 'trusted-game-unlock',
        payload: { gameId: purchase.gameId, cost: purchase.cost },
      };

const toPurchase = (entry: OutboxOperation): Purchase | null => {
  if (entry.kind === 'trusted-tier-unlock') {
    return { kind: 'tier', tier: entry.payload.tier, cost: entry.payload.cost ?? 0 };
  }
  if (entry.kind === 'trusted-game-unlock') {
    return { kind: 'game', gameId: entry.payload.gameId, cost: entry.payload.cost ?? 0 };
  }
  return null;
};

export function useArcadePurchases({
  currencyService,
  unlocksRef,
  saveUnlockState,
  reconcileTrustedBalance,
  deliver,
  cancelDelivery,
  refreshAccount,
  onUnlocked,
  reportProblem,
}: ArcadePurchasesOptions) {
  /** Costs something else now: waiting for the player's yes. */
  const [newPrice, setNewPrice] = useState<Purchase | null>(null);
  const busy = useRef(new Set<string>());
  /** Shown as bought before the server agreed, with what was taken for it. */
  const assumed = useRef(new Map<string, number>());

  /** Refused: put back what was taken, then say why. */
  const undo = useCallback(
    async (purchase: Purchase, error: TrustedProgressionRequestError) => {
      const key = keyOf(purchase);
      const taken = assumed.current.get(key);
      assumed.current.delete(key);
      // The server's own figures are the best answer.
      if (!(await refreshAccount()) && taken !== undefined) {
        const { tiers, games } = unlocksRef.current;
        saveUnlockState(
          purchase.kind === 'tier' ? tiers.filter(tier => tier !== purchase.tier) : tiers,
          purchase.kind === 'game' ? games.filter(id => id !== purchase.gameId) : games,
          { sync: false }
        );
        reconcileTrustedBalance(currencyService.getCurrentCoins() + taken);
      }

      const name = purchaseName(purchase);
      if (error.code === 'price_changed' && error.cost !== undefined) {
        setNewPrice({ ...purchase, cost: error.cost });
        return;
      }
      reportProblem(
        error.status === 409
          ? `${name} was not unlocked. ${error.message} Nothing was spent.`
          : `${name} could not be unlocked. Nothing was spent.`
      );
    },
    [currencyService, reconcileTrustedBalance, refreshAccount, reportProblem, saveUnlockState, unlocksRef]
  );

  /** True once the player has what was asked for. */
  const buy = useCallback(
    async (purchase: Purchase): Promise<boolean> => {
      const key = keyOf(purchase);
      if (busy.current.has(key)) return false;
      busy.current.add(key);
      setNewPrice(null);
      try {
        const name = purchaseName(purchase);
        const delivery = await deliver(toOperation(purchase));
        if (delivery.status === 'refused') {
          await undo(purchase, delivery.error);
          return false;
        }
        if (delivery.status === 'sent') {
          const result = delivery.result as UnlockResult;
          reconcileTrustedBalance(result.balance);
          saveUnlockState(result.unlockedTiers, result.unlockedGames);
          onUnlocked(`${name} unlocked`, 'It is yours to play.', result.achievementIds ?? []);
          return true;
        }

        const { tiers, games } = unlocksRef.current;
        const owned =
          purchase.kind === 'tier' ? tiers.includes(purchase.tier) : games.includes(purchase.gameId);
        if (owned) return true;
        if (!currencyService.spendCoins(purchase.cost, `unlock_${key}`)) {
          cancelDelivery(entry => {
            const queued = toPurchase(entry);
            return queued !== null && keyOf(queued) === key;
          });
          reportProblem(`There are not enough coins for ${name}. Nothing was spent.`);
          return false;
        }
        assumed.current.set(key, purchase.cost);
        saveUnlockState(
          purchase.kind === 'tier' ? [...tiers, purchase.tier] : tiers,
          purchase.kind === 'game' ? [...games, purchase.gameId] : games
        );
        onUnlocked(`${name} unlocked`, 'Your account will confirm it when it can be reached.', []);
        return true;
      } finally {
        busy.current.delete(key);
      }
    },
    [
      cancelDelivery,
      currencyService,
      deliver,
      onUnlocked,
      reconcileTrustedBalance,
      reportProblem,
      saveUnlockState,
      undo,
      unlocksRef,
    ]
  );

  /** A purchase queued earlier was refused. */
  const onRefusedLater = useCallback(
    (entry: StoredOutboxOperation, error: TrustedProgressionRequestError) => {
      const purchase = toPurchase(entry);
      if (purchase) void undo(purchase, error);
    },
    [undo]
  );

  return {
    buy,
    newPrice,
    dismissNewPrice: useCallback(() => setNewPrice(null), []),
    onRefusedLater,
  };
}

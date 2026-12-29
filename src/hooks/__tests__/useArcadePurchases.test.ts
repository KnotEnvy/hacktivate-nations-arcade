import { act, renderHook } from '@testing-library/react';
import { useArcadePurchases, type Purchase } from '@/hooks/useArcadePurchases';
import { CurrencyService } from '@/services/CurrencyService';
import { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';
import type { Delivery, StoredOutboxOperation } from '@/services/SupabaseSyncOutbox';

const tierTwo: Purchase = { kind: 'tier', tier: 2, cost: 100 };

const setup = (delivery: Delivery, coins = 150) => {
  const currencyService = new CurrencyService();
  currencyService.init();
  currencyService.setBalance(coins);
  const unlocksRef = { current: { tiers: [0, 1], games: ['runner'] } };
  const options = {
    currencyService,
    unlocksRef,
    saveUnlockState: jest.fn((tiers: number[], games: string[]) => {
      unlocksRef.current = { tiers, games };
    }),
    reconcileTrustedBalance: (balance: number) => currencyService.setBalance(balance),
    deliver: jest.fn(async () => delivery),
    cancelDelivery: jest.fn(),
    refreshAccount: jest.fn(async () => false),
    onUnlocked: jest.fn(),
    reportProblem: jest.fn(),
  };
  return { ...options, hook: renderHook(() => useArcadePurchases(options)) };
};

const refused = (message: string, extra: object = {}): Delivery => ({
  status: 'refused',
  error: Object.assign(new TrustedProgressionRequestError(message, 409), extra),
});

describe('useArcadePurchases', () => {
  beforeEach(() => localStorage.clear());

  test('sends the price the player saw and applies what the server says', async () => {
    const { hook, deliver, currencyService, unlocksRef, onUnlocked } = setup({
      status: 'sent',
      result: { balance: 50, unlockedTiers: [0, 1, 2], unlockedGames: ['runner'] },
    });
    await act(() => hook.result.current.buy(tierTwo));
    expect(deliver).toHaveBeenCalledWith({
      kind: 'trusted-tier-unlock',
      payload: { tier: 2, cost: 100 },
    });
    expect(currencyService.getCurrentCoins()).toBe(50);
    expect(unlocksRef.current.tiers).toEqual([0, 1, 2]);
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  test('asks again when the price has changed, with nothing spent', async () => {
    const { hook, currencyService, unlocksRef, deliver, reportProblem } = setup(
      refused('The price has changed.', { code: 'price_changed', cost: 120 })
    );
    await act(() => hook.result.current.buy(tierTwo));
    expect(hook.result.current.newPrice).toEqual({ ...tierTwo, cost: 120 });
    expect(currencyService.getCurrentCoins()).toBe(150);
    expect(unlocksRef.current.tiers).toEqual([0, 1]);
    expect(reportProblem).not.toHaveBeenCalled();

    await act(() => hook.result.current.buy(hook.result.current.newPrice!));
    expect(deliver).toHaveBeenLastCalledWith({
      kind: 'trusted-tier-unlock',
      payload: { tier: 2, cost: 120 },
    });
  });

  test('gives back coins and ownership when a queued purchase is refused later', async () => {
    const { hook, currencyService, unlocksRef, reportProblem } = setup({ status: 'waiting' });
    await act(() => hook.result.current.buy(tierTwo));
    expect(currencyService.getCurrentCoins()).toBe(50);
    expect(unlocksRef.current.tiers).toEqual([0, 1, 2]);

    await act(async () => {
      hook.result.current.onRefusedLater(
        { kind: 'trusted-tier-unlock', payload: { tier: 2, cost: 100 } } as StoredOutboxOperation,
        new TrustedProgressionRequestError('insufficient', 409)
      );
    });
    expect(currencyService.getCurrentCoins()).toBe(150);
    expect(unlocksRef.current.tiers).toEqual([0, 1]);
    expect(reportProblem).toHaveBeenCalledWith(expect.stringContaining('Tier 2 was not unlocked'));
  });

  test('keeps nothing queued that the player cannot pay for', async () => {
    const { hook, currencyService, unlocksRef, cancelDelivery, reportProblem } = setup(
      { status: 'waiting' },
      20
    );
    await act(() => hook.result.current.buy(tierTwo));
    expect(cancelDelivery).toHaveBeenCalledTimes(1);
    expect(currencyService.getCurrentCoins()).toBe(20);
    expect(unlocksRef.current.tiers).toEqual([0, 1]);
    expect(reportProblem).toHaveBeenCalled();
  });

  test('two quick clicks are one purchase', async () => {
    const { hook, deliver } = setup({ status: 'waiting' });
    await act(async () => {
      void hook.result.current.buy(tierTwo);
      void hook.result.current.buy(tierTwo);
    });
    expect(deliver).toHaveBeenCalledTimes(1);
  });
});

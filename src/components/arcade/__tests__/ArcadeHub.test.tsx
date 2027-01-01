// The hub's own part in keeping progress: what it does before a game opens, and
// when the account changes under a running one.

import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { announceRun } from '@/services/runReceipts';
import {
  SupabaseArcadeService,
  TrustedProgressionRequestError,
} from '@/services/SupabaseArcadeService';
import { SupabaseSyncOutbox } from '@/services/SupabaseSyncOutbox';
import type { GameModule, GameScore } from '@/lib/types';
import { ArcadeHub } from '../ArcadeHub';

const score: GameScore = { score: 700, pickups: 2, timePlayedMs: 30_000, coinsEarned: 9 };
let over = false;
let current = score;
const game = {
  manifest: { id: 'runner', title: 'Runner' },
  init: jest.fn(),
  destroy: jest.fn(),
  getScore: () => current,
  isGameOver: () => over,
  finishRun: jest.fn(() => {
    over = true;
    announceRun('runner', score);
  }),
} as unknown as GameModule & { init: jest.Mock; destroy: jest.Mock; finishRun: jest.Mock };

const auth = {
  session: null as unknown,
  profile: null,
  loading: false,
  error: null,
  emailSentMode: null,
  pendingEmail: null,
  authDisabled: false,
  signInWithEmail: jest.fn(),
  signInWithPassword: jest.fn(),
  signUpWithPassword: jest.fn(),
  resendEmail: jest.fn(),
  clearAuthMessages: jest.fn(),
  signOut: jest.fn(async () => {}),
  refreshProfile: jest.fn(async () => {}),
};
const signIn = (id: string) => ({
  access_token: `token-${id}`,
  user: { id, email: '', user_metadata: {} },
});

jest.mock('@/hooks/useSupabaseAuth', () => ({ useSupabaseAuth: () => auth }));
jest.mock('@/lib/supabase', () => ({ getSupabaseBrowserClient: () => ({}) }));
jest.mock('@/services/AudioManager', () => ({
  AudioManager: class {
    init = async () => {};
    playSound = () => {};
    playGameMusic = () => {};
    stopMusic = () => {};
    startHubMusicRotation = () => {};
    stopHubMusicRotation = () => {};
  },
}));
jest.mock('@/games/registry', () => ({
  gameLoader: {
    getAvailableGames: () => ['runner', 'snake', 'bubble'],
    loadGame: async () => game,
    preloadGames: async () => {},
  },
}));
jest.mock('../GameLibrary', () => ({
  GameLibrary: (props: {
    onGameSelect: (id: string) => void;
    onTierUnlock: (tier: number, cost: number) => void;
    onGameUnlock: (id: string, cost: number) => void;
    onUnlockBoth: (entry: unknown) => void;
  }) => (
    <>
      <button onClick={() => props.onGameSelect('runner')}>play runner</button>
      <button onClick={() => props.onGameSelect('bubble')}>play bubble</button>
      <button onClick={() => props.onGameUnlock('snake', 60)}>buy snake</button>
      <button onClick={() => props.onTierUnlock(1, 2000)}>open tier 1</button>
      <button
        onClick={() =>
          props.onUnlockBoth({
            game: { id: 'bubble', title: 'Bubble Pop', tier: 1 },
            tierCost: 2000,
            unlockCost: 1000,
          })
        }
      >
        buy tier and bubble
      </button>
    </>
  ),
}));
jest.mock('../ThemedGameCanvas', () => ({
  ThemedGameCanvas: function Stub({
    game,
    nextGame,
    notice,
  }: {
    game: GameModule;
    nextGame?: import('react').ReactNode;
    notice?: import('react').ReactNode;
  }) {
    useEffect(() => {
      game.init(null as never, null as never);
      return () => game.destroy?.();
    }, [game]);
    return (
      <div>
        the game is on screen
        <div data-testid="run-title">{notice}</div>
        {nextGame}
      </div>
    );
  },
}));

const service = SupabaseArcadeService.prototype;
const row = { user_id: 'u1', unlocked_tiers: [0, 1, 2, 3], unlocked_games: ['runner', 'bubble'], stats: {} };

const open = async () => {
  const view = render(<ArcadeHub />);
  await screen.findByText('play runner', {}, { timeout: 5000 });
  return view;
};
const play = async () => {
  fireEvent.click(screen.getByText('play runner'));
  await screen.findByText('the game is on screen', {}, { timeout: 5000 });
};

describe('ArcadeHub', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('hacktivate-onboarding-shown', 'true');
    over = false;
    current = score;
    game.init.mockClear();
    game.destroy.mockClear();
    game.finishRun.mockClear();
    auth.session = signIn('u1');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    jest.spyOn(service, 'fetchProfile').mockResolvedValue({ username: 'qa' } as never);
    jest.spyOn(service, 'fetchPlayerState').mockResolvedValue({
      ...row,
      level: 1,
      experience: 0,
      total_play_time: 0,
      games_played: 0,
    } as never);
    jest.spyOn(service, 'fetchWallet').mockResolvedValue({ balance: 500 } as never);
    jest.spyOn(service, 'fetchAchievements').mockResolvedValue([]);
    jest.spyOn(service, 'fetchChallenges').mockResolvedValue([]);
    jest.spyOn(service, 'fetchGameSave').mockResolvedValue(null);
    jest.spyOn(service, 'syncChallengesTrusted').mockResolvedValue({ synced: 0 });
    jest.spyOn(service, 'createProfile').mockResolvedValue({} as never);
    jest.spyOn(service, 'updateAvatar').mockResolvedValue();
    jest.spyOn(service, 'fetchBackPay').mockResolvedValue({ balance: 500, backPay: null });
    jest.spyOn(service, 'markBackPaySeen').mockResolvedValue();
    // The server never answers a run, as when the tab closes first.
    jest.spyOn(service, 'recordTrustedGameSession').mockReturnValue(new Promise(() => {}));
  });
  afterEach(() => jest.restoreAllMocks());

  test('a game does not read its save until the account’s copy is known or given up on', async () => {
    await open();
    jest.spyOn(service, 'fetchGameSave').mockRejectedValue(new TypeError('Failed to fetch'));
    fireEvent.click(screen.getByText('play bubble'));
    await screen.findByText('Your saved game could not be checked');
    expect(game.init).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Play in this browser'));
    await screen.findByText('the game is on screen', {}, { timeout: 5000 });
    expect(game.init).toHaveBeenCalledTimes(1);
  });

  test('signed out elsewhere mid-run: the run is kept for the player, before the game goes', async () => {
    const view = await open();
    await play();

    game.finishRun.mockImplementationOnce(() => {
      expect(game.destroy).not.toHaveBeenCalled();
      over = true;
      announceRun('runner', score);
    });
    auth.session = null;
    view.rerender(<ArcadeHub />);
    await waitFor(() => expect(game.destroy).toHaveBeenCalled());

    expect(game.finishRun).toHaveBeenCalledTimes(1);
    const [run, ...more] = new SupabaseSyncOutbox('u1').getItems();
    expect(more).toEqual([]);
    expect(run).toMatchObject({ kind: 'trusted-session-record', payload: { score: 700 } });
    expect(run.draft).toBeUndefined();
  });

  test('someone else signs in mid-run: it stays with who played it', async () => {
    const view = await open();
    await play();
    auth.session = signIn('u2');
    view.rerender(<ArcadeHub />);
    await waitFor(() => expect(game.destroy).toHaveBeenCalled());

    expect(new SupabaseSyncOutbox('u1').getItems()).toHaveLength(1);
    expect(
      new SupabaseSyncOutbox('u2').getItems().filter(item => item.kind === 'trusted-session-record')
    ).toEqual([]);
    expect(service.recordTrustedGameSession).not.toHaveBeenCalled();
  });

  test('Back from a menu records nothing; Back mid-run records the run once', async () => {
    const leave = async () => {
      fireEvent.click(screen.getByRole('button', { name: /back to hub/i }));
      await screen.findByText('play runner');
    };
    const runs = () =>
      new SupabaseSyncOutbox('u1').getItems().filter(item => item.kind === 'trusted-session-record');
    await open();

    current = { ...score, score: 0, timePlayedMs: 0 };
    await play();
    await leave();
    expect(game.finishRun).not.toHaveBeenCalled();
    expect(runs()).toEqual([]);

    current = score;
    await play();
    await leave();
    expect(game.finishRun).toHaveBeenCalledTimes(1);
    expect(runs()).toHaveLength(1);
  });

  const account = (state: Record<string, unknown>, balance = 0) => {
    const playerState = {
      ...row,
      unlocked_tiers: [0],
      unlocked_games: [] as string[],
      settings: {},
      level: 1,
      experience: 0,
      total_play_time: 0,
      games_played: 0,
      ...state,
    };
    const wallet = { balance, lifetime_earned: balance };
    jest.spyOn(service, 'fetchPlayerState').mockResolvedValue(playerState as never);
    jest.spyOn(service, 'fetchWallet').mockResolvedValue(wallet as never);
    return jest
      .spyOn(service, 'bootstrapTrusted')
      .mockResolvedValue({ wallet, playerState } as never);
  };

  test('a new player picks a free game: a failure is said, and the next press opens it', async () => {
    account({});
    const choose = jest
      .spyOn(service, 'chooseFirstGameTrusted')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({
        starter: 'snake',
        unlockedGames: ['snake'],
        unlockedTiers: [0],
        balance: 0,
      } as never);
    render(<ArcadeHub />);
    await screen.findByTestId('first-game-chooser', {}, { timeout: 5000 });
    expect(screen.queryByText('play runner')).toBeNull();

    fireEvent.click(screen.getByTestId('choose-snake'));
    expect(await screen.findByRole('alert')).toHaveTextContent('nothing was chosen');
    expect(game.init).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('choose-snake'));
    await screen.findByText('the game is on screen', {}, { timeout: 5000 });
    expect(choose).toHaveBeenLastCalledWith('snake', { accessToken: 'token-u1' });
  });

  test('an account that cannot be read is not taken for a new one', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const state = jest
      .spyOn(service, 'fetchPlayerState')
      .mockRejectedValue(new TypeError('Failed to fetch'));
    render(<ArcadeHub />);
    await screen.findByTestId('account-unreachable', {}, { timeout: 5000 });
    expect(screen.queryByTestId('first-game-chooser')).toBeNull();
    expect(screen.queryByText('play runner')).toBeNull();

    state.mockResolvedValue({ ...row, games_played: 3, level: 1 } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('play runner', {}, { timeout: 5000 });
  });

  test('a finished run offers the next game, and one press unlocks and opens it', async () => {
    account({ unlocked_games: ['runner'], games_played: 3 }, 500);
    const unlock = jest
      .spyOn(service, 'unlockGameTrusted')
      .mockImplementation(async gameId => ({
        balance: 400,
        unlockedTiers: [0],
        unlockedGames: ['runner', gameId],
      }) as never);
    await open();
    await play();
    over = true;
    const get = await screen.findByTestId('next-game-get');
    expect(get).toHaveTextContent('Unlock and play · 100');
    expect(unlock).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(get);
    });
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(unlock.mock.calls[0][1]).toMatchObject({ expectedCost: 100 });
    await waitFor(() => expect(game.init).toHaveBeenCalledTimes(2));
  });

  test('opening a tier takes nothing until it is confirmed', async () => {
    account({ unlocked_games: ['runner'], games_played: 3 }, 5000);
    const unlock = jest.spyOn(service, 'unlockTierTrusted').mockResolvedValue({
      balance: 3000,
      unlockedTiers: [0, 1],
      unlockedGames: ['runner'],
    } as never);
    await open();
    fireEvent.click(screen.getByText('open tier 1'));
    await screen.findByTestId('unlock-dialog');
    expect(unlock).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('unlock-confirm'));
    });
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  test('a tier that opens without its game is said plainly', async () => {
    account({ unlocked_games: ['runner'], games_played: 3 }, 5000);
    jest.spyOn(service, 'unlockTierTrusted').mockResolvedValue({
      balance: 3000,
      unlockedTiers: [0, 1],
      unlockedGames: ['runner'],
    } as never);
    jest
      .spyOn(service, 'unlockGameTrusted')
      .mockRejectedValue(new TrustedProgressionRequestError('Not enough coins.', 409));
    await open();
    fireEvent.click(screen.getByText('buy tier and bubble'));
    await screen.findByTestId('unlock-dialog');
    await act(async () => {
      fireEvent.click(screen.getByTestId('unlock-confirm'));
    });
    expect(await screen.findByText(/shelf is now open/)).toHaveTextContent(
      'Bubble Pop is not yours yet'
    );
  });

  // One purchase can earn several achievements at once.
  const EARNED = [
    ['coin_collector', 'Coin Collector'],
    ['memory_first_match', 'Memory Starter'],
    ['memory_master', 'Memory Master'],
    ['memory_perfect_level', 'Perfect Memory'],
    ['memory_speed_demon', 'Memory Speed Demon'],
    ['game_explorer', 'Game Explorer'],
  ];
  const buySeveralAchievements = async () => {
    jest.spyOn(service, 'bootstrapTrusted').mockResolvedValue({
      wallet: { balance: 500 },
      playerState: row,
    } as never);
    jest.spyOn(service, 'unlockGameTrusted').mockResolvedValue({
      balance: 400,
      unlockedTiers: [0],
      unlockedGames: ['runner', 'snake'],
      achievementIds: EARNED.map(([id]) => id),
    } as never);
    await open();
    await act(async () => {
      fireEvent.click(screen.getByText('buy snake'));
    });
    await screen.findByText('Coin Collector');
  };
  const notices = () => screen.queryAllByRole('button', { name: 'Dismiss notification' });

  test('coins owed for old achievements are told once, in one notice', async () => {
    jest.spyOn(service, 'fetchBackPay').mockResolvedValue({
      balance: 950,
      backPay: { coins: 450, achievements: 6, upTo: 7 },
    });
    await open();
    const notice = await screen.findByTestId('back-pay');
    expect(notice).toHaveTextContent(
      'You were owed 450 coins for 6 achievements earned earlier. They are in your balance now.'
    );
    fireEvent.click(within(notice).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('back-pay')).toBeNull();
    expect(service.markBackPaySeen).toHaveBeenCalledWith(7, expect.anything());
  });

  test('a player changes their name in Profile', async () => {
    const renameProfile = jest
      .spyOn(service, 'renameProfile')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('Bo');
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Open player profile' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Change name' }));
    const input = screen.getByLabelText('Username');
    fireEvent.change(input, { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await screen.findByText(/That name can’t be used here/, {}, { timeout: 5000 });
    fireEvent.change(input, { target: { value: 'Bo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await screen.findByText('Your name was changed.', {}, { timeout: 5000 });
    expect(screen.getAllByText('Bo').length).toBeGreaterThan(0);
    expect(renameProfile).toHaveBeenLastCalledWith('u1', 'Bo', expect.anything());
    expect(auth.refreshProfile).toHaveBeenCalledTimes(1);
  });

  test('rewards that arrive together are all shown, a few at a time', async () => {
    jest.useFakeTimers();
    await buySeveralAchievements();
    const seen = new Set<string>();
    for (let second = 0; second < 40; second += 1) {
      EARNED.forEach(([, title]) => screen.queryByText(title) && seen.add(title));
      expect(notices().length).toBeLessThanOrEqual(2);
      await act(() => jest.advanceTimersByTimeAsync(1000));
    }
    expect([...seen].sort()).toEqual(EARNED.map(([, title]) => title).sort());
    expect(notices()).toEqual([]);
    jest.useRealTimers();
  });

  test('in a game a reward takes the title’s place, one at a time', async () => {
    await buySeveralAchievements();
    await play();
    expect(notices()).toHaveLength(1);
    expect(screen.getByTestId('run-title')).toContainElement(notices()[0]);
  });

  test('a changed price is asked about, in the hub', async () => {
    const unlock = jest.spyOn(service, 'unlockGameTrusted').mockRejectedValueOnce(
      Object.assign(new TrustedProgressionRequestError('The price has changed.', 409), {
        code: 'price_changed',
        cost: 100,
      })
    );
    jest.spyOn(service, 'bootstrapTrusted').mockResolvedValue({
      wallet: { balance: 500 },
      playerState: row,
    } as never);
    await open();
    await act(async () => {
      fireEvent.click(screen.getByText('buy snake'));
    });
    expect(await screen.findByText('The price has changed')).toBeInTheDocument();
    expect(screen.getByText(/Nothing\s+has been spent/)).toBeInTheDocument();

    unlock.mockResolvedValue({
      balance: 400,
      unlockedTiers: [0],
      unlockedGames: ['runner', 'snake'],
    } as never);
    await act(async () => {
      fireEvent.click(screen.getByText('Unlock for 100'));
    });
    expect(unlock).toHaveBeenLastCalledWith('snake', expect.objectContaining({ expectedCost: 100 }));
    expect(screen.queryByText('The price has changed')).toBeNull();
  });
});

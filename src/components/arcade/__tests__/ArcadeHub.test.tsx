// The hub's own part in keeping progress: what it does before a game opens, and
// when the account changes under a running one.

import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  }) => (
    <>
      <button onClick={() => props.onGameSelect('runner')}>play runner</button>
      <button onClick={() => props.onGameSelect('bubble')}>play bubble</button>
      <button onClick={() => props.onGameUnlock('snake', 60)}>buy snake</button>
    </>
  ),
}));
jest.mock('../ThemedGameCanvas', () => ({
  ThemedGameCanvas: function Stub({ game }: { game: GameModule }) {
    useEffect(() => {
      game.init(null as never, null as never);
      return () => game.destroy?.();
    }, [game]);
    return <div>the game is on screen</div>;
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
    jest.spyOn(service, 'upsertProfile').mockResolvedValue({} as never);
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
    fireEvent.click(screen.getByText('Play on this device'));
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

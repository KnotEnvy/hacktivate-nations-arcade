// Play with no email, then an account: the hub against the real progression
// route and an in-memory database.

import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { deviceKeys, removeDevice } from '@/lib/deviceStorage';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { replaceSlot } from '@/games/shared/save/saveSlot';
import { announceRun } from '@/services/runReceipts';
import { SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import {
  chooseGuestStarter,
  readGuest,
  recordGuestRun,
  setGuestActive,
} from '@/services/guest/guestStore';
import { createServer } from '@/services/guest/testing/fakeServer';
import type { GameModule, GameScore } from '@/lib/types';
import { ArcadeHub } from '../ArcadeHub';

const score: GameScore = { score: 700, pickups: 2, timePlayedMs: 30_000, coinsEarned: 9 };
const game = {
  manifest: { id: 'runner', title: 'Runner' },
  init: jest.fn(),
  destroy: jest.fn(),
  getScore: () => score,
  isGameOver: () => false,
  finishRun: jest.fn(() => announceRun('runner', score)),
} as unknown as GameModule;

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

jest.mock('@/hooks/useSupabaseAuth', () => ({ useSupabaseAuth: () => auth }));
jest.mock('@/lib/supabase', () => ({
  getSupabaseBrowserClient: () => ({}),
  createSupabaseServerClient: jest.fn(),
}));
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
    bests?: Record<string, number>;
    unlockedGames: string[];
    currentCoins: number;
    onGameSelect: (id: string) => void;
    onGameUnlock: (id: string, cost: number) => void;
    onNeedAccount?: (what: string) => void;
  }) => (
    <>
      <p data-testid="owns">{props.unlockedGames.join(',')}</p>
      <p data-testid="runner-best">{props.bests?.runner ?? 0}</p>
      <button onClick={() => props.onGameSelect('runner')}>play runner</button>
      <button onClick={() => props.onGameSelect('snake')}>play snake</button>
      <button onClick={() => props.onGameUnlock('snake', 100)}>buy snake</button>
      <button onClick={() => props.onNeedAccount?.('Bubble Pop')}>locked tier game</button>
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

const SNAKE_BEST = JSON.stringify({ snake_best: '40' });
const onScreen = () => screen.findByText('the game is on screen', {}, { timeout: 5000 });
const library = () => screen.findByText('play runner', {}, { timeout: 5000 });
const leaveGame = async () => {
  fireEvent.click(screen.getByRole('button', { name: /back to hub/i }));
  await library();
};

jest.setTimeout(30_000);

describe('ArcadeHub for a guest', () => {
  let server: ReturnType<typeof createServer>;
  const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  /** An account has its rows from the first time it is read. */
  const row = async (user: string) => {
    if (!server.player(user)) await server.service.bootstrapTrusted({ accessToken: user });
    return server.player(user);
  };

  beforeEach(() => {
    deviceKeys('').forEach(removeDevice);
    sessionStorage.clear();
    localStorage.setItem('hacktivate-onboarding-shown', 'true');
    auth.session = null;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    server = createServer();
    const service = SupabaseArcadeService.prototype;
    jest.spyOn(service, 'fetchProfile').mockResolvedValue({ username: 'qa' } as never);
    jest
      .spyOn(service, 'fetchPlayerState')
      .mockImplementation(async user => copy(await row(user)) as never);
    jest.spyOn(service, 'fetchWallet').mockImplementation(async user => {
      await row(user);
      return copy(server.wallet(user)) as never;
    });
    jest.spyOn(service, 'fetchAchievements').mockResolvedValue([]);
    jest.spyOn(service, 'fetchChallenges').mockResolvedValue([]);
    jest.spyOn(service, 'fetchGameSave').mockResolvedValue(null);
    jest.spyOn(service, 'syncChallengesTrusted').mockResolvedValue({ synced: 0 });
    jest.spyOn(service, 'createProfile').mockResolvedValue({} as never);
    jest.spyOn(service, 'updateAvatar').mockResolvedValue();
    jest.spyOn(service, 'fetchBackPay').mockResolvedValue({ balance: 0, backPay: null });
  });
  afterEach(() => jest.restoreAllMocks());

  /** Picks the runner, plays it, earns enough for the snake, buys and saves in it. */
  const playAsGuest = async () => {
    const view = render(<ArcadeHub />);
    // Offered at the top of the front page and again at the foot of it.
    fireEvent.click((await screen.findAllByTestId('gate-guest', {}, { timeout: 5000 }))[0]);
    fireEvent.click(await screen.findByTestId('choose-runner'));
    await onScreen();
    await leaveGame();
    expect(readGuest().runs).toBe(1);

    for (let i = 0; readGuest().coins < 100; i += 1) {
      recordGuestRun({
        gameId: 'runner',
        score: 700,
        pickups: 2,
        timePlayedMs: 30_000,
        metrics: {},
        clientMutationId: `guest-run-${i}`,
        finishedAt: Date.now(),
      });
    }
    await waitFor(() =>
      expect(screen.getByTestId('guest-coins')).toHaveTextContent(String(readGuest().coins))
    );
    fireEvent.click(screen.getByText('buy snake'));
    expect(screen.getByTestId('owns')).toHaveTextContent('runner,snake');
    replaceSlot(gameSaveKey('snake', 'guest'), SNAKE_BEST, new Date().toISOString());
    const coins = readGuest().coins;

    // Reloaded.
    view.unmount();
    const again = render(<ArcadeHub />);
    await library();
    expect(screen.getByTestId('guest-coins')).toHaveTextContent(String(coins));
    expect(screen.getByTestId('owns')).toHaveTextContent('runner,snake');
    return { view: again, coins };
  };

  const signIn = (view: ReturnType<typeof render>, id: string) => {
    auth.session = { access_token: id, user: { id, email: `${id}@qa.test`, user_metadata: {} } };
    view.rerender(<ArcadeHub />);
  };

  test('nothing about a guest is sent anywhere', async () => {
    const { coins } = await playAsGuest();
    expect(coins).toBeGreaterThanOrEqual(0);
    expect(server.state.requests).toEqual([]);
    const service = SupabaseArcadeService.prototype;
    expect(service.fetchPlayerState).not.toHaveBeenCalled();
    expect(service.fetchGameSave).not.toHaveBeenCalled();
    expect(service.updateAvatar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('locked tier game'));
    expect(screen.getByTestId('account-dialog')).toHaveTextContent('Bubble Pop');
  });

  test('a game pressed on the front page starts at once, as the free game', async () => {
    const between: string[] = [];
    const look = new MutationObserver(() => {
      if (screen.queryByTestId('first-game-chooser')) between.push('chooser');
      if (screen.queryByTestId('owns')) between.push('library');
    });
    look.observe(document.body, { childList: true, subtree: true });
    render(<ArcadeHub />);
    fireEvent.click(await screen.findByTestId('stage-play-runner', {}, { timeout: 5000 }));
    await onScreen();
    look.disconnect();
    expect(between).toEqual([]);
    expect(readGuest()).toMatchObject({ active: true, starter: 'runner', games: ['runner'] });
    expect(server.state.requests).toEqual([]);

    await leaveGame();
    expect(screen.getByTestId('owns')).toHaveTextContent('runner');
  });

  test('a guest back on the front page plays what they own, and is not given another', async () => {
    chooseGuestStarter('runner');
    setGuestActive(false);
    const first = render(<ArcadeHub />);
    fireEvent.click(await screen.findByTestId('stage-play-snake', {}, { timeout: 5000 }));
    await library();
    expect(screen.queryByText('the game is on screen')).toBeNull();
    expect(readGuest().games).toEqual(['runner']);
    first.unmount();

    setGuestActive(false);
    render(<ArcadeHub />);
    fireEvent.click(await screen.findByTestId('stage-play-runner', {}, { timeout: 5000 }));
    await onScreen();
    expect(readGuest().games).toEqual(['runner']);
  });

  test('a new account is asked, then gets the games, the server’s coins and the save', async () => {
    const { view } = await playAsGuest();
    // The best the results panel keeps, which the stand-in canvas has none of.
    localStorage.setItem('hacktivate-best:guest:runner', '700');
    signIn(view, 'new');

    const dialog = await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
    expect(server.receipts('new')).toBe(0);
    expect(within(dialog).getByTestId('move-summary')).toHaveTextContent(/Snake/);
    expect(dialog).toHaveTextContent(
      'Your account counts your coins again from these runs and adds any achievements, so you may end up with more.'
    );

    const played = readGuest().runs;
    fireEvent.click(within(dialog).getByTestId('move-bring'));
    await waitFor(() => expect(server.receipts('new')).toBe(played), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByTestId('carry-moving')).toBeNull());
    expect(server.player('new').unlocked_games).toEqual(['runner', 'snake']);
    expect(localStorage.getItem(gameSaveKey('snake', 'new'))).toBe(SNAKE_BEST);
    // One notice says it all: what, how many coins, how many achievements.
    const notice = await screen.findByTestId('carry-arrived', {}, { timeout: 5000 });
    const granted = server.data.achievements.filter(row => row.user_id === 'new').length;
    expect(granted).toBeGreaterThan(1);
    expect(notice).toHaveTextContent(
      `Runner and Snake, ${server.wallet('new').balance} coins and ${granted} achievements have arrived.`
    );
    expect(screen.queryAllByRole('button', { name: 'Dismiss notification' })).toHaveLength(0);
    // Without a reload, the library leads with the best that came across.
    await waitFor(() => expect(screen.getByTestId('runner-best')).toHaveTextContent('700'));
    expect(screen.queryByTestId('held-saves')).toBeNull();

    // A second new account here is offered nothing, and nothing is paid again.
    auth.session = null;
    view.rerender(<ArcadeHub />);
    await screen.findAllByTestId('gate-guest', {}, { timeout: 5000 });
    signIn(view, 'second');
    await screen.findByTestId('first-game-chooser', {}, { timeout: 5000 });
    expect(screen.queryByTestId('move-dialog')).toBeNull();
    expect(server.receipts('second')).toBe(0);
    expect(localStorage.getItem(gameSaveKey('snake', 'second'))).toBeNull();
  });

  test('a new account that cannot be checked is not asked to choose over the guest’s game', async () => {
    const { view } = await playAsGuest();
    // Its rows are there already, so only the check itself fails.
    await row('slow');
    const failing = jest
      .spyOn(SupabaseArcadeService.prototype, 'bootstrapTrusted')
      .mockRejectedValue(new TypeError('Failed to fetch'));
    signIn(view, 'slow');
    await screen.findByTestId('account-unreachable', {}, { timeout: 5000 });
    expect(screen.queryByTestId('first-game-chooser')).toBeNull();

    failing.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
  });

  test('an account without that game keeps the save, locked, until it has it', async () => {
    await row('old');
    Object.assign(server.player('old'), { unlocked_games: ['runner'], games_played: 5 });
    Object.assign(server.wallet('old'), { balance: 500, lifetime_earned: 500 });
    const { view } = await playAsGuest();
    signIn(view, 'old');

    const dialog = await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
    expect(dialog).toHaveTextContent(/kept, but locked/i);
    expect(dialog).toHaveTextContent(/does not come with you/i);
    fireEvent.click(within(dialog).getByTestId('move-bring'));

    const held = await screen.findByTestId('held-snake');
    expect(held).toHaveAttribute('data-status', 'locked');
    expect(localStorage.getItem(gameSaveKey('snake', 'old'))).toBeNull();
    // The account's own coins and runs are as they were.
    expect(server.wallet('old').balance).toBe(500);
    expect(server.receipts('old')).toBe(0);

    fireEvent.click(screen.getByText('buy snake'));
    await waitFor(() =>
      expect(screen.getByTestId('held-snake')).toHaveAttribute('data-status', 'ready')
    );
    expect(localStorage.getItem(gameSaveKey('snake', 'old'))).toBeNull();

    // Opening the game asks, and only then does the save go in.
    fireEvent.click(screen.getByText('play snake'));
    fireEvent.click(within(await screen.findByTestId('held-dialog')).getByTestId('held-use-snake'));
    await onScreen();
    expect(localStorage.getItem(gameSaveKey('snake', 'old'))).toBe(SNAKE_BEST);
  });

  test('an account’s own save is not replaced without a choice that shows both', async () => {
    await row('vet');
    Object.assign(server.player('vet'), { unlocked_games: ['runner', 'snake'], games_played: 5 });
    const own = JSON.stringify({ snake_best: '30' });
    const { view } = await playAsGuest();
    localStorage.setItem(gameSaveKey('snake', 'vet'), own);
    signIn(view, 'vet');

    const dialog = await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
    fireEvent.click(within(dialog).getByTestId('move-bring'));
    const held = await screen.findByTestId('held-snake');
    expect(held).toHaveAttribute('data-status', 'clash');
    expect(held).toHaveTextContent('Best score 40');
    expect(held).toHaveTextContent('Best score 30');
    // Neither answer is dressed as the right one.
    expect(within(held).getByTestId('held-use-snake').className).toBe(
      within(held).getByTestId('held-keep-snake').className
    );
    expect(localStorage.getItem(gameSaveKey('snake', 'vet'))).toBe(own);

    fireEvent.click(within(held).getByTestId('held-keep-snake'));
    await waitFor(() => expect(screen.queryByTestId('held-snake')).toBeNull());
    expect(localStorage.getItem(gameSaveKey('snake', 'vet'))).toBe(own);
  });

  test('an account with the higher best keeps it without being asked', async () => {
    await row('vet');
    Object.assign(server.player('vet'), { unlocked_games: ['runner', 'snake'], games_played: 5 });
    const own = JSON.stringify({ snake_best: '900' });
    const { view } = await playAsGuest();
    localStorage.setItem(gameSaveKey('snake', 'vet'), own);
    signIn(view, 'vet');

    const dialog = await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
    expect(dialog).not.toHaveTextContent(/you choose/i);
    expect(screen.queryByTestId('move-bring')).toBeNull();
    fireEvent.click(within(dialog).getByTestId('move-leave'));
    await waitFor(() => expect(screen.queryByTestId('move-dialog')).toBeNull());
    expect(screen.queryByTestId('held-snake')).toBeNull();
    expect(localStorage.getItem(gameSaveKey('snake', 'vet'))).toBe(own);
  });

  test('a second guest tab is told which first game the other one picked', async () => {
    render(<ArcadeHub />);
    fireEvent.click((await screen.findAllByTestId('gate-guest', {}, { timeout: 5000 }))[0]);
    await screen.findByTestId('choose-runner');

    // The other tab: its own copy of the store, the same browser storage.
    let other!: typeof import('@/services/guest/guestStore');
    jest.isolateModules(() => {
      other = jest.requireActual('@/services/guest/guestStore');
    });
    other.chooseGuestStarter('snake');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'hna-guest' }));
    });

    expect(await screen.findByTestId('first-game-kept')).toHaveTextContent('Snake was kept.');
    expect(screen.queryByTestId('first-game-chooser')).toBeNull();
    expect(screen.queryByText('the game is on screen')).toBeNull();
  });

  test('an account’s second tab is told which first game was kept', async () => {
    await row('two');
    auth.session = { access_token: 'two', user: { id: 'two', email: 'two@qa.test', user_metadata: {} } };
    render(<ArcadeHub />);
    const pick = await screen.findByTestId('choose-runner', {}, { timeout: 5000 });
    // The other tab gets there first.
    await server.service.chooseFirstGameTrusted('snake', { accessToken: 'two' });
    fireEvent.click(pick);

    expect(
      await screen.findByTestId('first-game-kept', {}, { timeout: 5000 })
    ).toHaveTextContent('Snake was kept.');
    expect(screen.getByTestId('owns')).toHaveTextContent('snake');
    expect(screen.queryByText('the game is on screen')).toBeNull();
  });

  test('the account’s best comes to a browser that never saw it, ahead of the guest’s', async () => {
    await row('far');
    Object.assign(server.player('far'), {
      unlocked_games: ['runner', 'snake'],
      games_played: 5,
      settings: { bestScoresByGame: { snake: 900 } },
    });
    const { view } = await playAsGuest();
    signIn(view, 'far');

    const dialog = await screen.findByTestId('move-dialog', {}, { timeout: 5000 });
    // The server's figure already beats the guest's 40: nothing to choose.
    expect(dialog).not.toHaveTextContent(/you choose|comes with you: /i);
    expect(screen.queryByTestId('move-bring')).toBeNull();
    expect(localStorage.getItem(gameSaveKey('snake', 'far'))).toBe(
      JSON.stringify({ snake_best: '900' })
    );
    // The guest's own is as it was.
    expect(localStorage.getItem(gameSaveKey('snake', 'guest'))).toBe(SNAKE_BEST);
  });
});

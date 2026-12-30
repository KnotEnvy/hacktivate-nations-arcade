// ===== src/components/arcade/ArcadeHub.tsx =====
'use client';

import dynamic from 'next/dynamic';
import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import type { GameModule, GameScore } from '@/lib/types';
import { gameLoader } from '@/games/registry';
import { CurrencyService } from '@/services/CurrencyService';
import { ChallengeService, Challenge } from '@/services/ChallengeService';
import { AchievementService } from '@/services/AchievementService';
import { UserService } from '@/services/UserServices';
import type { AudioManager, SoundName } from '@/services/AudioManager';
import { ECONOMY } from '@/lib/constants';
import { formatCoins } from '@/lib/utils';
import { GameLibrary } from './GameLibrary';
import { CurrencyDisplay } from './CurrencyDisplay';
import { CompactPlayerBadge, UserProfile } from './UserProfiles';
import { HubHeader, type ArcadeTab } from './HubHeader';
import { HubNotifications, type HubNotification } from './HubNotifications';
import { SaveGate } from './SaveGate';
import { SyncStatus } from './SyncStatus';
import { AccountLoading, AccountUnreachable, AuthUnavailable, SignInGate } from './HubGate';
import { FirstGameChooser } from './FirstGameChooser';
import { GameLoadDialog } from './GameLoadDialog';
import { NextGameOffer } from './NextGameOffer';
import { UnlockDialog, type UnlockRequest } from './UnlockDialog';
import { readBestScore } from './runRecords';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { MenuItem } from '@/components/ui/Menu';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatTile } from '@/components/ui/StatTile';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useArcadeUnlockState } from '@/hooks/useArcadeUnlockState';
import {
  useArcadeSupabaseSync,
  type SyncEvents,
} from '@/hooks/useArcadeSupabaseSync';
import { useArcadeRunRecorder } from '@/hooks/useArcadeRunRecorder';
import { useDailyChallengeRollover } from '@/hooks/useDailyChallengeRollover';
import { purchaseName, useArcadePurchases } from '@/hooks/useArcadePurchases';
import { useSaveGate } from '@/hooks/useSaveGate';
import { readDevice, removeDevice } from '@/lib/deviceStorage';
import { isDailyMultiplierActive } from '@/lib/challenges';
import { AVAILABLE_GAMES } from '@/data/Games';
import {
  PLAYABLE_GAME_CATALOG,
  hasImplementedGamesInTier,
  isGameImplemented,
} from '@/lib/gameCatalog';
import { getTierUnlockCost, isGameUnlocked } from '@/lib/unlocks';
import {
  buildGameEntries,
  EMPTY_FILTERS,
  pickNextGame,
  totalCost,
  type GameEntry,
  type LibraryFilters,
} from '@/lib/gameLibrary';
import { prefersLightData } from '@/lib/network';
import { resumePoint, type ResumePoint } from '@/lib/resume';

const AudioSettings = dynamic(
  () => import('./AudioSettings').then(module => module.AudioSettings),
  { ssr: false }
);

const AchievementPanel = dynamic(
  () => import('./AchievementPanel').then(module => module.AchievementPanel),
  { ssr: false }
);

const AnalyticsOverview = dynamic(
  () => import('./AnalyticsOverview').then(module => module.AnalyticsOverview),
  { ssr: false }
);

const AuthModal = dynamic(
  () => import('@/components/auth/AuthModal').then(module => module.AuthModal),
  { ssr: false }
);

const DailyChallenges = dynamic(
  () => import('./DailyChallenges').then(module => module.DailyChallenges),
  { ssr: false }
);

const ScoresTab = dynamic(() => import('./ScoresTab').then(module => module.ScoresTab), {
  ssr: false,
});

const OnboardingOverlay = dynamic(
  () => import('./OnboardingOverlay').then(module => module.OnboardingOverlay),
  { ssr: false }
);

const ThemedGameCanvas = dynamic(
  () => import('./ThemedGameCanvas').then(module => module.ThemedGameCanvas),
  { ssr: false }
);

const LOCAL_STORAGE_KEYS = [
  'hacktivate-unlocks-v2',
  'hacktivate-unlocked-tiers',
  'hacktivate-user-progress',
  'hacktivate-user-profile',
  'hacktivate-user-stats',
  'hacktivate-achievements',
  'hacktivate-challenges',
  'hacktivate-coins',
  'hacktivate-analytics',
];

export function ArcadeHub() {
  const [currentGame, setCurrentGame] = useState<GameModule | null>(null);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [currencyService] = useState(new CurrencyService());
  const [currentCoins, setCurrentCoins] = useState(0);
  const [showHub, setShowHub] = useState(true);
  const [activeTab, setActiveTab] = useState<ArcadeTab>('games');
  const [challenges, setChallenges] = useState<Challenge[]>([]);

  // Services
  const [challengeService] = useState(new ChallengeService());
  const [achievementService] = useState(new AchievementService());
  const [userService] = useState(new UserService());
  const [audioManager, setAudioManager] = useState<AudioManager | null>(null);
  const audioManagerRef = useRef<AudioManager | null>(null);
  const audioLoadPromiseRef = useRef<Promise<AudioManager> | null>(null);
  const syncEventsRef = useRef<SyncEvents>({});
  const schedulePlayerSyncRef = useRef<
    (overrides?: { unlockedTiers?: number[]; unlockedGames?: string[] }) => void
  >(() => {});
  const runWhileHydratingRef = useRef<(callback: () => void) => void>(
    callback => {
      callback();
    }
  );
  const schedulePlayerSyncAdapter = useCallback(
    (overrides?: { unlockedTiers?: number[]; unlockedGames?: string[] }) => {
      schedulePlayerSyncRef.current(overrides);
    },
    []
  );
  // Notifications
  const [notifications, setNotifications] = useState<HubNotification[]>([]);
  // Per-game play history, read from the account's analytics store so the
  // library can lead with whatever the player was last in the middle of.
  const [gameActivity, setGameActivity] = useState<
    Record<string, { plays: number; lastPlayed: number }>
  >({});
  // Held here so that they are still set after leaving a game.
  const [libraryFilters, setLibraryFilters] = useState<LibraryFilters>(EMPTY_FILTERS);
  const [records, setRecords] = useState<{
    resumes: Record<string, ResumePoint>;
    bests: Record<string, number>;
  }>({ resumes: {}, bests: {} });
  /** The game being fetched, and whether that failed. */
  const [opening, setOpening] = useState<{ gameId: string; failed: boolean } | null>(null);
  const openingRef = useRef(0);
  /** Where the library was when a game was opened from it. */
  const leftFromRef = useRef<{ scrollY: number; focus: string; gameId: string } | null>(null);
  const restoreRef = useRef(false);
  const [unlockRequest, setUnlockRequest] = useState<UnlockRequest | null>(null);
  const [gettingNext, setGettingNext] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const audioInitPromiseRef = useRef<Promise<void> | null>(null);
  const audioInitializedRef = useRef(false);
  const getAudioManager = useCallback(async () => {
    if (audioManagerRef.current) {
      return audioManagerRef.current;
    }

    if (!audioLoadPromiseRef.current) {
      audioLoadPromiseRef.current = import('@/services/AudioManager')
        .then(module => {
          const manager = new module.AudioManager();
          audioManagerRef.current = manager;
          setAudioManager(manager);
          return manager;
        })
        .catch(error => {
          audioLoadPromiseRef.current = null;
          throw error;
        });
    }

    return audioLoadPromiseRef.current;
  }, []);
  const playUiSound = useCallback((sound: SoundName) => {
    audioManagerRef.current?.playSound(sound);
  }, []);
  const addNotification = useCallback(
    (
      type: 'achievement' | 'challenge' | 'levelup',
      title: string,
      message: string
    ) => {
      const notification = {
        id: `${Date.now()}-${Math.random()}`,
        type,
        title,
        message,
        timestamp: new Date(),
      };

      // Oldest first, and none dropped: HubNotifications shows them in turn.
      setNotifications(prev => [...prev, notification]);
    },
    []
  );
  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);
  const {
    session,
    profile,
    loading: authLoading,
    error: authError,
    emailSentMode,
    pendingEmail,
    authDisabled,
    signInWithEmail,
    signInWithPassword,
    signUpWithPassword,
    resendEmail,
    clearAuthMessages,
    signOut,
  } = useSupabaseAuth();

  useEffect(() => {
    if (session && showAuthModal) {
      setShowAuthModal(false);
    }
  }, [session, showAuthModal]);

  const ensureAudioInitialized = useCallback(async () => {
    const manager = await getAudioManager();

    if (audioInitializedRef.current) {
      return manager;
    }

    if (!audioInitPromiseRef.current) {
      audioInitPromiseRef.current = manager
        .init()
        .then(() => {
          audioInitializedRef.current = true;
        })
        .catch(error => {
          audioInitPromiseRef.current = null;
          throw error;
        });
    }

    await audioInitPromiseRef.current;
    return manager;
  }, [getAudioManager]);

  const { unlockedTiers, unlockedGames, starterGame, unlocksRef, saveUnlockState } =
    useArcadeUnlockState({
      achievementService,
      schedulePlayerSync: schedulePlayerSyncAdapter,
    });

  const resetLocalState = useCallback(() => {
    runWhileHydratingRef.current(() => {
      LOCAL_STORAGE_KEYS.forEach(key => removeDevice(key));
      currencyService.resetCoins();
      saveUnlockState([0], [], { sync: false, starter: undefined });
      setLibraryFilters(EMPTY_FILTERS);
      leftFromRef.current = null;
      challengeService.init();
      achievementService.init();
      userService.resetToDefaults();
      setChallenges(challengeService.getChallenges());
      setCurrentCoins(0);
      setNotifications([]);
    });
  }, [
    achievementService,
    challengeService,
    currencyService,
    saveUnlockState,
    userService,
  ]);

  const {
    supabaseService,
    isAccountHydrating,
    isBrowserOffline,
    syncDiagnostics,
    isHydratingRef,
    runWhileHydrating,
    schedulePlayerSync,
    keepReceipt,
    deliver,
    cancelDelivery,
    refreshAccount,
    accountProblem,
    chooseFirstGame,
    accountBests,
    savesVersion,
    retryPendingSyncs,
    reconcileTrustedBalance,
    pushGameSave,
    prepareGameSave,
    setActiveGame,
    saveStatus,
    resolveSaveConflict,
    restoreSaveCopy,
    guestSaveOffers,
    resolveGuestSaveOffer,
  } = useArcadeSupabaseSync({
    session,
    achievementService,
    challengeService,
    currencyService,
    userService,
    unlocksRef,
    saveUnlockState,
    resetLocalState,
    syncEventsRef,
  });
  schedulePlayerSyncRef.current = schedulePlayerSync;
  runWhileHydratingRef.current = runWhileHydrating;

  useDailyChallengeRollover({ challengeService, supabaseService, session, unlockedGames });

  const {
    recordRun,
    startPlaying,
    finishOpenRun,
    applySessionResult,
    reportRejected,
    reportProblem,
    unlockAchievements,
    problem,
    dismissProblem,
  } = useArcadeRunRecorder({
    session,
    achievementService,
    challengeService,
    currencyService,
    userService,
    runWhileHydrating,
    reconcileTrustedBalance,
    keepReceipt,
    deliver,
    refreshAccount,
    notify: addNotification,
    playSound: playUiSound,
  });
  const announceUnlockAchievements = useCallback(
    (ids: string[]) => {
      unlockAchievements(ids, reward => `+${reward} coins`);
    },
    [unlockAchievements]
  );
  const announceUnlock = useCallback(
    (title: string, message: string, achievementIds: string[]) => {
      playUiSound('unlock');
      addNotification('achievement', title, message);
      announceUnlockAchievements(achievementIds);
    },
    [addNotification, announceUnlockAchievements, playUiSound]
  );
  const { buy, newPrice, dismissNewPrice, onRefusedLater } = useArcadePurchases(
    {
      currencyService,
      unlocksRef,
      saveUnlockState,
      reconcileTrustedBalance,
      deliver,
      cancelDelivery,
      refreshAccount,
      onUnlocked: announceUnlock,
      reportProblem,
    }
  );
  syncEventsRef.current = {
    onSessionRecorded: applySessionResult,
    onSessionRejected: reportRejected,
    onUnlockRefused: onRefusedLater,
    onAchievementsGranted: announceUnlockAchievements,
  };

  // One game at a time, and none for a player who asked to save data.
  const warm = useCallback((gameId: string) => {
    if (prefersLightData()) return;
    void gameLoader.preloadGame(gameId);
    void import('./ThemedGameCanvas').catch(() => {});
  }, []);

  useEffect(() => {
    currencyService.init();
    challengeService.init();
    achievementService.init();
    userService.init();

    setCurrentCoins(currencyService.getCurrentCoins());

    let lastCoins = currencyService.getCurrentCoins();
    const unsubscribe = currencyService.onCoinsChanged(newCoins => {
      const delta = newCoins - lastCoins;
      lastCoins = newCoins;
      setCurrentCoins(newCoins);

      if (isHydratingRef.current) {
        return;
      }

      // Update user profile
      userService.updateProfile({ totalCoins: newCoins });

      if (delta > 0) {
        userService.updateStats({
          coinsEarned: userService.getStats().coinsEarned + delta,
        });
      }
    });

    return unsubscribe;
  }, [
    achievementService,
    challengeService,
    currencyService,
    isHydratingRef,
    userService,
  ]);

  useEffect(() => {
    if (!showHub || audioInitializedRef.current) {
      return;
    }

    let active = true;
    const unlockAudio = () => {
      void ensureAudioInitialized().then(() => {
        if (active && showHub && !currentGame) {
          audioManagerRef.current?.startHubMusicRotation(4);
        }
      });
    };

    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [currentGame, ensureAudioInitialized, showHub]);

  useEffect(() => {
    const applyPerkModifiers = () => {
      const modifiers = userService.getPerkModifiers();
      currencyService.setRewardModifiers({
        coinMultiplier: modifiers.coinMultiplier,
        minCoinsPerGame: modifiers.minCoinsPerGame,
        bonusCoinsPerScore: modifiers.bonusCoinsPerScore,
      });
    };

    applyPerkModifiers();
    const unsubscribe = userService.onUserDataChanged(() => {
      applyPerkModifiers();
    });

    return unsubscribe;
  }, [currencyService, userService]);

  useEffect(() => {
    setChallenges(challengeService.getChallenges());
    const unsubscribe = challengeService.onChallengesChanged(next => {
      setChallenges(next);
    });
    return unsubscribe;
  }, [challengeService]);

  useEffect(() => {
    currencyService.setBonusMultiplier(
      isDailyMultiplierActive(challenges)
        ? ECONOMY.DAILY_CHALLENGE_MULTIPLIER
        : 1
    );
  }, [challenges, currencyService]);

  // Refresh play history whenever the player returns to the hub, so the
  // library's featured card reflects the run that just finished. Analytics is
  // imported lazily to keep it out of the first-load bundle.
  useEffect(() => {
    if (!session || !showHub) {
      return;
    }

    let cancelled = false;
    void import('@/services/Analytics')
      .then(async ({ Analytics }) => {
        const analytics = new Analytics(session.user.id);
        await analytics.init();
        if (cancelled) return;
        setGameActivity(
          Object.fromEntries(
            analytics
              .getGameActivity()
              .map(entry => [
                entry.gameId,
                { plays: entry.plays, lastPlayed: entry.lastPlayed },
              ])
          )
        );
      })
      .catch(error => {
        console.warn('Failed to read play history:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [session, showHub]);

  const requireSignedIn = useCallback(() => {
    if (session) {
      return true;
    }

    playUiSound('click');
    setShowAuthModal(true);
    return false;
  }, [playUiSound, session]);

  const ownerId = session?.user.id;
  const ownerRef = useRef(ownerId);
  ownerRef.current = ownerId;
  const openGame = useCallback(
    async (gameId: string) => {
      const owner = ownerRef.current;
      const attempt = (openingRef.current += 1);
      const superseded = () => openingRef.current !== attempt || ownerRef.current !== owner;
      setOpening({ gameId, failed: false });
      try {
        const [manager, game] = await Promise.all([
          ensureAudioInitialized(),
          gameLoader.loadGame(gameId),
          import('./ThemedGameCanvas'),
        ]);
        if (superseded()) return;
        if (!game) throw new Error(`${gameId} did not load`);
        setOpening(null);
        // Both come first: the game reads its save as soon as it is on screen.
        setActiveGame(gameId);
        startPlaying();
        setCurrentGame(game);
        setSelectedGameId(gameId);
        setShowHub(false);
        window.scrollTo?.(0, 0);

        // Stop hub rotation and transition to game-specific music
        manager.stopHubMusicRotation();
        manager.playGameMusic(gameId, 'primary', 2.0);
      } catch (error) {
        console.error('Failed to load game:', error);
        if (!superseded()) setOpening({ gameId, failed: true });
      }
    },
    [ensureAudioInitialized, setActiveGame, startPlaying]
  );
  const cancelOpening = () => {
    openingRef.current += 1;
    setOpening(null);
  };

  const saveGate = useSaveGate({
    ownerId,
    prepareGameSave,
    resolveSaveConflict,
    resolveGuestSaveOffer,
    onReady: gameId => void openGame(gameId),
  });

  const handleGameSelect = async (gameId: string) => {
    if (!requireSignedIn()) return;
    if (!isGameImplemented(gameId)) return;
    if (!isGameUnlocked(gameId, unlockedTiers, unlockedGames)) return;
    if (showHub) {
      leftFromRef.current = {
        scrollY: window.scrollY,
        focus: document.activeElement?.getAttribute('data-testid') ?? `game-play-${gameId}`,
        gameId,
      };
    }
    void ensureAudioInitialized()
      .then(manager => manager.playSound('click'))
      .catch(error => console.warn('Audio is not available:', error));
    await saveGate.check(gameId);
  };

  const handleTierUnlock = (tier: number, cost: number) => {
    if (!requireSignedIn()) return;
    if (!hasImplementedGamesInTier(tier) || unlockedTiers.includes(tier))
      return;
    if (cost > 0) setUnlockRequest({ kind: 'tier', tier });
  };

  const handleGameUnlock = (gameId: string, cost: number) => {
    if (!requireSignedIn()) return;
    const game = AVAILABLE_GAMES.find(g => g.id === gameId);
    if (!game) return;
    if (!isGameImplemented(gameId)) return;
    if (!unlockedTiers.includes(game.tier)) return;
    if (unlockedGames.includes(gameId)) return;
    void buy({ kind: 'game', gameId, cost });
  };

  /** A game, and its tier first if that is still shut. */
  const unlockEntry = async (entry: GameEntry): Promise<boolean> => {
    const { game, tierCost, unlockCost } = entry;
    if (currentCoins < totalCost(entry)) return false;
    if (tierCost > 0 && !(await buy({ kind: 'tier', tier: game.tier, cost: tierCost }))) {
      return false;
    }
    const got = await buy({ kind: 'game', gameId: game.id, cost: unlockCost });
    // The two are bought one after the other, so say when only the first landed:
    // the refusal above speaks for the game alone.
    if (!got && tierCost > 0) {
      reportProblem(
        `The tier ${game.tier} shelf is now open (${formatCoins(tierCost)} coins), but ${game.title} is not yours yet.`
      );
    }
    return got;
  };

  const confirmUnlock = () => {
    const request = unlockRequest;
    setUnlockRequest(null);
    if (!request) return;
    if (request.kind === 'both') void unlockEntry(request.entry);
    else void buy({ kind: 'tier', tier: request.tier, cost: getTierUnlockCost(request.tier) });
  };

  /**
   * Leaving mid-run records it, exactly as "End run" would. A visit that never
   * got past the title or a menu records nothing.
   */
  const endRun = () => {
    const game = currentGame;
    if (!selectedGameId || !game) return;
    const played =
      game.hasPlayed?.() ?? (game.getScore?.().timePlayedMs ?? 0) > 0;
    if (played && !game.isGameOver?.()) {
      game.resume?.();
      if (game.quitRun) game.quitRun();
      else game.finishRun?.();
    }
    // Ending announced the run, and only a played one is announced. This hands
    // it over, as it does one that ended before the shell saw it.
    finishOpenRun(selectedGameId, game.getScore?.());
  };

  const leaveGame = () => {
    // Leaving a game is a natural save point — mirror any changed local
    // save (e.g. the Dungeon Crawl roster) to the cloud.
    if (selectedGameId) {
      pushGameSave(selectedGameId);
    }
    restoreRef.current = true;
    setShowHub(true);
    setCurrentGame(null);
    setSelectedGameId(null);
  };

  const handleBackToHub = () => {
    playUiSound('click');
    endRun();
    leaveGame();

    // Return to hub music with auto-rotation
    if (audioInitializedRef.current) {
      audioManagerRef.current?.startHubMusicRotation(4);
    }
  };

  const handleSignOut = () => {
    // While still signed in, so the run can reach the account first.
    if (!showHub) {
      endRun();
      leaveGame();
    }
    void signOut();
  };

  // The account changed under a running game: signed out elsewhere, or someone
  // else signed in. The run belongs to whoever started it. A layout effect, so
  // that it runs before the game is torn down.
  const leaveForNewOwner = useRef(() => {});
  leaveForNewOwner.current = () => {
    if (showHub) return;
    endRun();
    leaveGame();
    audioManagerRef.current?.stopHubMusicRotation();
    audioManagerRef.current?.stopMusic(0.2);
  };
  useLayoutEffect(() => {
    leaveForNewOwner.current();
  }, [ownerId]);

  // After the game has gone, its save may be replaced again.
  useEffect(() => {
    if (showHub) setActiveGame(null);
  }, [setActiveGame, showHub]);

  // Back to the same place on the page, with the same thing in focus.
  useLayoutEffect(() => {
    if (!showHub || !restoreRef.current) return;
    restoreRef.current = false;
    const left = leftFromRef.current;
    if (!left) return;
    const restore = () => {
      window.scrollTo?.(0, left.scrollY);
      const target =
        document.querySelector<HTMLElement>(`[data-testid="${left.focus}"]`) ??
        document.querySelector<HTMLElement>(`[data-testid="game-play-${left.gameId}"]`);
      target?.focus({ preventScroll: true });
    };
    restore();
    // A tab that loads its code on the way back is in place a frame later.
    const frame = window.requestAnimationFrame(restore);
    return () => window.cancelAnimationFrame(frame);
  }, [showHub]);

  // What the library leads with: saves and best scores, read on each return.
  useEffect(() => {
    if (!ownerId || !showHub) return;
    const resumes: Record<string, ResumePoint> = {};
    const bests: Record<string, number> = {};
    for (const { id } of PLAYABLE_GAME_CATALOG) {
      const resume = resumePoint(id, ownerId);
      if (resume) resumes[id] = resume;
      const best = Math.max(accountBests[id] ?? 0, readBestScore(id));
      if (best > 0) bests[id] = best;
    }
    setRecords({ resumes, bests });
  }, [accountBests, ownerId, savesVersion, showHub, starterGame]);

  const handleGameEnd = (gameData?: GameScore) => {
    if (!gameData || !selectedGameId) return;
    recordRun(selectedGameId, gameData);
    if (!session?.access_token) {
      setShowAuthModal(true);
      leaveGame();
      return;
    }
    // A finished session is a save point for games with cloud-synced saves.
    pushGameSave(selectedGameId);
  };

  const handleRestoreCopy = (gameId: string, keptAt: string) => {
    const result = restoreSaveCopy(gameId, keptAt);
    if (result === 'done') {
      addNotification(
        'challenge',
        'Save brought back',
        'The save it replaced is kept too.'
      );
    } else {
      reportProblem(
        result === 'no-space'
          ? 'This browser has no room left to keep both copies, so nothing was changed.'
          : 'That copy could not be brought back just now. Nothing was changed.'
      );
    }
  };

  const resetProgress = () => {
    const confirmed = window.confirm(
      '🔄 Reset All Progress?\n\n' +
        'This will reset:\n' +
        '\u2022 Coins and unlocks\n' +
        '\u2022 User profile and stats\n' +
        '\u2022 Achievements and challenges\n' +
        '\u2022 All saved progress\n\n' +
        'This action cannot be undone!'
    );

    if (!confirmed) return;

    resetLocalState();

    alert('\u{1F3AE} All progress reset! Welcome back to the beginning.');
  };

  const welcomeName =
    profile?.username ||
    session?.user.email?.split('@')[0] ||
    session?.user.user_metadata?.preferred_username ||
    'Player';

  const handleEmailSignIn = async (email: string) => {
    await signInWithEmail(email);
  };

  const showAuthGate = !authLoading && !authDisabled && !session;
  const showAuthUnavailable = authDisabled;
  // Until the account or this device's copy of it says what is owned, nothing
  // is guessed.
  const showAccountLoading =
    authLoading ||
    (!!session && (isAccountHydrating || (starterGame === undefined && !accountProblem)));
  const accountUnknown = !!session && !showAccountLoading && starterGame === undefined;
  const needsFirstGame = !!session && !showAccountLoading && starterGame === null;
  const hubReady =
    !showAuthGate && !showAuthUnavailable && !showAccountLoading && !accountUnknown;

  const handleChooseFirst = async (gameId: string) => {
    const starter = await chooseFirstGame(gameId);
    if (!starter) return false;
    leftFromRef.current = { scrollY: 0, focus: 'featured-play', gameId: starter };
    await saveGate.check(starter);
    return true;
  };

  const retryAccount = () => {
    setRetrying(true);
    void retryPendingSyncs();
    window.setTimeout(() => setRetrying(false), 3000);
  };

  const nextGame = useMemo(
    () =>
      showHub || !session
        ? null
        : pickNextGame(
            buildGameEntries(PLAYABLE_GAME_CATALOG, {
              unlockedTiers,
              unlockedGames,
              starterGame,
              currentCoins,
            }),
            selectedGameId ?? undefined
          ),
    [currentCoins, selectedGameId, session, showHub, starterGame, unlockedGames, unlockedTiers]
  );
  const getNextGame = async (entry: GameEntry) => {
    setGettingNext(true);
    const got = await unlockEntry(entry);
    setGettingNext(false);
    if (!got) return;
    endRun();
    leaveGame();
    await saveGate.check(entry.game.id);
  };

  const playingTitle = (id: string) =>
    AVAILABLE_GAMES.find(game => game.id === id)?.title ?? 'The game';

  const releasedTiers = Array.from(
    new Set(PLAYABLE_GAME_CATALOG.map(g => g.tier))
  ).sort((a, b) => a - b);
  const nextTierToUnlock = releasedTiers.find(
    t => t !== 0 && !unlockedTiers.includes(t)
  );
  const nextUnlockMessage =
    nextTierToUnlock != null
      ? `Next tier unlock: ${getTierUnlockCost(nextTierToUnlock)} coins (Tier ${nextTierToUnlock})`
      : 'All released tiers unlocked';
  const daily = challenges.filter(c => c.type === 'daily');
  const dailyCompleted = daily.filter(c => c.completed).length;
  const unlockedReleasedTierCount = releasedTiers.filter(tier =>
    unlockedTiers.includes(tier)
  ).length;
  const unlockedGameCount = unlockedGames.filter(isGameImplemented).length;

  return (
    <div
      className="relative min-h-screen overflow-x-hidden bg-canvas px-4 pb-16 text-ink"
      data-testid="arcade-root"
    >
      {/* A single soft brand wash at the top of the page. No texture, no grid —
          the content is the interface. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(80%_100%_at_50%_0%,rgba(124,107,255,0.14),transparent_70%)]"
      />

      <HubHeader
        activeTab={activeTab}
        onTabChange={tab => {
          if (activeTab !== tab) {
            playUiSound('click');
            setActiveTab(tab);
          }
        }}
        showTabs={showHub && hubReady && !needsFirstGame}
        inGame={!showHub}
        onBackToHub={handleBackToHub}
        signedIn={!!session}
        authDisabled={authDisabled}
        hideSignIn={showAuthGate}
        playerName={welcomeName}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={handleSignOut}
        onOpenHelp={() => setShowOnboarding(true)}
        onOpenAudio={() => {
          void ensureAudioInitialized().then(manager => {
            manager.playSound('click');
            setShowAudioSettings(true);
          });
        }}
        syncSlot={
          session ? (
            <SyncStatus
              isOffline={isBrowserOffline}
              diagnostics={syncDiagnostics}
              saves={saveStatus}
              inGame={!showHub}
              onRetry={() => {
                void retryPendingSyncs();
              }}
              onChoose={gameId => void saveGate.check(gameId, false)}
              onRestore={handleRestoreCopy}
            />
          ) : null
        }
        walletSlot={
          session ? <CurrencyDisplay currencyService={currencyService} /> : null
        }
        playerSlot={
          session ? (
            <CompactPlayerBadge
              userService={userService}
              onOpenProfile={() => {
                if (currentGame) handleBackToHub();
                else playUiSound('click');
                setActiveTab('profile');
              }}
            />
          ) : null
        }
        devMenuItems={
          process.env.NODE_ENV === 'development' && session ? (
            <>
              <MenuItem
                icon={<Icon name="coin" size={16} />}
                onClick={() => currencyService.addCoins(500, 'debug_test')}
              >
                Add 500 coins
              </MenuItem>
              <MenuItem
                icon={<Icon name="coin" size={16} />}
                onClick={() => currencyService.addCoins(2000, 'debug_unlock')}
              >
                Add 2,000 coins
              </MenuItem>
              <MenuItem
                icon={<Icon name="replay" size={16} />}
                tone="danger"
                onClick={resetProgress}
              >
                Reset all progress
              </MenuItem>
            </>
          ) : null
        }
      />

      {/* In a game they go in its title bar instead, below. */}
      {showHub && (
        <HubNotifications
          notifications={notifications}
          onDismiss={dismissNotification}
        />
      )}

      <main className="mx-auto max-w-7xl" data-testid="arcade-hub">
        {problem && (
          <div
            role="alert"
            className="mx-auto mb-4 flex max-w-5xl items-center justify-between gap-3 rounded-control border border-bad/30 bg-bad-dim px-4 py-3 text-sm text-bad"
          >
            <span>{problem}</span>
            <Button size="sm" variant="ghost" onClick={dismissProblem}>
              Dismiss
            </Button>
          </div>
        )}
        {accountProblem && showHub && session && !showAccountLoading && !accountUnknown && (
          <div
            role="alert"
            className="mx-auto mb-4 flex max-w-5xl items-center justify-between gap-3 rounded-control border border-bad/30 bg-bad-dim px-4 py-3 text-sm text-bad"
          >
            <span>
              Your account could not be loaded, so the coins and unlocks shown
              may be out of date. Nothing has been lost.
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void retryPendingSyncs()}
            >
              Retry
            </Button>
          </div>
        )}
        {showAccountLoading ? (
          <AccountLoading />
        ) : showAuthUnavailable ? (
          <AuthUnavailable />
        ) : showAuthGate ? (
          <SignInGate
            onOpenAuth={() => setShowAuthModal(true)}
            authError={authError}
          />
        ) : accountUnknown ? (
          <AccountUnreachable onRetry={retryAccount} busy={retrying} />
        ) : showHub && needsFirstGame ? (
          <FirstGameChooser onChoose={handleChooseFirst} />
        ) : showHub ? (
          <div className="space-y-6">
            {authError && (
              <div className="rounded-control border border-bad/30 bg-bad-dim px-4 py-3 text-sm text-bad">
                {authError}
              </div>
            )}

            {guestSaveOffers.map(offer => (
              <div
                key={offer.gameId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-good/30 bg-good-dim px-4 py-3"
              >
                <div className="text-sm text-ink">
                  <span className="font-semibold">
                    Local {offer.title} save found.
                  </span>{' '}
                  <span className="text-ink-muted">
                    Bring it into your account, or leave it on this device?
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => resolveGuestSaveOffer(offer.gameId, true)}
                  >
                    Bring it with me
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => resolveGuestSaveOffer(offer.gameId, false)}
                  >
                    Leave it
                  </Button>
                </div>
              </div>
            ))}

            {activeTab === 'games' && (
              <GameLibrary
                games={AVAILABLE_GAMES}
                unlockedTiers={unlockedTiers}
                unlockedGames={unlockedGames}
                starterGame={starterGame}
                currentCoins={currentCoins}
                activity={gameActivity}
                resumes={records.resumes}
                bests={records.bests}
                filters={libraryFilters}
                onFiltersChange={setLibraryFilters}
                onWarm={warm}
                onGameSelect={handleGameSelect}
                onTierUnlock={handleTierUnlock}
                onGameUnlock={handleGameUnlock}
                onUnlockBoth={entry => setUnlockRequest({ kind: 'both', entry })}
                belowFeatured={
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatTile
                      label="Balance"
                      value={formatCoins(currentCoins)}
                      suffix="coins"
                      tone="coin"
                      footer={
                        <div className="text-xs text-ink-faint">
                          {nextUnlockMessage}
                        </div>
                      }
                    />
                    <StatTile
                      label="Games unlocked"
                      value={unlockedGameCount}
                      suffix={`/ ${PLAYABLE_GAME_CATALOG.length}`}
                      footer={
                        <ProgressBar
                          value={unlockedGameCount}
                          max={PLAYABLE_GAME_CATALOG.length}
                          size="sm"
                          label="Games unlocked"
                        />
                      }
                    />
                    <StatTile
                      label="Tiers open"
                      value={unlockedReleasedTierCount}
                      suffix={`/ ${releasedTiers.length}`}
                      footer={
                        <ProgressBar
                          value={unlockedReleasedTierCount}
                          max={releasedTiers.length}
                          size="sm"
                          label="Tiers unlocked"
                        />
                      }
                    />
                    <StatTile
                      label="Daily challenges"
                      value={dailyCompleted}
                      suffix={`/ ${daily.length}`}
                      tone={
                        daily.length > 0 && dailyCompleted === daily.length
                          ? 'good'
                          : 'ink'
                      }
                      footer={
                        <button
                          type="button"
                          onClick={() => {
                            playUiSound('click');
                            setActiveTab('challenges');
                          }}
                          className="text-xs font-semibold text-brand-bright underline-offset-4 hover:underline"
                        >
                          View challenges
                        </button>
                      }
                    />
                  </div>
                }
              />
            )}

            {activeTab === 'leaderboards' && (
              <ScoresTab
                supabaseService={supabaseService}
                accessToken={session?.access_token}
                games={PLAYABLE_GAME_CATALOG}
                bests={records.bests}
                unlockedTiers={unlockedTiers}
                unlockedGames={unlockedGames}
                onPlayGame={gameId => void handleGameSelect(gameId)}
              />
            )}

            {activeTab === 'challenges' && (
              <div className="mx-auto max-w-3xl">
                <DailyChallenges challengeService={challengeService} />
              </div>
            )}

            {activeTab === 'achievements' && (
              <AchievementPanel achievementService={achievementService} />
            )}

            {activeTab === 'profile' && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(320px,0.85fr)_minmax(0,1.6fr)]">
                <UserProfile userService={userService} />
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <DailyChallenges challengeService={challengeService} />
                  <AchievementPanel achievementService={achievementService} />
                  <AnalyticsOverview analyticsOwnerId={session?.user.id} />
                </div>
              </div>
            )}
          </div>
        ) : audioManager ? (
          <ThemedGameCanvas
            key={selectedGameId}
            game={currentGame}
            currencyService={currencyService}
            audioManager={audioManager}
            achievementService={achievementService}
            analyticsOwnerId={session?.user.id}
            onGameEnd={handleGameEnd}
            onExit={handleBackToHub}
            notice={
              notifications.length > 0 && (
                <HubNotifications
                  place="bar"
                  notifications={notifications}
                  onDismiss={dismissNotification}
                />
              )
            }
            nextGame={
              nextGame && (
                <NextGameOffer
                  entry={nextGame}
                  coins={currentCoins}
                  busy={gettingNext}
                  onGet={() => void getNextGame(nextGame)}
                />
              )
            }
          />
        ) : (
          <div className="flex items-center justify-center gap-3 py-24 text-sm text-ink-muted">
            <span className="loading-spinner h-5 w-5" />
            Starting the audio engine…
          </div>
        )}
      </main>

      {saveGate.gate && session && showHub && (
        <SaveGate
          gate={saveGate.gate}
          onClose={saveGate.close}
          onRetry={saveGate.retry}
          onPlayHere={saveGate.playHere}
          onAnswerOffer={saveGate.answerOffer}
          onPick={side => void saveGate.pick(side)}
        />
      )}
      {opening && (
        <GameLoadDialog
          title={playingTitle(opening.gameId)}
          failed={opening.failed}
          onRetry={() => void openGame(opening.gameId)}
          onCancel={cancelOpening}
        />
      )}
      {unlockRequest && session && showHub && (
        <UnlockDialog
          request={unlockRequest}
          coins={currentCoins}
          onConfirm={confirmUnlock}
          onClose={() => setUnlockRequest(null)}
        />
      )}
      {newPrice && session && (
        <AccessibleDialog
          titleId="new-price-title"
          testId="new-price"
          onClose={dismissNewPrice}
          className="w-full max-w-md rounded-panel border border-line bg-surface p-6 shadow-pop"
        >
          <h2 id="new-price-title" className="text-xl font-bold text-ink">
            The price has changed
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {purchaseName(newPrice)} now costs {formatCoins(newPrice.cost)}{' '}
            coins. Nothing has been spent on it. Do you still want it?
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button
              variant="coin"
              disabled={currentCoins < newPrice.cost}
              onClick={() => void buy(newPrice)}
            >
              Unlock for {formatCoins(newPrice.cost)}
            </Button>
            <Button variant="ghost" onClick={dismissNewPrice}>
              Not now
            </Button>
          </div>
        </AccessibleDialog>
      )}
      {showOnboarding && (
        <OnboardingOverlay onClose={() => setShowOnboarding(false)} />
      )}
      {showAudioSettings && audioManager && (
        <AudioSettings
          audioManager={audioManager}
          isOpen={showAudioSettings}
          onClose={() => setShowAudioSettings(false)}
        />
      )}
      {showAuthModal && (
        <AuthModal
          open={showAuthModal}
          // Written the first time anyone signs in on this device, and kept
          // after they sign out.
          initialMode={readDevice('hacktivate-session-owner') ? 'signin' : 'signup'}
          onClose={() => setShowAuthModal(false)}
          onMagicLink={handleEmailSignIn}
          onPasswordSignIn={(email, password) =>
            signInWithPassword(email, password)
          }
          onPasswordSignUp={(email, password, username) =>
            signUpWithPassword(email, password, username)
          }
          onResendEmail={resendEmail}
          onClearMessages={clearAuthMessages}
          loading={authLoading}
          error={authError}
          emailSentMode={emailSentMode}
          pendingEmail={pendingEmail}
        />
      )}
    </div>
  );
}

// ===== src/components/arcade/ArcadeHub.tsx =====
'use client';

import dynamic from 'next/dynamic';
import { useState, useEffect, useCallback, useRef } from 'react';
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
import { SyncStatus } from './SyncStatus';
import { AccountLoading, AuthUnavailable, SignInGate } from './HubGate';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { MenuItem } from '@/components/ui/Menu';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatTile } from '@/components/ui/StatTile';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useArcadeUnlockState } from '@/hooks/useArcadeUnlockState';
import { useArcadeSupabaseSync, type SyncEvents } from '@/hooks/useArcadeSupabaseSync';
import { useArcadeRunRecorder } from '@/hooks/useArcadeRunRecorder';
import { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';
import { useDailyChallengeRollover } from '@/hooks/useDailyChallengeRollover';
import { isDailyMultiplierActive } from '@/lib/challenges';
import { AVAILABLE_GAMES } from '@/data/Games';
import {
  PLAYABLE_GAME_CATALOG,
  hasImplementedGamesInTier,
  isGameImplemented,
} from '@/lib/gameCatalog';
import {
  DEFAULT_UNLOCKED_GAME_IDS,
  getTierUnlockCost,
  isDefaultUnlockedGame,
  isGameUnlocked,
} from '@/lib/unlocks';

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

const LeaderboardsTab = dynamic(
  () => import('./LeaderboardsTab').then(module => module.LeaderboardsTab),
  { ssr: false }
);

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
  'hacktivate-supabase-sync-outbox-v1',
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
  const runWhileHydratingRef = useRef<(callback: () => void) => void>(callback => {
    callback();
  });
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
  const addNotification = useCallback((type: 'achievement' | 'challenge' | 'levelup', title: string, message: string) => {
    const notification = {
      id: `${Date.now()}-${Math.random()}`,
      type,
      title,
      message,
      timestamp: new Date()
    };
    
    setNotifications(prev => [notification, ...prev.slice(0, 4)]); // Keep only 5 notifications
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== notification.id));
    }, 5000);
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

  useEffect(() => {
    if (!session && !showHub) {
      setShowHub(true);
      setCurrentGame(null);
      setSelectedGameId(null);
      setActiveTab('games');
      audioManagerRef.current?.stopHubMusicRotation();
      audioManagerRef.current?.stopMusic(0.2);
    }
  }, [session, showHub]);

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

  const {
    unlockedTiers,
    unlockedGames,
    unlocksRef,
    saveUnlockState,
  } = useArcadeUnlockState({
    achievementService,
    schedulePlayerSync: schedulePlayerSyncAdapter,
  });

  const resetLocalState = useCallback(() => {
    runWhileHydratingRef.current(() => {
      LOCAL_STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
      currencyService.resetCoins();
      saveUnlockState([0], Array.from(DEFAULT_UNLOCKED_GAME_IDS), { sync: false });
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
    pendingSyncCount,
    isSyncingPending,
    isAccountHydrating,
    isBrowserOffline,
    syncDiagnostics,
    isHydratingRef,
    runWhileHydrating,
    schedulePlayerSync,
    queueSyncOperation,
    retryPendingSyncs,
    reconcileTrustedBalance,
    pushGameSave,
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
    applySessionResult,
    reportRejected,
    reportProblem,
    unlockAchievements,
    problem,
    dismissProblem,
  } = useArcadeRunRecorder({
    session,
    supabaseService,
    achievementService,
    challengeService,
    currencyService,
    userService,
    runWhileHydrating,
    reconcileTrustedBalance,
    queueSyncOperation,
    notify: addNotification,
    playSound: playUiSound,
  });
  const announceUnlockAchievements = useCallback(
    (ids: string[]) => {
      unlockAchievements(ids, reward => `+${reward} coins`);
    },
    [unlockAchievements]
  );
  syncEventsRef.current = {
    onSessionRecorded: applySessionResult,
    onSessionRejected: reportRejected,
    onAchievementsGranted: announceUnlockAchievements,
  };

  useEffect(() => {
    if (!session || isAccountHydrating || !showHub) {
      return;
    }

    const warmGameIds = Array.from(
      new Set([...DEFAULT_UNLOCKED_GAME_IDS, ...unlockedGames])
    ).filter(isGameImplemented);

    if (warmGameIds.length === 0) {
      return;
    }

    const warmGames = () => {
      void gameLoader.preloadGames(warmGameIds);
    };

    if ('requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(warmGames, { timeout: 2500 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timeoutId = setTimeout(warmGames, 1200);
    return () => clearTimeout(timeoutId);
  }, [isAccountHydrating, session, showHub, unlockedGames]);

  useEffect(() => {
    currencyService.init();
    challengeService.init();
    achievementService.init();
    userService.init();

    setCurrentCoins(currencyService.getCurrentCoins());

    let lastCoins = currencyService.getCurrentCoins();
    const unsubscribe = currencyService.onCoinsChanged((newCoins) => {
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
    const unsubscribe = challengeService.onChallengesChanged((next) => {
      setChallenges(next);
    });
    return unsubscribe;
  }, [challengeService]);

  useEffect(() => {
    currencyService.setBonusMultiplier(
      isDailyMultiplierActive(challenges) ? ECONOMY.DAILY_CHALLENGE_MULTIPLIER : 1
    );
  }, [challenges, currencyService]);

  useEffect(() => {
    const seen = localStorage.getItem('hacktivate-onboarding-shown');
    if (!seen) {
      setShowOnboarding(true);
      localStorage.setItem('hacktivate-onboarding-shown', 'true');
    }
  }, []);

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

  const handleGameSelect = async (gameId: string) => {
    try {
      if (!requireSignedIn()) return;
      const manager = await ensureAudioInitialized();
      manager.playSound('click');
      if (!isGameImplemented(gameId)) return;
      if (!isGameUnlocked(gameId, unlockedTiers, unlockedGames)) return;
      const game = await gameLoader.loadGame(gameId);
      if (game) {
        setCurrentGame(game);
        setSelectedGameId(gameId);
        setShowHub(false);

        // Stop hub rotation and transition to game-specific music
        manager.stopHubMusicRotation();
        manager.playGameMusic(gameId, 'primary', 2.0);
      }
    } catch (error) {
      console.error('Failed to load game:', error);
    }
  };

  /**
   * True when the server answered and refused or could not do the unlock, so it
   * must not be applied locally. False when it could not be reached at all.
   */
  const handleUnlockRefusal = (
    error: unknown,
    operation: Parameters<typeof queueSyncOperation>[0]
  ) => {
    if (!(error instanceof TrustedProgressionRequestError)) return false;
    if ([400, 404, 409, 413, 422].includes(error.status)) {
      reportProblem(error.message);
    } else {
      queueSyncOperation(operation);
      reportProblem('The server is busy. Your unlock will be retried.');
    }
    return true;
  };

  const handleTierUnlock = async (tier: number, cost: number) => {
    if (!requireSignedIn()) return;
    if (!hasImplementedGamesInTier(tier)) return;

    const applyLocalUnlock = () => {
      if (currencyService.spendCoins(cost, `unlock_tier_${tier}`)) {
        if (!unlockedTiers.includes(tier)) {
          playUiSound('unlock');
          const newTiers = [...unlockedTiers, tier].sort((a, b) => a - b);
          saveUnlockState(newTiers, unlockedGames);
          addNotification('achievement', 'Tier Unlocked!', `Tier ${tier} is now open`);
        }
      }
    };

    if (supabaseService && session?.access_token) {
      try {
        const result = await supabaseService.unlockTierTrusted(tier, {
          accessToken: session.access_token,
        });
        playUiSound('unlock');
        reconcileTrustedBalance(result.balance);
        saveUnlockState(result.unlockedTiers, result.unlockedGames);
        addNotification('achievement', 'Tier Unlocked!', `Tier ${tier} is now open`);
        announceUnlockAchievements(result.achievementIds ?? []);
      } catch (error) {
        console.warn('Trusted tier unlock failed:', error);
        const operation = { kind: 'trusted-tier-unlock' as const, payload: { tier } };
        if (handleUnlockRefusal(error, operation)) return;
        queueSyncOperation(operation);
        applyLocalUnlock();
      }
      return;
    }

    queueSyncOperation({
      kind: 'trusted-tier-unlock',
      payload: { tier },
    });
    applyLocalUnlock();
  };

  const handleGameUnlock = async (gameId: string, cost: number) => {
    if (!requireSignedIn()) return;
    const game = AVAILABLE_GAMES.find(g => g.id === gameId);
    if (!game) return;
    if (!isGameImplemented(gameId)) return;
    if (!unlockedTiers.includes(game.tier)) return;
    if (unlockedGames.includes(gameId) || isDefaultUnlockedGame(gameId)) return;

    const applyLocalUnlock = () => {
      if (currencyService.spendCoins(cost, `unlock_${gameId}`)) {
        playUiSound('unlock');
        const newGames = [...unlockedGames, gameId];
        saveUnlockState(unlockedTiers, newGames);
        addNotification('achievement', 'Game Unlocked!', `${game.title} is now available`);
      }
    };

    if (supabaseService && session?.access_token) {
      try {
        const result = await supabaseService.unlockGameTrusted(gameId, {
          accessToken: session.access_token,
        });
        playUiSound('unlock');
        reconcileTrustedBalance(result.balance);
        saveUnlockState(result.unlockedTiers, result.unlockedGames);
        addNotification('achievement', 'Game Unlocked!', `${game.title} is now available`);
        announceUnlockAchievements(result.achievementIds ?? []);
      } catch (error) {
        console.warn('Trusted game unlock failed:', error);
        const operation = { kind: 'trusted-game-unlock' as const, payload: { gameId } };
        if (handleUnlockRefusal(error, operation)) return;
        queueSyncOperation(operation);
        applyLocalUnlock();
      }
      return;
    }

    queueSyncOperation({
      kind: 'trusted-game-unlock',
      payload: { gameId },
    });
    applyLocalUnlock();
  };

  const leaveGame = () => {
    // Leaving a game is a natural save point — mirror any changed local
    // save (e.g. the Dungeon Crawl roster) to the cloud.
    if (selectedGameId) {
      pushGameSave(selectedGameId);
    }
    setShowHub(true);
    setCurrentGame(null);
    setSelectedGameId(null);
    setActiveTab('games');

    // Return to hub music with auto-rotation
    if (audioInitializedRef.current) {
      audioManagerRef.current?.startHubMusicRotation(4);
    }
  };

  const handleBackToHub = () => {
    playUiSound('click');
    // Leaving mid-run records it, exactly as "End run" would.
    const game = currentGame;
    if (selectedGameId && game?.finishRun && !game.isGameOver?.()) {
      if ((game.getScore?.().timePlayedMs ?? 0) > 0) {
        game.finishRun();
        const result = game.getScore?.();
        if (result) recordRun(selectedGameId, result);
      }
    }
    leaveGame();
  };

  const handleGameEnd = (gameData?: GameScore) => {
    if (!gameData || !selectedGameId) return;
    if (!session?.access_token || !supabaseService) {
      setShowAuthModal(true);
      leaveGame();
      return;
    }

    recordRun(selectedGameId, gameData);
    // A finished session is a save point for games with cloud-synced saves.
    pushGameSave(selectedGameId);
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
  const showAccountLoading = authLoading || (!!session && isAccountHydrating);

  const releasedTiers = Array.from(new Set(PLAYABLE_GAME_CATALOG.map(g => g.tier))).sort(
    (a, b) => a - b
  );
  const nextTierToUnlock = releasedTiers.find(t => t !== 0 && !unlockedTiers.includes(t));
  const nextUnlockMessage =
    nextTierToUnlock != null
      ? `Next tier unlock: ${getTierUnlockCost(nextTierToUnlock)} coins (Tier ${nextTierToUnlock})`
      : 'All released tiers unlocked';
  const daily = challenges.filter(c => c.type === 'daily');
  const dailyCompleted = daily.filter(c => c.completed).length;
  const unlockedReleasedTierCount = releasedTiers.filter(tier => unlockedTiers.includes(tier)).length;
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
        showTabs={showHub && !showAuthGate && !showAuthUnavailable && !showAccountLoading}
        inGame={!showHub}
        onBackToHub={handleBackToHub}
        signedIn={!!session}
        authDisabled={authDisabled}
        playerName={welcomeName}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={() => signOut()}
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
              pendingCount={pendingSyncCount}
              isSyncing={isSyncingPending}
              isOffline={isBrowserOffline}
              diagnostics={syncDiagnostics}
              onRetry={() => {
                void retryPendingSyncs();
              }}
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

      <HubNotifications
        notifications={notifications}
        onDismiss={id =>
          setNotifications(previous => previous.filter(entry => entry.id !== id))
        }
      />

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
        {showAccountLoading ? (
          <AccountLoading />
        ) : showAuthUnavailable ? (
          <AuthUnavailable />
        ) : showAuthGate ? (
          <SignInGate onOpenAuth={() => setShowAuthModal(true)} authError={authError} />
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
                  <span className="font-semibold">Local {offer.title} save found.</span>{' '}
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
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatTile
                    label="Balance"
                    value={formatCoins(currentCoins)}
                    suffix="coins"
                    tone="coin"
                    footer={
                      <div className="text-xs text-ink-faint">{nextUnlockMessage}</div>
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
                      daily.length > 0 && dailyCompleted === daily.length ? 'good' : 'ink'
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

                <GameLibrary
                  games={AVAILABLE_GAMES}
                  unlockedTiers={unlockedTiers}
                  unlockedGames={unlockedGames}
                  currentCoins={currentCoins}
                  activity={gameActivity}
                  onGameSelect={handleGameSelect}
                  onTierUnlock={handleTierUnlock}
                  onGameUnlock={handleGameUnlock}
                />
              </div>
            )}

            {activeTab === 'leaderboards' && (
              <LeaderboardsTab
                supabaseService={supabaseService}
                signedIn={!!session}
                authDisabled={authDisabled}
                games={PLAYABLE_GAME_CATALOG}
                unlockedTiers={unlockedTiers}
                unlockedGames={unlockedGames}
                onPlayGame={gameId => void handleGameSelect(gameId)}
                onRequestSignIn={() => setShowAuthModal(true)}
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
            game={currentGame}
            currencyService={currencyService}
            audioManager={audioManager}
            achievementService={achievementService}
            analyticsOwnerId={session?.user.id}
            onGameEnd={handleGameEnd}
            onExit={handleBackToHub}
          />
        ) : (
          <div className="flex items-center justify-center gap-3 py-24 text-sm text-ink-muted">
            <span className="loading-spinner h-5 w-5" />
            Starting the audio engine…
          </div>
        )}
      </main>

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
          onClose={() => setShowAuthModal(false)}
          onMagicLink={handleEmailSignIn}
          onPasswordSignIn={(email, password) => signInWithPassword(email, password)}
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

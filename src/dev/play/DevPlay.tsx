'use client';

// DEV-ONLY: play any registered game in the real run shell without signing in.
//
//   /dev/play              pick a game
//   /dev/play?game=snake   play it (add &music=0 for effects only)
//
// Same ThemedGameCanvas, AudioManager and InputManager as the hub. Services are
// the local (localStorage) ones: nothing talks to Supabase or any API. Under
// the cabinet it reports what the server would have made of each run.
//
// Reachable only through the generated src/app/dev/play/page.tsx, which
// scripts/sync-dev-routes.js removes before type-check, lint and build.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioSettings } from '@/components/arcade/AudioSettings';
import { HubHeader } from '@/components/arcade/HubHeader';
import { ThemedGameCanvas } from '@/components/arcade/ThemedGameCanvas';
import { AVAILABLE_GAMES } from '@/data/Games';
import { GAME_DEFINITIONS, getGameDefinition } from '@/games/definitions';
import { gameLoader } from '@/games/registry';
import { TIER_LABELS } from '@/lib/constants';
import type { GameModule, GameScore } from '@/lib/types';
import { AchievementService } from '@/services/AchievementService';
import { AudioManager } from '@/services/AudioManager';
import { CurrencyService } from '@/services/CurrencyService';
import { SYNCED_GAME_SAVES } from '@/services/GameSaveSync';
import { currentSaveOwner } from '@/games/shared/save/GameSave';
import { reviewRun, type RunReview } from './reviewRun';

interface Session {
  game: GameModule;
  audio: AudioManager;
  currency: CurrencyService;
  achievements: AchievementService;
}

declare global {
  interface Window {
    /** For scripted checks of the page. */
    __play?: {
      game: GameModule;
      audio: AudioManager;
      errors: string[];
      runs: RunReview[];
    };
  }
}

const noop = () => {};
const goTo = (query: string) => window.location.assign(`/dev/play${query}`);

/** `?pad=1` gives any game the shell's touch pad, to check that layout. */
const forceTouchPad = (id: string) => {
  const definition = GAME_DEFINITIONS[id];
  if (!definition) return;
  GAME_DEFINITIONS[id] = {
    ...definition,
    touch: {
      stick: 'full',
      buttons: [
        { code: 'Space', label: 'Jump' },
        { code: 'KeyX', label: 'Act' },
        { code: 'KeyZ', label: 'Alt' },
        { code: 'KeyC', label: 'Swap' },
      ],
    },
  };
};

function Picker({ missing }: { missing: string | null }) {
  const registered = new Set(gameLoader.getAvailableGames());
  const tiers = Array.from(new Set(AVAILABLE_GAMES.map(g => g.tier))).sort();
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-8 text-ink">
      <h1 className="font-display text-2xl font-bold">Play any game</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Local only: no sign-in, no network. {registered.size} of{' '}
        {AVAILABLE_GAMES.length} games are registered.
      </p>
      {missing && (
        <p role="alert" className="mt-3 text-sm font-semibold text-bad">
          “{missing}” is not a registered game.
        </p>
      )}
      {tiers.map(tier => (
        <section key={tier} className="mt-6">
          <h2 className="font-display text-sm font-bold text-ink-muted">
            Tier {tier} · {TIER_LABELS[tier]}
          </h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AVAILABLE_GAMES.filter(g => g.tier === tier).map(g => (
              <li key={g.id}>
                {registered.has(g.id) ? (
                  <a
                    href={`/dev/play?game=${g.id}`}
                    className="block rounded-control border border-line bg-surface px-3 py-2 text-sm font-semibold hover:border-line-strong hover:bg-surface-2"
                  >
                    {g.title}
                  </a>
                ) : (
                  <span className="block rounded-control border border-dashed border-line px-3 py-2 text-sm text-ink-faint">
                    {g.title} (not registered)
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

function RunReport({ run }: { run: RunReview }) {
  return (
    <div data-testid="dev-run-report" className="space-y-1">
      <p>
        <span className="text-ink-faint">Last run: </span>
        score {run.score.toLocaleString()} · pickups {run.pickups} ·{' '}
        {(run.timePlayedMs / 1000).toFixed(1)}s · {run.coins} coins
      </p>
      {run.serverCoins !== null && (
        <p className={run.serverCoins === run.coins ? 'text-good' : 'font-semibold text-bad'}>
          Server would pay {run.serverCoins} coins
          {run.serverCoins === run.coins ? '' : ` (shown ${run.coins})`}
        </p>
      )}
      <p className={run.rejection ? 'font-semibold text-bad' : 'text-good'}>
        {run.rejection
          ? `Server would reject: ${run.rejection}`
          : 'Server would accept it'}
      </p>
      <p>
        <span className="text-ink-faint">Metrics: </span>
        {Object.entries(run.metrics)
          .map(([key, value]) => `${key}=${value}`)
          .join(', ') || 'none'}
      </p>
      <p>
        <span className="text-ink-faint">Unlocks: </span>
        {run.unlocked.join(', ') || 'none'}
      </p>
      {run.unsentMetrics.length > 0 && (
        <p className="text-warn">
          Achievements wait on metrics this run did not send:{' '}
          {run.unsentMetrics.join(', ')}
        </p>
      )}
    </div>
  );
}

function Cabinet({ session }: { session: Session }) {
  const { game, audio, currency, achievements } = session;
  const id = game.manifest.id;
  const [runs, setRuns] = useState<RunReview[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [showAudio, setShowAudio] = useState(false);
  const audioStarted = useRef<Promise<void> | null>(null);
  const save = SYNCED_GAME_SAVES.find(entry => entry.gameId === id);

  // Audio may only start from a gesture, exactly as in the hub.
  const startAudio = useCallback(() => {
    audioStarted.current ??= audio.init().then(() => {
      if (new URLSearchParams(window.location.search).get('music') !== '0') {
        audio.playGameMusic(id, 'primary', 2);
      }
    });
    return audioStarted.current;
  }, [audio, id]);

  useEffect(() => {
    const start = () => void startAudio();
    window.addEventListener('pointerdown', start, { capture: true });
    window.addEventListener('keydown', start, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', start, { capture: true });
      window.removeEventListener('keydown', start, { capture: true });
      audio.stopMusic();
    };
  }, [audio, startAudio]);

  useEffect(() => {
    const note = (message: string) =>
      setErrors(list => [...list.slice(-9), message]);
    const onError = (e: ErrorEvent) => note(e.message);
    const onRejection = (e: PromiseRejectionEvent) => note(String(e.reason));
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    window.__play = { game, audio, errors, runs };
    return () => {
      delete window.__play;
    };
  }, [game, audio, errors, runs]);

  const onGameEnd = useCallback(
    (result?: GameScore) => {
      if (result) setRuns(list => [...list, reviewRun(id, result)]);
    },
    [id]
  );

  const lastRun = runs[runs.length - 1];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-canvas px-4 pb-16 text-ink">
      <HubHeader
        activeTab="games"
        onTabChange={noop}
        showTabs={false}
        inGame
        onBackToHub={() => goTo('')}
        signedIn={false}
        authDisabled
        playerName="Dev"
        onOpenAuth={noop}
        onSignOut={noop}
        onOpenHelp={noop}
        onOpenAudio={() => void startAudio().then(() => setShowAudio(true))}
      />
      <main className="mx-auto max-w-7xl">
        <ThemedGameCanvas
          game={game}
          currencyService={currency}
          audioManager={audio}
          achievementService={achievements}
          onGameEnd={onGameEnd}
          onExit={() => goTo('')}
        />

        <section
          aria-label="Developer panel"
          className="mx-auto mt-4 max-w-5xl space-y-2 rounded-panel border border-dashed border-line bg-surface p-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Switch game"
              value={id}
              onChange={e => goTo(`?game=${e.target.value}`)}
              className="h-8 rounded-control border border-line bg-surface-2 px-2 font-semibold"
            >
              {gameLoader.getAvailableGames().map(other => (
                <option key={other} value={other}>
                  {other}
                </option>
              ))}
            </select>
            <span className="text-ink-faint">
              {getGameDefinition(id)?.touch === 'native'
                ? 'touch: native'
                : 'touch: shell pad'}
            </span>
            {save && (
              <button
                type="button"
                className="rounded-control border border-line px-2 py-1 font-semibold hover:bg-surface-2"
                onClick={() => {
                  localStorage.removeItem(
                    save.storageKeyFor(currentSaveOwner())
                  );
                  window.location.reload();
                }}
              >
                Clear this game’s save
              </button>
            )}
          </div>
          {lastRun && <RunReport run={lastRun} />}
          {errors.map((message, i) => (
            <p key={i} role="alert" className="font-semibold text-bad">
              {message}
            </p>
          ))}
        </section>
      </main>

      {showAudio && (
        <AudioSettings
          audioManager={audio}
          achievementService={achievements}
          isOpen={showAudio}
          onClose={() => setShowAudio(false)}
        />
      )}
    </div>
  );
}

export default function DevPlay() {
  const [session, setSession] = useState<Session | null>(null);
  const [picker, setPicker] = useState<{ missing: string | null } | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get('game');
    if (!id || !gameLoader.getAvailableGames().includes(id)) {
      setPicker({ missing: id });
      return;
    }
    if (query.get('pad') === '1') forceTouchPad(id);
    let cancelled = false;
    void gameLoader.loadGame(id).then(game => {
      if (cancelled) return;
      if (!game) {
        setPicker({ missing: id });
        return;
      }
      const currency = new CurrencyService();
      currency.init();
      const achievements = new AchievementService();
      achievements.init();
      setSession({
        game,
        currency,
        achievements,
        audio: new AudioManager(),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (picker) return <Picker missing={picker.missing} />;
  if (!session) {
    return <p className="p-8 text-sm text-ink-muted">Loading game…</p>;
  }
  return <Cabinet session={session} />;
}

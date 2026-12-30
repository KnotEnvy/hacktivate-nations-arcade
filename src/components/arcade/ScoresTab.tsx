// ===== src/components/arcade/ScoresTab.tsx =====
'use client';

// The player's own best scores, and the public leaderboards under them only
// when the server says they are switched on.

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/Panel';
import { isTierUnlocked } from '@/lib/unlocks';
import type { GameManifest } from '@/lib/types';
import { formatCoins } from '@/lib/utils';
import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import { LeaderboardsTab } from './LeaderboardsTab';

export function ScoresTab({
  supabaseService,
  accessToken,
  games,
  bests,
  unlockedTiers,
  unlockedGames,
  onPlayGame,
  guest,
}: {
  supabaseService: SupabaseArcadeService | null;
  accessToken?: string;
  games: GameManifest[];
  /** What this device and the loaded account already know. */
  bests: Record<string, number>;
  unlockedTiers: number[];
  unlockedGames: string[];
  onPlayGame: (gameId: string) => void;
  /** No account: only what this browser holds, and nothing is asked for. */
  guest?: boolean;
}) {
  const [account, setAccount] = useState<{
    publicBoards: boolean;
    bests: Record<string, number>;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabaseService || !accessToken) return;
    let active = true;
    setFailed(false);
    supabaseService
      .fetchOwnScores({ accessToken })
      .then(result => active && setAccount(result))
      .catch(error => {
        console.warn('Scores could not be loaded:', error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [accessToken, attempt, supabaseService]);

  const rows = useMemo(
    () =>
      games
        .map(game => ({
          game,
          score: Math.max(account?.bests[game.id] ?? 0, bests[game.id] ?? 0),
        }))
        .filter(row => row.score > 0),
    [account, bests, games]
  );

  return (
    <div className="space-y-6">
      <section className="mx-auto max-w-3xl" aria-labelledby="own-bests" data-testid="own-bests">
        <h2 id="own-bests" className="font-display text-2xl font-bold text-ink">
          Your best scores
        </h2>
        {failed && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3 text-sm text-ink-muted"
          >
            <span>Your account&rsquo;s scores couldn&rsquo;t be loaded.</span>
            <Button size="sm" variant="secondary" onClick={() => setAttempt(n => n + 1)}>
              Try again
            </Button>
          </div>
        )}
        {guest && (
          <p className="mt-1 text-sm text-ink-muted">Kept in this browser only.</p>
        )}
        {rows.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title={guest || account || failed ? 'No scores yet' : 'Loading your scores…'}
              description={
                guest || account || failed
                  ? 'Finish a run and your best shows up here.'
                  : undefined
              }
              icon={<Icon name="trophy" size={22} />}
            />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[color:var(--color-line)] overflow-hidden rounded-panel border border-line bg-surface">
            {rows.map(({ game, score }) => {
              const owned =
                isTierUnlocked(game.tier, unlockedTiers) && unlockedGames.includes(game.id);
              return (
                <li key={game.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                  <span className="relative h-10 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                    <Image
                      src={game.thumbnail}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                    {game.title}
                  </span>
                  <span className="tabular font-display text-lg font-bold text-coin">
                    {formatCoins(score)}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!owned}
                    aria-label={`Play ${game.title}`}
                    onClick={() => onPlayGame(game.id)}
                  >
                    <Icon name="play" size={13} />
                    <span className="max-sm:hidden">Play</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {account?.publicBoards && supabaseService && accessToken && (
        <LeaderboardsTab
          supabaseService={supabaseService}
          accessToken={accessToken}
          games={games}
          unlockedTiers={unlockedTiers}
          unlockedGames={unlockedGames}
          onPlayGame={onPlayGame}
        />
      )}
    </div>
  );
}

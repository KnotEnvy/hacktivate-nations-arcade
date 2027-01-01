// ===== src/components/arcade/GameLibrary.tsx =====
'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Chip, Tag } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/Panel';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { GameCard } from './GameCard';
import { neighbour } from './gridNavigation';
import { TIER_LABELS } from '@/lib/constants';
import { getTierUnlockCost, type Starter } from '@/lib/unlocks';
import type { ResumePoint } from '@/lib/resume';
import type { GameManifest } from '@/lib/types';
import {
  EMPTY_FILTERS,
  buildGameEntries,
  countByStatus,
  filterEntries,
  groupByTier,
  listCategories,
  pickFeatured,
  type GameEntry,
  type LibraryFilters,
  type StatusFilter,
  type TierGroup,
} from '@/lib/gameLibrary';
import { formatCoins } from '@/lib/utils';

interface GameLibraryProps {
  games: GameManifest[];
  unlockedTiers: number[];
  unlockedGames: string[];
  starterGame: Starter;
  currentCoins: number;
  /** Play history keyed by game id, used for the featured card. */
  activity?: Record<string, { plays: number; lastPlayed: number }>;
  /** Saves and scores the featured card can lead with. */
  resumes?: Record<string, ResumePoint>;
  bests?: Record<string, number>;
  /** Held by the hub so they are still set after leaving a game. */
  filters?: LibraryFilters;
  onFiltersChange?: (filters: LibraryFilters) => void;
  /** Sits between the featured card and the shelves. */
  belowFeatured?: ReactNode;
  /** A game is likely to be opened next: worth fetching its code. */
  onWarm?: (gameId: string) => void;
  onGameSelect: (gameId: string) => void;
  onTierUnlock: (tier: number, cost: number) => void;
  onGameUnlock: (gameId: string, cost: number) => void;
  /** A game whose tier is still shut: both are bought, for one total. */
  onUnlockBoth?: (entry: GameEntry) => void;
  /** Set for a guest: games above the free tier say they need an account. */
  onNeedAccount?: (what: string) => void;
}

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ready', label: 'Ready to play' },
  { id: 'locked', label: 'Locked' },
  { id: 'coming-soon', label: 'In development' },
];

const relativeDay = (timestamp: number): string => {
  const days = Math.floor((Date.now() - timestamp) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  return 'a while back';
};

/* -------------------------------------------------------------------------- */

function FeaturedGame({
  entry,
  onPlay,
  onUnlock,
  onNeedAccount,
}: {
  entry: GameEntry;
  onPlay: (gameId: string) => void;
  onUnlock: (gameId: string, cost: number) => void;
  onNeedAccount?: (what: string) => void;
}) {
  const { game, status, plays, lastPlayed, resume, best } = entry;
  const returning = plays > 0;
  const eyebrow =
    status === 'playable'
      ? resume
        ? 'Where you left off'
        : returning || best > 0
          ? 'Jump back in'
          : 'Start here'
      : 'Next unlock';
  const playLabel = resume
    ? `Continue: ${resume.where}`
    : best > 0
      ? `Play again · beat ${best.toLocaleString('en')}`
      : returning
        ? 'Play again'
        : 'Play now';

  return (
    <section
      data-testid="library-featured"
      className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel"
    >
      <div className="grid gap-0 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="relative aspect-[2/1] overflow-hidden md:aspect-auto md:min-h-[280px]">
          <Image
            src={game.thumbnail}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 640px"
            className="object-cover"
            priority
          />
          <div
            aria-hidden
            // Only the edge that meets the words is faded.
            className="absolute inset-0 bg-gradient-to-t from-surface via-transparent via-35% to-transparent md:bg-gradient-to-r md:from-transparent md:from-70% md:via-surface/60 md:via-90% md:to-surface"
          />
        </div>

        <div className="flex flex-col justify-center gap-4 p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-bright">
              {eyebrow}
            </span>
            {game.category && <Tag tone="neutral">{game.category}</Tag>}
            <Tag tone="quiet">
              Tier {game.tier} · {TIER_LABELS[game.tier] ?? 'Arcade'}
            </Tag>
          </div>

          <div>
            <h3 className="font-display text-3xl font-bold leading-tight text-ink md:text-4xl">
              {game.title}
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
              {game.description ?? game.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {status === 'playable' ? (
              <Button size="lg" data-testid="featured-play" onClick={() => onPlay(game.id)}>
                <Icon name="play" size={16} />
                {playLabel}
              </Button>
            ) : status === 'tier-locked' && onNeedAccount ? (
              <Button size="lg" variant="secondary" onClick={() => onNeedAccount(game.title)}>
                <Icon name="lock" size={16} />
                Sign up to unlock
              </Button>
            ) : (
              <Button
                size="lg"
                variant="coin"
                onClick={() => onUnlock(game.id, entry.unlockCost)}
              >
                <Icon name="coin" size={16} />
                Unlock for {formatCoins(entry.unlockCost)}
              </Button>
            )}
            {returning && lastPlayed > 0 && (
              <span className="text-xs text-ink-faint">
                {plays} {plays === 1 ? 'run' : 'runs'} · last played{' '}
                {relativeDay(lastPlayed)}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

function TierHeader({
  group,
  currentCoins,
  onTierUnlock,
  onNeedAccount,
}: {
  group: TierGroup;
  currentCoins: number;
  onTierUnlock: (tier: number, cost: number) => void;
  onNeedAccount?: (what: string) => void;
}) {
  const {
    tier,
    unlocked,
    hasReleasedGames,
    tierCost,
    nextGameCost,
    ownedCount,
    releasedCount,
  } = group;
  const canUnlock =
    !unlocked && tier !== 0 && hasReleasedGames && currentCoins >= tierCost;
  // Opened from its own button, which is then gone and focus with it: focus
  // goes on to the shelf's first card, unless the player has moved on. Never to
  // the card's button: it may buy at once, and a second Enter would press it.
  const headRef = useRef<HTMLDivElement>(null);
  const asked = useRef(0);
  const was = useRef(unlocked);
  useEffect(() => {
    const opened = unlocked && !was.current && Date.now() - asked.current < 60_000;
    was.current = unlocked;
    if (!opened || (document.activeElement && document.activeElement !== document.body)) return;
    const shelf = headRef.current?.closest('section');
    shelf
      ?.querySelector<HTMLElement>('[data-card]')
      ?.focus({ preventScroll: true });
  }, [unlocked]);

  return (
    <div
      ref={headRef}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
          {!unlocked && hasReleasedGames && (
            <span
              aria-hidden
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-muted"
            >
              <Icon name="lock" size={14} />
            </span>
          )}
          {TIER_LABELS[tier] ?? `Tier ${tier}`}
        </h3>
        <Tag tone={unlocked ? 'good' : 'quiet'}>
          {unlocked ? 'Open' : hasReleasedGames ? 'Locked' : 'In development'}
        </Tag>
        <span className="tabular whitespace-nowrap text-xs text-ink-faint">
          Tier {tier} · {ownedCount}/{releasedCount} unlocked
        </span>
        {releasedCount > 0 && (
          <ProgressBar
            value={ownedCount}
            max={releasedCount}
            size="sm"
            tone={ownedCount === releasedCount ? 'good' : 'brand'}
            label={`Tier ${tier} unlock progress`}
            className="w-20"
          />
        )}
      </div>

      <div className="flex items-center gap-3">
        {unlocked && hasReleasedGames && ownedCount < releasedCount && (
          <span className="tabular whitespace-nowrap text-xs text-ink-muted">
            Next game{' '}
            <span className="font-semibold text-coin">{formatCoins(nextGameCost)}</span>
          </span>
        )}
        {!unlocked && tier !== 0 && hasReleasedGames && onNeedAccount && (
          <Button
            size="sm"
            variant="secondary"
            data-testid={`tier-unlock-${tier}`}
            onClick={() => onNeedAccount(TIER_LABELS[tier] ?? `Tier ${tier}`)}
          >
            <Icon name="lock" size={13} />
            Needs a free account
          </Button>
        )}
        {!unlocked && tier !== 0 && !(hasReleasedGames && onNeedAccount) && (
          <Button
            size="sm"
            variant={canUnlock ? 'coin' : 'secondary'}
            data-testid={`tier-unlock-${tier}`}
            disabled={!canUnlock}
            // Still saving: the price fills as far as the coins go.
            className={
              !canUnlock && hasReleasedGames
                ? 'coin-meter text-ink-muted disabled:opacity-100'
                : undefined
            }
            style={
              !canUnlock && hasReleasedGames
                ? ({
                    '--meter': `${Math.round(Math.min(1, currentCoins / Math.max(1, tierCost)) * 100)}%`,
                  } as CSSProperties)
                : undefined
            }
            data-empty={currentCoins > 0 ? undefined : ''}
            onClick={() => {
              asked.current = Date.now();
              onTierUnlock(tier, tierCost);
            }}
          >
            {!hasReleasedGames ? (
              'Coming soon'
            ) : (
              <>
                <Icon name={canUnlock ? 'coin' : 'lock'} size={13} />
                {canUnlock
                  ? `Unlock tier · ${formatCoins(tierCost)}`
                  : `Need ${formatCoins(tierCost)} coins`}
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Arrow keys walk the shelves; Tab still works as usual. */
const walkShelves = (event: React.KeyboardEvent<HTMLDivElement>) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const from = (event.target as HTMLElement).closest('[data-card]');
  if (!from) return;
  const cards = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[data-card]')
  );
  const next = neighbour(
    cards.map(card => card.getBoundingClientRect()),
    cards.indexOf(from as HTMLElement),
    event.key
  );
  if (next === null) return;
  event.preventDefault();
  const primary = cards[next].querySelector<HTMLElement>(
    '[data-primary]:not(:disabled)'
  );
  (primary ?? cards[next]).focus();
};

export function GameLibrary({
  games,
  unlockedTiers,
  unlockedGames,
  starterGame,
  currentCoins,
  activity,
  resumes,
  bests,
  filters: heldFilters,
  onFiltersChange,
  belowFeatured,
  onWarm,
  onGameSelect,
  onTierUnlock,
  onGameUnlock,
  onUnlockBoth,
  onNeedAccount,
}: GameLibraryProps) {
  const [ownFilters, setOwnFilters] = useState<LibraryFilters>(EMPTY_FILTERS);
  const filters = heldFilters ?? ownFilters;
  const setFilters = (update: LibraryFilters | ((prev: LibraryFilters) => LibraryFilters)) => {
    const next = typeof update === 'function' ? update(filters) : update;
    setOwnFilters(next);
    onFiltersChange?.(next);
  };

  const entries = useMemo(
    () =>
      buildGameEntries(games, {
        unlockedTiers,
        unlockedGames,
        starterGame,
        currentCoins,
        activity,
        resumes,
        bests,
      }),
    [games, unlockedTiers, unlockedGames, starterGame, currentCoins, activity, resumes, bests]
  );

  const featured = useMemo(() => pickFeatured(entries), [entries]);
  const counts = useMemo(() => countByStatus(entries), [entries]);

  // Only the game the player will most likely press is fetched ahead of time.
  const likely = featured?.status === 'playable' ? featured.game.id : null;
  useEffect(() => {
    if (!likely || !onWarm) return;
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(() => onWarm(likely), 1200);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(() => onWarm(likely), { timeout: 2500 });
    return () => window.cancelIdleCallback(idle);
  }, [likely, onWarm]);
  const categories = useMemo(() => listCategories(entries), [entries]);

  const groups = useMemo(
    () =>
      groupByTier(
        filterEntries(entries, filters),
        entries,
        { unlockedTiers, unlockedGames, starterGame },
        getTierUnlockCost
      ),
    [entries, filters, unlockedTiers, unlockedGames, starterGame]
  );

  const matchCount = groups.reduce((total, group) => total + group.entries.length, 0);
  const isFiltered =
    filters.search.trim() !== '' ||
    filters.status !== 'all' ||
    filters.category !== null;

  return (
    <div className="space-y-6" data-testid="game-library">
      {featured && (
        <FeaturedGame
          entry={featured}
          onPlay={onGameSelect}
          onUnlock={onGameUnlock}
          onNeedAccount={onNeedAccount}
        />
      )}

      {belowFeatured}

      {/* Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint">
              <Icon name="search" size={16} />
            </span>
            <input
              type="search"
              value={filters.search}
              onChange={event =>
                setFilters(prev => ({ ...prev, search: event.target.value }))
              }
              placeholder="Search the arcade"
              aria-label="Search games"
              data-testid="library-search"
              className="h-10 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint transition-colors hover:border-line-strong focus:border-brand/60 focus:outline-none"
            />
          </div>

          <select
            value={filters.category ?? ''}
            onChange={event =>
              setFilters(prev => ({
                ...prev,
                category: (event.target.value || null) as LibraryFilters['category'],
              }))
            }
            aria-label="Filter by category"
            className="h-10 rounded-control border border-line bg-surface-2 px-3 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus:border-brand/60 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map(category => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.filter(
            // Nothing in development: no filter that only ever shows nothing.
            tab => tab.id !== 'coming-soon' || counts['coming-soon'] > 0
          ).map(tab => (
            <Chip
              key={tab.id}
              selected={filters.status === tab.id}
              count={counts[tab.id]}
              onClick={() => setFilters(prev => ({ ...prev, status: tab.id }))}
            >
              {tab.label}
            </Chip>
          ))}
          {isFiltered && (
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="ml-1 text-xs font-semibold text-ink-faint underline-offset-4 hover:text-ink hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Tier shelves */}
      {matchCount === 0 ? (
        <EmptyState
          title="Nothing matches those filters"
          description="Try a different search term, or clear the filters to see the whole arcade."
          icon={<Icon name="search" size={22} />}
          action={
            <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-9" onKeyDown={walkShelves}>
          {groups.map(group => (
            <section key={group.tier} className="space-y-4">
              <TierHeader
                group={group}
                currentCoins={currentCoins}
                onTierUnlock={onTierUnlock}
                onNeedAccount={onNeedAccount}
              />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {group.entries.map(entry => (
                  <GameCard
                    key={entry.game.id}
                    entry={entry}
                    coins={currentCoins}
                    onPlay={onGameSelect}
                    onUnlock={onGameUnlock}
                    onUnlockBoth={onUnlockBoth}
                    onWarm={onWarm}
                    onNeedAccount={onNeedAccount}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

// ===== src/components/arcade/GameCard.tsx =====
'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Tag } from '@/components/ui/Chip';
import { totalCost, type GameEntry } from '@/lib/gameLibrary';
import { cn, formatCoins } from '@/lib/utils';
import { CardArt } from './CardArt';

interface GameCardProps {
  entry: GameEntry;
  coins: number;
  onPlay: (gameId: string) => void;
  onUnlock: (gameId: string, cost: number) => void;
  onUnlockBoth?: (entry: GameEntry) => void;
  onWarm?: (gameId: string) => void;
  /** Set for a guest: the dearer shelves need an account, whatever the coins. */
  onNeedAccount?: (what: string) => void;
}

/** How much of a price the player has, as the fill of its button. */
const meter = (coins: number, price: number) =>
  ({
    '--meter': `${Math.round(Math.min(1, Math.max(0, coins / Math.max(1, price))) * 100)}%`,
  }) as CSSProperties;

/** Card buttons are a full finger tall on a phone. */
const TOUCH = 'max-sm:h-11';
/** A price still being saved toward: readable, and filled as far as the coins go. */
const SAVING = 'coin-meter disabled:opacity-100 text-ink-muted';

function Thumbnail({ entry }: { entry: GameEntry }) {
  const [failed, setFailed] = useState(false);
  const { game } = entry;

  // Unbuilt games have no art of their own, so they get their title card.
  if (entry.status === 'coming-soon') {
    return (
      <CardArt title={game.title} category={game.category}>
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted">
          In development
        </span>
      </CardArt>
    );
  }

  return (
    <>
      <CardArt title={game.title} category={game.category} />
      {!failed && (
        <Image
          src={game.thumbnail}
          alt=""
          fill
          // Small files: loading them all beats cards that fill in on scroll.
          loading="eager"
          sizes="(max-width: 768px) 45vw, (max-width: 1280px) 30vw, 200px"
          // Its shade and its lean are in globals.css, under .game-card.
          className="game-art object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </>
  );
}

export function GameCard({
  entry,
  coins,
  onPlay,
  onUnlock,
  onUnlockBoth,
  onWarm,
  onNeedAccount,
}: GameCardProps) {
  const { game, status, unlockCost, tierCost } = entry;
  const total = totalCost(entry);
  // Unlocked from this card a moment ago: it says so, once. A game that
  // arrives some other way (another device, an account loading) stays quiet.
  const was = useRef(status);
  const asked = useRef(0);
  const [fresh, setFresh] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (
      status === 'playable' &&
      was.current !== 'playable' &&
      Date.now() - asked.current < 60_000
    ) {
      setFresh(true);
    }
    was.current = status;
  }, [status]);
  useEffect(() => {
    // The button that was pressed is gone, and focus with it: it goes to Play,
    // which took its place, unless the player has moved on to something else.
    if (!fresh || (document.activeElement && document.activeElement !== document.body)) return;
    cardRef.current?.querySelector<HTMLElement>('[data-primary]')?.focus({ preventScroll: true });
  }, [fresh]);
  const ask = () => {
    asked.current = Date.now();
  };
  // Pointing at or focusing a playable card is the sign to fetch its code.
  const warm = status === 'playable' ? () => onWarm?.(game.id) : undefined;

  return (
    <article
      ref={cardRef}
      data-testid={`game-card-${game.id}`}
      data-status={status}
      data-card
      onPointerEnter={warm}
      onPointerDown={warm}
      onFocus={warm}
      // Arrow keys can land on a card whose button is disabled.
      tabIndex={-1}
      aria-label={game.title}
      className={cn(
        'game-card group flex flex-col overflow-hidden rounded-card border border-line bg-surface',
        fresh && 'card-unlocked'
      )}
    >
      <div className={cn('relative aspect-[4/3] overflow-hidden bg-surface-2', fresh && 'sheen')}>
        <Thumbnail entry={entry} />

        {/* Only the top is shaded, for the pills: the picture is left to sell the game. */}
        {status !== 'coming-soon' && (
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/60 to-transparent"
          />
        )}

        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          {game.category && (
            // Sits over artwork of unknown brightness, so it carries its own
            // contrast rather than relying on the token palette.
            <Tag
              tone="quiet"
              className={cn(
                'border-white/20 bg-black/65 text-white/90 backdrop-blur-sm',
                // The narrowest cards have room for one pill: the price or lock.
                status !== 'playable' && status !== 'coming-soon' && 'max-[359px]:hidden'
              )}
            >
              {game.category}
            </Tag>
          )}
          {fresh && (
            <Tag tone="good" className="animate-pop-in">
              <Icon name="sparkle" size={11} />
              Unlocked
            </Tag>
          )}
          {status === 'affordable' && (
            <Tag tone="coin" className="backdrop-blur-sm">
              <Icon name="coin" size={11} />
              {formatCoins(unlockCost)}
            </Tag>
          )}
          {status === 'short' && (
            <Tag
              tone="neutral"
              className="border-white/20 bg-black/65 text-white/90 backdrop-blur-sm"
            >
              <Icon name="coin" size={11} />
              {formatCoins(unlockCost)}
            </Tag>
          )}
          {status === 'tier-locked' && (
            <Tag
              tone="neutral"
              className="border-white/20 bg-black/65 text-white/90 backdrop-blur-sm"
            >
              <Icon name="lock" size={11} />
              Tier {game.tier}
            </Tag>
          )}
        </div>

        {status === 'playable' ? (
          // The whole thumbnail is the play target; the footer button stays for
          // clarity and for anyone tabbing through.
          // Mouse shortcut only; keyboards use the button below.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => onPlay(game.id)}
            className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 ease-out hover:opacity-100"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-pop">
              <Icon name="play" size={20} className="translate-x-px" />
            </span>
          </button>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h4 className="text-[15px] font-bold leading-tight text-ink">{game.title}</h4>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
          {game.tagline ?? game.description}
        </p>

        <div className="mt-auto pt-3">
          {status === 'playable' && (
            <Button
              block
              size="sm"
              className={TOUCH}
              data-testid={`game-play-${game.id}`}
              data-primary
              aria-label={`Play ${game.title}`}
              onClick={() => onPlay(game.id)}
            >
              <Icon name="play" size={13} />
              Play
            </Button>
          )}
          {status === 'affordable' && (
            <Button
              block
              size="sm"
              variant="coin"
              className={TOUCH}
              data-testid={`game-unlock-${game.id}`}
              data-primary
              aria-label={`Unlock ${game.title} for ${formatCoins(unlockCost)} coins`}
              onClick={() => {
                ask();
                onUnlock(game.id, unlockCost);
              }}
            >
              <Icon name="coin" size={13} />
              Unlock for {formatCoins(unlockCost)}
            </Button>
          )}
          {status === 'short' && (
            <Button
              block
              size="sm"
              variant="secondary"
              disabled
              className={cn(TOUCH, SAVING)}
              style={meter(coins, unlockCost)}
              data-empty={coins > 0 ? undefined : ''}
            >
              Need {formatCoins(unlockCost)} coins
            </Button>
          )}
          {status === 'tier-locked' && onNeedAccount && (
            <>
              <p className="mb-1.5 text-[11px] leading-snug text-ink-muted">
                Needs a free account
              </p>
              <Button
                block
                size="sm"
                variant="secondary"
                className={TOUCH}
                data-testid={`game-needs-account-${game.id}`}
                data-primary
                aria-label={`${game.title} needs a free account`}
                onClick={() => onNeedAccount(game.title)}
              >
                <Icon name="lock" size={13} />
                Sign up
              </Button>
            </>
          )}
          {status === 'tier-locked' && !onNeedAccount && (
            <>
              <p className="tabular mb-1.5 text-[11px] leading-snug text-ink-muted">
                Tier {formatCoins(tierCost)} + game {formatCoins(unlockCost)}
              </p>
              <Button
                block
                size="sm"
                className={cn(TOUCH, coins < total && SAVING)}
                style={coins < total ? meter(coins, total) : undefined}
                data-empty={coins > 0 ? undefined : ''}
                variant={coins >= total ? 'coin' : 'secondary'}
                data-testid={`game-unlock-both-${game.id}`}
                data-primary
                aria-label={
                  coins >= total
                    ? `Unlock tier ${game.tier} and ${game.title} for ${formatCoins(total)} coins`
                    : undefined
                }
                disabled={coins < total || !onUnlockBoth}
                onClick={() => {
                  ask();
                  onUnlockBoth?.(entry);
                }}
              >
                <Icon name={coins >= total ? 'coin' : 'lock'} size={13} />
                {coins >= total ? 'Unlock for ' : 'Need '}
                {formatCoins(total)}
              </Button>
            </>
          )}
          {status === 'coming-soon' && (
            <div className="rounded-lg border border-dashed border-line py-1.5 text-center text-xs font-semibold text-ink-faint">
              Coming soon
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

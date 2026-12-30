// ===== src/components/arcade/GameCard.tsx =====
'use client';

import { useState } from 'react';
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

function Thumbnail({ entry, dimmed }: { entry: GameEntry; dimmed: boolean }) {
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
          className={cn(
            'object-cover transition-[transform,filter,opacity] duration-300 ease-out',
            'group-hover:scale-[1.04] group-focus-within:scale-[1.04]',
            dimmed && 'brightness-75 grayscale-[0.7]'
          )}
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
  const dimmed = status === 'tier-locked';
  const total = totalCost(entry);
  // Pointing at or focusing a playable card is the sign to fetch its code.
  const warm = status === 'playable' ? () => onWarm?.(game.id) : undefined;

  return (
    <article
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
        'group flex flex-col overflow-hidden rounded-card border border-line bg-surface',
        'transition-[border-color,transform,box-shadow] duration-200 ease-out',
        'hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised',
        'focus-within:border-brand-bright'
      )}
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-surface-2">
        <Thumbnail entry={entry} dimmed={dimmed} />

        {/* Scrim keeps the status pills legible over bright thumbnails. */}
        {status !== 'coming-soon' && (
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/50"
          />
        )}

        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          {game.category && (
            // Sits over artwork of unknown brightness, so it carries its own
            // contrast rather than relying on the token palette.
            <Tag
              tone="quiet"
              className="border-white/20 bg-black/65 text-white/90 backdrop-blur-sm"
            >
              {game.category}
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
        ) : (
          status === 'tier-locked' && (
            <div
              aria-hidden
              className="absolute inset-0 flex items-center justify-center text-ink-faint"
            >
              <Icon name="lock" size={26} />
            </div>
          )
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h4 className="text-sm font-bold leading-tight text-ink">{game.title}</h4>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
          {game.tagline ?? game.description}
        </p>

        <div className="mt-auto pt-3">
          {status === 'playable' && (
            <Button
              block
              size="sm"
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
              data-testid={`game-unlock-${game.id}`}
              data-primary
              aria-label={`Unlock ${game.title} for ${formatCoins(unlockCost)} coins`}
              onClick={() => onUnlock(game.id, unlockCost)}
            >
              <Icon name="coin" size={13} />
              Unlock for {formatCoins(unlockCost)}
            </Button>
          )}
          {status === 'short' && (
            <Button block size="sm" variant="secondary" disabled>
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
                variant={coins >= total ? 'coin' : 'secondary'}
                data-testid={`game-unlock-both-${game.id}`}
                data-primary
                aria-label={
                  coins >= total
                    ? `Unlock tier ${game.tier} and ${game.title} for ${formatCoins(total)} coins`
                    : undefined
                }
                disabled={coins < total || !onUnlockBoth}
                onClick={() => onUnlockBoth?.(entry)}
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

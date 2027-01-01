// ===== src/components/arcade/HubGate.tsx =====
'use client';

// The locked games are below the fold: their pictures wait until they are near.
import { NearImage as Image } from './NearImage';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { STARTER_GAMES } from '@/lib/unlocks';
import { GamePreview } from './GamePreview';
import { usePreviewMotion } from './usePreviewMotion';

/** Shown while a signed-in account's wallet, unlocks and progress hydrate. */
export function AccountLoading() {
  return (
    <div
      role="status"
      className="mx-auto flex max-w-md flex-col items-center rounded-panel border border-line bg-surface px-8 py-12 text-center shadow-panel"
    >
      <div className="loading-spinner mb-5 h-10 w-10" />
      <h2 className="text-xl font-bold text-ink">Getting your games</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        Loading your coins, games and progress.
      </p>
    </div>
  );
}

/** The account could not be read, and nothing on this device says what it owns. */
export function AccountUnreachable({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <div
      role="alert"
      data-testid="account-unreachable"
      className="mx-auto max-w-md rounded-panel border border-line bg-surface px-8 py-10 text-center shadow-panel"
    >
      <h2 className="text-xl font-bold text-ink">We couldn&rsquo;t load your games</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        Check your connection and try again. Nothing has been lost.
      </p>
      <Button className="mt-5" onClick={onRetry} disabled={busy}>
        {busy ? 'Trying…' : 'Try again'}
      </Button>
    </div>
  );
}

/** Shown when Supabase auth is not configured for this build at all. */
export function AuthUnavailable({ onPlayGuest }: { onPlayGuest: () => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-panel border border-bad/30 bg-surface px-8 py-10 text-center shadow-panel">
      <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-bad-dim text-bad">
        <Icon name="alert" size={20} />
      </span>
      <h2 className="text-2xl font-bold text-ink">Signing in is not available</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">
        Accounts are not set up on this copy of the site. You can still play the free games as
        a guest: your coins and scores are kept in this browser.
      </p>
      <Button className="mt-5" data-testid="gate-guest" onClick={onPlayGuest}>
        <Icon name="play" size={16} />
        Play as guest
      </Button>
    </div>
  );
}

interface SignInGateProps {
  onOpenAuth: () => void;
  onPlayGuest: () => void;
  /** Guest progress in this browser is still going into an account. */
  waiting?: boolean;
  authError?: string | null;
}

/** What a visitor sees first: the games themselves, and two ways in. */
export function SignInGate({ onOpenAuth, onPlayGuest, waiting, authError }: SignInGateProps) {
  const { motion, toggle } = usePreviewMotion();
  const locked = PLAYABLE_GAME_CATALOG.filter(
    game => !STARTER_GAMES.some(starter => starter.id === game.id)
  );
  // Both ways in are the same size.
  const ways = (
    <div className="grid gap-3 sm:flex sm:flex-wrap">
      <Button size="lg" data-testid="gate-guest" onClick={onPlayGuest}>
        <Icon name="play" size={16} />
        Play as guest
      </Button>
      <Button size="lg" variant="secondary" data-testid="gate-sign-in" onClick={onOpenAuth}>
        <Icon name="user" size={16} />
        Sign up or sign in
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-10" data-testid="sign-in-gate">
      <div className="grid gap-6 pt-2 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:items-start lg:gap-8">
        <div className="lg:pt-6">
          <h2 className="font-display text-3xl font-bold leading-tight text-ink md:text-4xl">
            {PLAYABLE_GAME_CATALOG.length} games in your browser. Your first is free.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted md:text-base">
            Pick one of these {STARTER_GAMES.length} and play. You earn coins by playing, and
            coins unlock the rest. There is nothing to buy.
          </p>
          <div className="mt-5">{ways}</div>
          <p className="mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
            Guests need no email: coins and scores are kept in this browser. A free account adds
            the other {PLAYABLE_GAME_CATALOG.length - STARTER_GAMES.length} games, your saves on
            other devices, daily challenges and achievements.
          </p>
          {waiting && (
            <p className="mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
              Progress from this browser is still waiting to go into an account. Sign in to that
              account to finish.
            </p>
          )}
          {authError && (
            <p
              role="alert"
              className="mt-4 max-w-md rounded-control border border-bad/30 bg-bad-dim px-3 py-2 text-sm text-bad"
            >
              {authError}
            </p>
          )}
        </div>

        <section aria-label="Free first games">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {STARTER_GAMES.map(game => (
              <li
                key={game.id}
                className="overflow-hidden rounded-card border border-line bg-surface"
              >
                <GamePreview gameId={game.id} moving={motion} />
                <div className="p-3">
                  <h3 className="text-sm font-bold leading-tight text-ink">{game.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {game.tagline ?? game.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex justify-end">{toggle}</div>
        </section>
      </div>

      <section aria-labelledby="gate-more">
        <h2 id="gate-more" className="font-display text-xl font-bold text-ink">
          {locked.length} more to unlock with coins
        </h2>
        <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-7">
          {locked.map(game => (
            <li key={game.id} className="overflow-hidden rounded-card border border-line bg-surface">
              <div className="relative aspect-[16/10] bg-surface-2">
                <Image
                  src={game.thumbnail}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 30vw, 160px"
                  className="object-cover"
                />
              </div>
              <h3 className="line-clamp-2 px-2 py-1.5 text-xs font-semibold leading-tight text-ink">{game.title}</h3>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex justify-center">{ways}</div>
      </section>
    </div>
  );
}

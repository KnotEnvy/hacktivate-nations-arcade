// ===== src/components/arcade/HubGate.tsx =====
'use client';

// The locked games are below the fold: their pictures wait until they are near.
import { NearImage as Image } from './NearImage';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { STARTER_GAMES } from '@/lib/unlocks';
import { FrontStage } from './FrontStage';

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
  /** A free game pressed on the page itself: play it as a guest. */
  onPlayGame: (gameId: string) => void;
  /** The game now being opened. */
  opening?: string | null;
  /** Guest progress in this browser is still going into an account. */
  waiting?: boolean;
  authError?: string | null;
}

/** What a visitor sees first: the games themselves, and two ways in. */
export function SignInGate({
  onOpenAuth,
  onPlayGuest,
  onPlayGame,
  opening,
  waiting,
  authError,
}: SignInGateProps) {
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
    <div className="mx-auto max-w-6xl space-y-12" data-testid="sign-in-gate">
      {/* The two ways in, then one game in play, then the words: on a wide
          screen the game stands beside them. */}
      <div className="grid gap-x-10 gap-y-5 pt-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:grid-rows-[auto_1fr] md:gap-y-6">
        <div className="md:pt-6 lg:pt-10">
          <h2 className="font-display text-[1.75rem] font-bold leading-[1.08] text-ink min-[390px]:text-4xl lg:text-5xl">
            {PLAYABLE_GAME_CATALOG.length} games in your browser.{' '}
            <span className="bg-gradient-to-r from-white to-brand-bright block w-fit bg-clip-text text-transparent forced-colors:text-[CanvasText]">
              Your first is free.
            </span>
          </h2>
          <div className="mt-5 md:mt-7">{ways}</div>
          {authError && (
            <p
              role="alert"
              className="mt-4 max-w-md rounded-control border border-bad/30 bg-bad-dim px-3 py-2 text-sm text-bad"
            >
              {authError}
            </p>
          )}
        </div>

        {/* On a phone held sideways the stage is narrower, so the whole
            picture is on the first screen. */}
        <div className="relative md:col-start-2 md:row-span-2 md:row-start-1 [@media(min-width:768px)_and_(max-height:480px)]:ml-auto [@media(min-width:768px)_and_(max-height:480px)]:w-full [@media(min-width:768px)_and_(max-height:480px)]:max-w-[360px]">
          {/* The screen stands in its own light. */}
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-x-6 -inset-y-8 -z-10 bg-[radial-gradient(60%_60%_at_50%_45%,rgba(124,107,255,0.22),transparent_72%)]"
          />
          <FrontStage onPlay={onPlayGame} opening={opening} />
        </div>

        <div className="md:col-start-1 md:row-start-2">
          <p className="max-w-md text-sm leading-relaxed text-ink-muted md:text-base">
            Tap one of these {STARTER_GAMES.length} to play it. You earn coins by playing, and
            coins unlock the rest. There is nothing to buy.
          </p>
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
        </div>
      </div>

      <section aria-labelledby="gate-more">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
          <h2 id="gate-more" className="font-display text-xl font-bold text-ink md:text-2xl">
            {locked.length} more to unlock with coins
          </h2>
        </div>
        {/* Posters: the name sits on the picture. */}
        <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-7 md:gap-3">
          {locked.map(game => (
            <li
              key={game.id}
              className="relative overflow-hidden rounded-card border border-line bg-surface-2"
            >
              <div className="relative aspect-[4/3]">
                <Image
                  src={game.thumbnail}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 30vw, 160px"
                  className="object-cover"
                />
              </div>
              <div
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/90 via-black/55 to-transparent"
              />
              <h3 className="absolute inset-x-0 bottom-0 line-clamp-2 px-2 pb-1.5 text-xs font-semibold leading-tight text-white">
                {game.title}
              </h3>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex justify-center">{ways}</div>
      </section>
    </div>
  );
}

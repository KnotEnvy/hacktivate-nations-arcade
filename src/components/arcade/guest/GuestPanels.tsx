'use client';

// What a guest is told: what this browser keeps, what needs an email and why,
// and one press to sign up.

import type { ReactNode } from 'react';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { STARTER_GAMES } from '@/lib/unlocks';
import { formatCoins } from '@/lib/utils';
import { GUEST_RUN_LIMIT } from '@/services/guest/guestStore';

export const DEARER_GAMES = PLAYABLE_GAME_CATALOG.length - STARTER_GAMES.length;

/** The guest's coins, never shown without whose count they are. */
export function GuestWallet({ coins }: { coins: number }) {
  return (
    <div
      className="currency-display h-9 gap-1.5 text-sm"
      data-testid="guest-coins"
      title="Counted by this browser. Sign up to keep them."
    >
      <Icon name="coin" size={14} />
      <span className="tabular">{formatCoins(coins)}</span>
      <span className="whitespace-nowrap text-[10px] font-semibold leading-none text-ink-muted max-[380px]:hidden">
        this browser
      </span>
    </div>
  );
}

export function GuestNotice({
  kept,
  full,
  waiting,
  onSignUp,
}: {
  kept: boolean;
  full: boolean;
  /** Progress from this browser is still going into an account. */
  waiting: boolean;
  onSignUp: () => void;
}) {
  return (
    <section
      aria-label="Playing as a guest"
      data-testid="guest-notice"
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-control border border-line bg-surface px-4 py-3"
    >
      {/* Smaller on a phone, so the first game is still on the first screen. */}
      <div className="min-w-0 flex-1 basis-64 space-y-1.5 text-sm leading-relaxed text-ink-muted max-sm:text-xs">
        {kept ? (
          <p>
            <span className="font-semibold text-ink">Playing as a guest.</span> Your coins, best
            scores and saves are kept in this browser only. Clearing its data removes them, a
            private window forgets them when closed, and no other browser has them.
          </p>
        ) : (
          <p role="alert" data-testid="guest-not-kept">
            <span className="font-semibold text-bad">Nothing is being saved.</span> This browser is
            not letting the arcade store anything, so your coins and scores last only while this
            page stays open.
          </p>
        )}
        {full && (
          <p data-testid="guest-full">
            This browser holds {GUEST_RUN_LIMIT} runs, the most it can. You can still play and set
            best scores, but runs add no more coins here.
          </p>
        )}
        {waiting && (
          <p>
            Earlier progress from this browser is still waiting to go into an account. Sign in to
            that account to finish.
          </p>
        )}
      </div>
      <Button size="sm" variant="secondary" data-testid="guest-sign-up" onClick={onSignUp}>
        Sign up to keep them
      </Button>
    </section>
  );
}

/** Something a guest can see but not have, and the honest reason. */
export function NeedsAccount({
  title,
  children,
  onSignUp,
}: {
  title: string;
  children: ReactNode;
  onSignUp: () => void;
}) {
  return (
    <section
      data-testid="needs-account"
      className="rounded-panel border border-line bg-surface p-5 sm:p-6"
    >
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
        <Icon name="lock" size={16} />
        {title}
      </h2>
      <div className="mt-2 max-w-xl space-y-2 text-sm leading-relaxed text-ink-muted">
        {children}
      </div>
      <Button className="mt-4" onClick={onSignUp}>
        Sign up or sign in
      </Button>
    </section>
  );
}

/** A guest pressed something above the free games. */
export function AccountDialog({
  what,
  onSignUp,
  onClose,
}: {
  /** "Block Puzzle", or a shelf's name. */
  what: string;
  onSignUp: () => void;
  onClose: () => void;
}) {
  return (
    <AccessibleDialog
      titleId="account-needed-title"
      testId="account-dialog"
      onClose={onClose}
      className="w-full max-w-md rounded-panel border border-line bg-surface p-6 shadow-pop"
    >
      <h2 id="account-needed-title" className="text-xl font-bold text-ink">
        {what} needs a free account
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        Guests play the {STARTER_GAMES.length} free-tier games. The other {DEARER_GAMES} are
        unlocked with coins on an account, which takes an email address. It is still free, and
        you can bring what you have earned here.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={onSignUp}>Sign up or sign in</Button>
        <Button variant="ghost" onClick={onClose}>
          Not now
        </Button>
      </div>
    </AccessibleDialog>
  );
}

/** A suggestion at a natural moment. It is offered once in a visit. */
export function GuestNudge({
  text,
  onSignUp,
  onDismiss,
}: {
  text: string;
  onSignUp: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div
      data-testid="guest-nudge"
      className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-3 rounded-control border border-brand/30 bg-surface-2 px-4 py-2.5 text-left"
    >
      <p className="min-w-0 flex-1 basis-48 text-sm leading-snug text-ink">{text}</p>
      <Button size="sm" variant="secondary" onClick={onSignUp}>
        Sign up
      </Button>
      {onDismiss && (
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Not now
        </Button>
      )}
    </div>
  );
}

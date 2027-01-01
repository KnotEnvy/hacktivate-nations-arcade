// ===== src/components/arcade/UnlockDialog.tsx =====
'use client';

// What a tier costs, said in full before any coins are taken: a tier opens a
// shelf but unlocks no game by itself.

import Image from 'next/image';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';
import { TIER_LABELS } from '@/lib/constants';
import { totalCost, type GameEntry } from '@/lib/gameLibrary';
import { getTierGameIncrement, getTierUnlockCost } from '@/lib/unlocks';
import { formatCoins } from '@/lib/utils';

/** A finger's height on a phone, whichever way it is held. */
const TOUCH = 'max-sm:h-11 [@media(pointer:coarse)]:h-11';

export type UnlockRequest =
  /** A game in a tier that is still shut: both, for one total. */
  | { kind: 'both'; entry: GameEntry }
  /** The tier alone. */
  | { kind: 'tier'; tier: number };

export function UnlockDialog({
  request,
  coins,
  onConfirm,
  onClose,
}: {
  request: UnlockRequest;
  coins: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const tier = request.kind === 'both' ? request.entry.game.tier : request.tier;
  const name = TIER_LABELS[tier] ?? `Tier ${tier}`;
  const total = request.kind === 'both' ? totalCost(request.entry) : getTierUnlockCost(tier);

  return (
    <AccessibleDialog
      titleId="unlock-title"
      testId="unlock-dialog"
      onClose={onClose}
      // Never taller than the screen: on a phone held sideways it scrolls, and
      // leaves its picture out.
      className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-panel border border-line-strong bg-surface p-6 shadow-pop"
    >
      {request.kind === 'both' && request.entry.game.thumbnail && (
        // What the coins are for, above what they cost.
        <div className="relative -mx-6 -mt-6 mb-5 aspect-[5/2] bg-surface-2 [@media(max-height:480px)]:hidden">
          <Image
            src={request.entry.game.thumbnail}
            alt=""
            fill
            sizes="448px"
            className="object-cover"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent"
          />
        </div>
      )}
      <h2 id="unlock-title" className="font-display text-xl font-bold text-ink">
        {request.kind === 'both' ? `Unlock ${request.entry.game.title}?` : `Open ${name}?`}
      </h2>
      {request.kind === 'both' ? (
        <dl className="tabular mt-4 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-ink-muted">
            Open the {name} shelf (tier {tier})
          </dt>
          <dd className="text-right text-ink">{formatCoins(request.entry.tierCost)}</dd>
          <dt className="text-ink-muted">{request.entry.game.title}</dt>
          <dd className="text-right text-ink">{formatCoins(request.entry.unlockCost)}</dd>
          <dt className="border-t border-line pt-2 font-bold text-ink">Total</dt>
          <dd className="border-t border-line pt-2 text-right font-bold text-coin">
            {formatCoins(total)} coins
          </dd>
        </dl>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          This costs {formatCoins(total)} coins and unlocks no game by itself. Games on this
          shelf start at {formatCoins(getTierGameIncrement(tier))} more, so your first one
          comes to {formatCoins(total + getTierGameIncrement(tier))} coins in all.
        </p>
      )}
      <p className="tabular mt-3 text-xs text-ink-faint">You have {formatCoins(coins)} coins.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button
          variant="coin"
          className={TOUCH}
          data-testid="unlock-confirm"
          disabled={coins < total}
          onClick={onConfirm}
        >
          Unlock for {formatCoins(total)}
        </Button>
        <Button variant="ghost" className={TOUCH} onClick={onClose}>
          Not now
        </Button>
      </div>
    </AccessibleDialog>
  );
}

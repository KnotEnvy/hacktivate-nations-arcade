// ===== src/components/arcade/NextGameOffer.tsx =====
'use client';

// Under a finished run: the next game within reach, or how far away it is.

import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { totalCost, type GameEntry } from '@/lib/gameLibrary';
import { formatCoins } from '@/lib/utils';

export function NextGameOffer({
  entry,
  coins,
  busy,
  onGet,
}: {
  entry: GameEntry;
  coins: number;
  busy: boolean;
  /** Buy whatever is missing and open the game. */
  onGet: () => void;
}) {
  const { game, tierCost, unlockCost } = entry;
  const total = totalCost(entry);
  const missing = total - coins;

  return (
    <div
      data-testid="next-game"
      className="mx-auto mt-3 flex max-w-xl flex-wrap items-center justify-center gap-3 border-t border-line pt-3 text-left"
    >
      <span className="relative hidden h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-2 sm:block">
        <Image src={game.thumbnail} alt="" fill sizes="64px" className="object-cover" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-bold leading-tight text-ink">
          {missing > 0
            ? `${formatCoins(missing)} more coins for ${game.title}`
            : `You can get ${game.title} now`}
        </p>
        <p className="tabular mt-0.5 text-xs text-ink-muted">
          {tierCost > 0
            ? `Tier ${game.tier} ${formatCoins(tierCost)} + game ${formatCoins(unlockCost)} = ${formatCoins(total)} coins`
            : `${formatCoins(total)} coins`}
        </p>
        {missing > 0 && (
          <ProgressBar
            value={coins}
            max={total}
            size="sm"
            label={`Coins saved toward ${game.title}`}
            className="mt-1.5"
          />
        )}
      </div>
      {missing <= 0 && (
        <Button variant="coin" data-testid="next-game-get" disabled={busy} onClick={onGet}>
          <Icon name="coin" size={14} />
          {busy ? 'Unlocking…' : `Unlock and play · ${formatCoins(total)}`}
        </Button>
      )}
    </div>
  );
}

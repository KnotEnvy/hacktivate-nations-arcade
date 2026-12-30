// ===== src/components/arcade/FirstGameChooser.tsx =====
'use client';

// A new player's first screen: pick one free game and play it. For an account
// the server grants it, once; nothing is taken or given until it has said so.
// A guest's choice is kept in this browser.

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Tag } from '@/components/ui/Chip';
import { getTierGameIncrement, STARTER_GAMES } from '@/lib/unlocks';
import { formatCoins } from '@/lib/utils';
import { GamePreview } from './GamePreview';
import { usePreviewMotion } from './usePreviewMotion';

/** Games with no clock to beat and nothing that moves on its own. */
const UNHURRIED = new Set(['memory', 'minesweeper']);

export function FirstGameChooser({
  onChoose,
  guest,
}: {
  /** Resolves false when nothing could be confirmed. */
  onChoose: (gameId: string) => Promise<boolean>;
  guest?: boolean;
}) {
  const { motion, toggle } = usePreviewMotion();
  const [choosing, setChoosing] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Two quick presses must not ask twice.
  const busy = useRef(false);

  const choose = async (gameId: string) => {
    if (busy.current) return;
    busy.current = true;
    setChoosing(gameId);
    setFailed(false);
    const chosen = await onChoose(gameId);
    if (!chosen) {
      busy.current = false;
      setChoosing(null);
      setFailed(true);
    }
  };

  return (
    // On a wide screen the width follows the height, so all six fit at once.
    <div
      className="mx-auto max-w-5xl space-y-4 pt-2 md:max-w-[clamp(44rem,calc(150vh-23rem),64rem)]"
      data-testid="first-game-chooser"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink md:text-3xl">
            Pick your first game
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            {guest
              ? 'It\u2019s free. Your coins and scores are kept in this browser. You can unlock the others with coins you earn, starting at '
              : 'It\u2019s free and yours to keep. You can unlock the others later with coins you earn, starting at '}
            {formatCoins(getTierGameIncrement(0))}.
          </p>
        </div>
        {toggle}
      </div>

      {failed && (
        <p
          role="alert"
          className="rounded-control border border-bad/30 bg-bad-dim px-4 py-3 text-sm text-bad"
        >
          We couldn&rsquo;t reach your account, so nothing was chosen yet. Try again.
        </p>
      )}

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {STARTER_GAMES.map(game => (
          <li
            key={game.id}
            className="flex flex-col overflow-hidden rounded-card border border-line bg-surface focus-within:border-brand-bright"
          >
            <GamePreview gameId={game.id} moving={motion} />
            <div className="flex flex-1 flex-col gap-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="text-sm font-bold leading-tight text-ink">{game.title}</h3>
                <Tag tone="quiet">{UNHURRIED.has(game.id) ? 'Take your time' : 'Quick reflexes'}</Tag>
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
                {game.tagline ?? game.description}
              </p>
              <Button
                block
                size="sm"
                className="mt-auto"
                data-testid={`choose-${game.id}`}
                aria-label={`Play ${game.title} as your free game`}
                disabled={choosing !== null}
                onClick={() => void choose(game.id)}
              >
                {choosing === game.id ? (
                  'Getting it ready…'
                ) : (
                  <>
                    <Icon name="play" size={13} />
                    Play this
                  </>
                )}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

'use client';

// Moving guest play into an account: what is there and what will happen, said
// before anything moves, and the saves still waiting for a decision.

import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { AVAILABLE_GAMES } from '@/data/Games';
import { formatSaveTime } from '@/lib/saveTime';
import { formatCoins } from '@/lib/utils';
import type { Arrival, HeldRow, MoveOffer } from '@/hooks/useGuestCarryOver';

const title = (id: string) => AVAILABLE_GAMES.find(game => game.id === id)?.title ?? id;
const titles = (ids: string[]) => ids.map(title).join(', ');

function Part({ heading, children }: { heading: string; children: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-[0.12em] text-ink-faint">{heading}</dt>
      <dd className="mt-0.5 text-sm leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

export function MoveDialog({
  offer,
  who,
  busy,
  problem,
  onBring,
  onLeave,
  onLater,
}: {
  offer: MoveOffer;
  /** The signed-in account, so that nobody moves progress into a stranger's. */
  who: string;
  busy: boolean;
  problem: string | null;
  onBring: () => void;
  onLeave: () => void;
  onLater: () => void;
}) {
  const coins = `${formatCoins(offer.coins)} coins`;
  const nothingToBring =
    offer.mode === 'saves' && offer.ready.length + offer.locked.length + offer.clash.length === 0;

  return (
    <AccessibleDialog
      titleId="move-title"
      testId="move-dialog"
      // A new account must answer: closing this to pick another first game
      // would leave the guest's coins unable to follow.
      onClose={offer.mode === 'all' ? () => {} : onLater}
      className="max-h-full w-full max-w-md overflow-y-auto rounded-panel border border-line bg-surface p-6 shadow-pop"
    >
      <h2 id="move-title" className="text-xl font-bold text-ink">
        {offer.mode === 'all'
          ? 'Bring your guest progress into this account?'
          : 'This account keeps its own coins and games'}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        You are signed in as <span className="font-semibold text-ink">{who}</span>. Someone
        played as a guest in this browser: {titles(offer.games)}, with {coins} counted by this
        browser. If that was not you, leave it here.
      </p>

      <dl className="mt-4 space-y-3" data-testid="move-summary">
        {offer.mode === 'all' ? (
          <Part heading="Comes with you">
            {`${titles(offer.games)}, your best scores and saves, and the coins from ${offer.runs} ${offer.runs === 1 ? 'run' : 'runs'}.`}
          </Part>
        ) : (
          <>
            {offer.ready.length > 0 && (
              <Part heading="Comes with you">{`Saves and records in ${titles(offer.ready)}.`}</Part>
            )}
            {offer.locked.length > 0 && (
              <Part heading="Kept, but locked">
                {`${titles(offer.locked)}: the save waits for you until this account unlocks it.`}
              </Part>
            )}
            {offer.clash.length > 0 && (
              <Part heading="You choose">
                {`${titles(offer.clash)}: this account has its own save. Nothing is replaced until you pick one.`}
              </Part>
            )}
            <Part heading="Does not come with you">
              {`The ${coins} counted here and the games unlocked as a guest. They stay in this browser for guest play.`}
            </Part>
          </>
        )}
      </dl>
      {offer.mode === 'all' && (
        <p className="mt-3 text-sm leading-relaxed text-ink">
          Your account counts your coins again from these runs and adds any achievements, so you
          may end up with more.
        </p>
      )}

      {problem && (
        <p role="alert" className="mt-3 rounded-control bg-bad-dim px-3 py-2 text-sm text-bad">
          {problem}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {/* Two answers to a real question look alike: neither is the right one. */}
        {!nothingToBring && (
          <Button variant="secondary" data-testid="move-bring" disabled={busy} onClick={onBring}>
            {busy ? 'Working…' : offer.mode === 'all' ? 'Bring it with me' : 'Bring the saves'}
          </Button>
        )}
        <Button
          variant={nothingToBring ? 'primary' : 'secondary'}
          data-testid="move-leave"
          disabled={busy}
          onClick={onLeave}
        >
          {nothingToBring ? 'OK' : 'Leave it here'}
        </Button>
      </div>
    </AccessibleDialog>
  );
}

const counted = (count: number, word: string) =>
  `${formatCoins(count)} ${word}${count === 1 ? '' : 's'}`;

const arrivalWords = ({ stuck, figures }: Arrival): string => {
  if (stuck) {
    return 'A game from this browser could not be unlocked again yet. Its runs are kept until it is.';
  }
  if (!figures) return 'Coins and games from this browser have arrived.';
  const { games, coins, achievements } = figures;
  const names = games.map(title);
  const what =
    names.length > 3
      ? `${names.length} games`
      : [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(' and ');
  return `${what}, ${counted(coins, 'coin')} and ${counted(achievements, 'achievement')} have arrived.`;
};

/**
 * The one message a move ends with. It sits in the page, above the library, so
 * it never lies over a button the way a pop-up can.
 */
export function ArrivalNotice({
  arrival,
  onDismiss,
}: {
  arrival: Arrival;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      data-testid="carry-arrived"
      className={`flex items-start gap-2 rounded-control border px-4 py-3 text-sm leading-relaxed ${
        arrival.stuck ? 'border-line bg-surface' : 'border-good/30 bg-good-dim'
      }`}
    >
      <p className="min-w-0 flex-1 text-ink-muted">
        <span className="font-semibold text-ink">
          {arrival.stuck ? 'Some progress is still waiting.' : 'Your progress is in your account.'}
        </span>{' '}
        {arrivalWords(arrival)}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-my-1 -mr-2 rounded-lg p-2 text-ink-faint transition-colors hover:text-ink"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

const Choices = ({
  row,
  onUse,
  onKeep,
}: {
  row: HeldRow;
  onUse: () => void;
  onKeep: () => void;
}) => (
  <div className="flex flex-wrap gap-2">
    <Button
      size="sm"
      variant="secondary"
      data-testid={`held-use-${row.gameId}`}
      onClick={onUse}
    >
      {row.status === 'clash' ? 'Use this browser’s' : 'Use it'}
    </Button>
    {row.status === 'clash' && (
      <Button size="sm" variant="secondary" data-testid={`held-keep-${row.gameId}`} onClick={onKeep}>
        Keep my account’s
      </Button>
    )}
  </div>
);

function Words({ row }: { row: HeldRow }) {
  return (
    <div className="min-w-0 flex-1 basis-48 text-sm leading-relaxed text-ink-muted">
      <span className="font-semibold text-ink">{title(row.gameId)}</span>
      {row.status === 'locked' ? (
        <p>A save from this browser is waiting until you unlock it.</p>
      ) : (
        <>
          <p>
            This browser: {row.browser}
            {row.savedAt ? ` (${formatSaveTime(row.savedAt)})` : ''}
          </p>
          {row.status === 'clash' && <p>Your account: {row.account}</p>}
        </>
      )}
    </div>
  );
}

/** Saves this account accepted from guest play and has not put in yet. */
export function HeldSaves({
  rows,
  onUse,
  onKeep,
}: {
  rows: HeldRow[];
  onUse: (gameId: string) => void;
  onKeep: (gameId: string) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <section
      aria-label="Saves from this browser"
      data-testid="held-saves"
      className="rounded-control border border-line bg-surface px-4 py-3"
    >
      <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-faint">
        Saves from this browser
      </h3>
      <ul className="mt-2 divide-y divide-[color:var(--color-line)]">
        {rows.map(row => (
          <li
            key={row.gameId}
            data-testid={`held-${row.gameId}`}
            data-status={row.status}
            className="flex flex-wrap items-center gap-3 py-2"
          >
            <Words row={row} />
            {row.status !== 'locked' && (
              <Choices row={row} onUse={() => onUse(row.gameId)} onKeep={() => onKeep(row.gameId)} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Asked as a game with a waiting save is opened. */
export function HeldSaveDialog({
  row,
  onUse,
  onKeep,
  onLater,
}: {
  row: HeldRow;
  onUse: () => void;
  onKeep: () => void;
  /** Play without deciding: the browser's save stays waiting. */
  onLater: () => void;
}) {
  return (
    <AccessibleDialog
      titleId="held-title"
      testId="held-dialog"
      onClose={onLater}
      className="w-full max-w-md rounded-panel border border-line bg-surface p-6 shadow-pop"
    >
      <h2 id="held-title" className="text-xl font-bold text-ink">
        A save from playing in this browser
      </h2>
      <div className="mt-2 flex">
        <Words row={row} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Choices row={row} onUse={onUse} onKeep={onKeep} />
        <Button size="sm" variant="ghost" onClick={onLater}>
          Decide later
        </Button>
      </div>
    </AccessibleDialog>
  );
}

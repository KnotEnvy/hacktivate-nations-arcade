'use client';

import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { getGameDefinition } from '@/games/definitions';
import type { GameManifest, RunEnding } from '@/lib/types';
import { formatCoins } from '@/lib/utils';
import { ComfortSettings } from './ComfortSettings';
import { TITLE_MARQUEES } from './TitleMarquee';

const formatDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

type Controls = NonNullable<
  ReturnType<typeof getGameDefinition>
>['controls'];

/**
 * How to play, from the game's own definition. A finger is shown the touch
 * controls only: a row with none is a keyboard or gamepad matter.
 */
function ControlsList({ controls }: { controls: Controls }) {
  return (
    <dl className="mx-auto grid w-fit max-w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-xs">
      {controls.map(({ action, keys, touch }) => (
        <div
          key={action}
          data-touch={touch ? 'yes' : 'no'}
          className={
            touch ? 'contents' : 'contents [@media(pointer:coarse)]:hidden'
          }
        >
          <dt className="text-ink-muted">{action}</dt>
          <dd className="font-semibold text-ink">
            <span className={touch ? '[@media(pointer:coarse)]:hidden' : ''}>
              {keys}
            </span>
            {touch && (
              <span className="hidden [@media(pointer:coarse)]:inline">
                {touch}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const PANEL =
  'max-h-full w-full overflow-y-auto rounded-panel border border-line-strong p-5 text-center shadow-pop';
/** Side by side when the screen is too short to stack. */
const COLUMNS =
  '[@media(max-height:540px)]:grid [@media(max-height:540px)]:max-w-2xl [@media(max-height:540px)]:grid-cols-2 [@media(max-height:540px)]:items-center [@media(max-height:540px)]:gap-x-6';
const SECOND_COLUMN =
  'mt-5 border-t border-line pt-4 [@media(max-height:540px)]:mt-0 [@media(max-height:540px)]:border-t-0 [@media(max-height:540px)]:pt-0';
const BACKDROP = 'absolute inset-0 flex justify-center p-3';

export function LoadingOverlay({ title }: { title: string }) {
  return (
    <div className={`${BACKDROP} items-center bg-canvas-deep`}>
      <div className="text-center">
        <div className="loading-spinner mx-auto mb-4 h-10 w-10" />
        <p className="text-sm font-semibold text-ink-muted">Loading {title}…</p>
      </div>
    </div>
  );
}

export function ReadyOverlay({
  manifest,
  best,
  startRef,
  onStart,
}: {
  manifest: GameManifest;
  best: number;
  startRef: Ref<HTMLButtonElement>;
  onStart: () => void;
}) {
  const definition = getGameDefinition(manifest.id);
  const controls = definition?.controls ?? [];
  const Marquee = TITLE_MARQUEES[manifest.id];
  return (
    <div className={`${BACKDROP} items-center bg-canvas-deep/55`}>
      <div
        className={`${PANEL} ${controls.length ? COLUMNS : ''} animate-rise-in max-w-sm bg-surface/92`}
      >
        <div>
          <h3 className="font-display text-2xl font-bold text-ink">
            {Marquee ? (
              <>
                <Marquee />
                <span className="sr-only">{manifest.title}</span>
              </>
            ) : (
              manifest.title
            )}
          </h3>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-muted">
            {manifest.description}
          </p>
          <Button ref={startRef} size="lg" className="mt-4" onClick={onStart}>
            <Icon name="play" size={16} />
            Start run
          </Button>
          {best > 0 && (
            <p className="tabular mt-3 text-xs text-ink-muted">
              Your best{' '}
              <span className="font-bold text-ink">
                {best.toLocaleString()}
              </span>
            </p>
          )}
        </div>
        {controls.length > 0 && (
          <div className={SECOND_COLUMN}>
            <ControlsList controls={controls} />
          </div>
        )}
        {!definition?.upright && (
          <p className="mt-4 hidden text-xs text-ink-muted [@media(orientation:portrait)_and_(pointer:coarse)]:block">
            Turn your phone sideways for a bigger picture.
          </p>
        )}
      </div>
    </div>
  );
}

export function PausedOverlay({
  manifest,
  muted,
  resumeRef,
  onResume,
  onEndRun,
  onToggleSound,
  onExit,
}: {
  manifest: GameManifest;
  muted: boolean;
  resumeRef: Ref<HTMLButtonElement>;
  onResume: () => void;
  onEndRun?: () => void;
  onToggleSound: () => void;
  onExit?: () => void;
}) {
  const controls = getGameDefinition(manifest.id)?.controls ?? [];
  return (
    <div className={`${BACKDROP} items-center bg-canvas-deep/70`}>
      <div
        className={`${PANEL} ${COLUMNS} animate-rise-in max-w-sm bg-surface/95`}
      >
        <div>
          <h3 className="font-display text-xl font-bold text-ink">Paused</h3>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button ref={resumeRef} onClick={onResume}>
              <Icon name="play" size={14} />
              Resume
            </Button>
            {onEndRun && (
              <Button variant="secondary" onClick={onEndRun}>
                End run
              </Button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={!muted}
              onClick={onToggleSound}
            >
              <Icon name={muted ? 'muted' : 'audio'} size={14} />
              {muted ? 'Sound off' : 'Sound on'}
            </Button>
            {onExit && (
              <Button size="sm" variant="ghost" onClick={onExit}>
                <Icon name="arrow-left" size={14} />
                Back to hub
              </Button>
            )}
          </div>
        </div>
        <div className={SECOND_COLUMN}>
          {controls.length > 0 && (
            <div className="mb-4 border-b border-line pb-3">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
                Controls
              </h4>
              <ControlsList controls={controls} />
            </div>
          )}
          <div className="mx-auto max-w-xs">
            <ComfortSettings />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The controls on their own, from the run bar. */
export function ControlsOverlay({
  manifest,
  onClose,
}: {
  manifest: GameManifest;
  onClose: () => void;
}) {
  const controls = getGameDefinition(manifest.id)?.controls ?? [];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className={`${BACKDROP} items-center bg-canvas-deep/70`}>
      <div
        role="group"
        aria-label="Controls"
        className={`${PANEL} animate-rise-in max-w-md bg-surface/95`}
        onKeyDown={e => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <h3 className="mb-3 font-display text-xl font-bold text-ink">
          Controls
        </h3>
        <ControlsList controls={controls} />
        <Button ref={closeRef} className="mt-4" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}

/** How a finished run reads, beyond the score. */
export interface RunResult {
  score: number;
  coins: number;
  timeMs: number;
  previousBest: number;
  ending: RunEnding;
  /** False when the game was closed from its own menus. */
  played: boolean;
}

const HEADLINES: Record<RunEnding, string> = {
  won: 'Run complete',
  lost: 'Game over',
  quit: 'Run ended',
};

function Stat({
  label,
  value,
  tone = 'text-ink',
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted">
        {label}
      </dt>
      <dd className={`tabular mt-0.5 font-display text-lg font-bold ${tone}`}>
        {value}
      </dd>
    </div>
  );
}

/** The shell's side of the ending, laid out clear of the game's own. */
export function ResultsPanel({
  result,
  unlocks,
  onStart,
  onExit,
  nextGame,
}: {
  result: RunResult;
  unlocks: string[];
  onStart: () => void;
  onExit?: () => void;
  /** What to play after this. Never takes focus from Play again. */
  nextGame?: ReactNode;
}) {
  // Inert until it has faded in, so a tap meant for the game cannot hit it.
  const [settled, setSettled] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!settled) return;
    const active = document.activeElement;
    const shell = panelRef.current?.closest('.run-shell');
    if (!active || active === document.body || shell?.contains(active)) {
      againRef.current?.focus({ preventScroll: true });
      panelRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [settled]);

  const { score, previousBest, ending, played } = result;
  const newBest = played && previousBest > 0 && score > previousBest;

  return (
    <section
      ref={panelRef}
      aria-label="Results"
      inert={!settled}
      onAnimationEnd={() => setSettled(true)}
      data-testid="run-results"
      className="run-results border-t border-line bg-surface px-4 py-3 text-center"
    >
      <div className="run-results-row flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
        <div>
          <h3 className="font-display text-xl font-bold text-ink">
            {HEADLINES[ending]}
          </h3>
          {newBest && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-good">
              New best score
            </p>
          )}
          {!played && (
            <p className="text-xs text-ink-muted">Nothing was recorded.</p>
          )}
        </div>
        {played && (
          <dl className="run-stats grid grid-cols-4 gap-x-5 gap-y-2">
            <Stat label="Score" value={score.toLocaleString()} />
            <Stat
              label="Best"
              value={Math.max(previousBest, score).toLocaleString()}
            />
            <Stat
              label="Coins"
              value={`+${formatCoins(result.coins)}`}
              tone="text-coin"
            />
            <Stat label="Time" value={formatDuration(result.timeMs)} />
          </dl>
        )}
        <div className="run-results-actions flex justify-center gap-2">
          <Button ref={againRef} onClick={onStart}>
            <Icon name="replay" size={14} />
            Play again
          </Button>
          {onExit && (
            <Button variant="secondary" onClick={onExit}>
              Back to hub
            </Button>
          )}
        </div>
      </div>
      {unlocks.length > 0 && (
        <p className="mt-2 text-xs text-ink-muted">
          <span className="font-bold text-good">Unlocked</span>{' '}
          {unlocks.join(', ')}
        </p>
      )}
      {nextGame}
    </section>
  );
}

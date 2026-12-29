'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { getGameDefinition } from '@/games/definitions';
import type { GameManifest, GameScore } from '@/lib/types';
import { formatCoins } from '@/lib/utils';
import { ComfortSettings } from './ComfortSettings';

const formatDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

type Controls = NonNullable<
  ReturnType<typeof getGameDefinition>
>['controls'];

/** How to play, from the game's own definition. */
function ControlsList({ controls }: { controls: Controls }) {
  return (
    <dl className="mx-auto grid w-fit max-w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-xs">
      {controls.map(({ action, keys, touch }) => (
        <div key={action} className="contents">
          <dt className="text-ink-faint">{action}</dt>
          <dd className="font-semibold text-ink-muted">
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
  return (
    <div className={`${BACKDROP} items-center bg-canvas-deep/55`}>
      <div
        className={`${PANEL} ${controls.length ? COLUMNS : ''} animate-rise-in max-w-sm bg-surface/92`}
      >
        <div>
          <h3 className="font-display text-2xl font-bold text-ink">
            {manifest.title}
          </h3>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-muted">
            {manifest.description}
          </p>
          <Button ref={startRef} size="lg" className="mt-4" onClick={onStart}>
            <Icon name="play" size={16} />
            Start run
          </Button>
          {best > 0 && (
            <p className="tabular mt-3 text-xs text-ink-faint">
              Your best{' '}
              <span className="font-bold text-ink-muted">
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
          <p className="mt-4 hidden text-xs text-ink-faint [@media(orientation:portrait)_and_(pointer:coarse)]:block">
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
      <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-faint">
        {label}
      </dt>
      <dd className={`tabular mt-0.5 font-display text-lg font-bold ${tone}`}>
        {value}
      </dd>
    </div>
  );
}

/** Docked low so the game's last frame stays on show above it. */
export function ResultsOverlay({
  result,
  previousBest,
  onStart,
  onExit,
}: {
  result: GameScore;
  previousBest: number;
  onStart: () => void;
  onExit?: () => void;
}) {
  // Inert until it has faded in, so a tap meant for the game cannot hit it.
  const [settled, setSettled] = useState(false);
  const againRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!settled) return;
    const active = document.activeElement;
    const shell = againRef.current?.closest('.run-shell');
    if (!active || active === document.body || shell?.contains(active)) {
      againRef.current?.focus({ preventScroll: true });
    }
  }, [settled]);

  const score = result.score ?? 0;
  const newBest = previousBest > 0 && score > previousBest;
  const best = Math.max(previousBest, score);

  return (
    <div
      className={`${BACKDROP} items-end bg-gradient-to-t from-canvas-deep/85 via-canvas-deep/25 to-transparent`}
    >
      <div
        inert={!settled}
        onAnimationEnd={() => setSettled(true)}
        data-testid="run-results"
        className={`${PANEL} run-results max-w-md bg-surface/90 [@media(max-height:540px)]:max-w-xl [@media(max-height:540px)]:p-3`}
      >
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-faint">
          {newBest ? (
            <span className="text-good">New best score</span>
          ) : (
            'Run complete'
          )}
        </div>
        <dl className="mt-3 grid grid-cols-4 gap-2 [@media(max-height:540px)]:mt-1.5">
          <Stat label="Score" value={score.toLocaleString()} />
          <Stat label="Best" value={best.toLocaleString()} />
          <Stat
            label="Coins"
            value={`+${formatCoins(result.coinsEarned ?? 0)}`}
            tone="text-coin"
          />
          <Stat
            label="Time"
            value={formatDuration(result.timePlayedMs ?? 0)}
          />
        </dl>
        <div className="mt-4 flex justify-center gap-2 [@media(max-height:540px)]:mt-2">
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
    </div>
  );
}

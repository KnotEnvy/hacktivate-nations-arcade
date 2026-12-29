// ===== src/components/arcade/ThemedGameCanvas.tsx =====
'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useCanvas } from '@/hooks/useCanvas';
import { useGameModule } from '@/hooks/useGameModule';
import type { GameModule, GameScore } from '@/lib/types';
import { GAME_CONFIG } from '@/lib/constants';
import type { CurrencyService } from '@/services/CurrencyService';
import type { AudioManager } from '@/services/AudioManager';
import type { AchievementService } from '@/services/AchievementService';
import { getGameTheme } from '@/lib/gameThemes';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { TouchPad } from './TouchPad';
import {
  LoadingOverlay,
  PausedOverlay,
  ReadyOverlay,
  ResultsOverlay,
} from './RunOverlays';
import { useRunControls, type RunState } from './useRunControls';
import { useRunLayout } from './useRunLayout';
import { readBestScore, recordScore } from './runRecords';
import { getGameDefinition } from '@/games/definitions';
import { cn, formatCoins } from '@/lib/utils';

const EMPTY_SCORE: GameScore = {
  score: 0,
  pickups: 0,
  timePlayedMs: 0,
  coinsEarned: 0,
};

interface ThemedGameCanvasProps {
  game: GameModule | null;
  currencyService: CurrencyService;
  audioManager: AudioManager;
  achievementService: AchievementService;
  analyticsOwnerId?: string | null;
  onGameEnd?: (stats?: GameScore) => void;
  /** Leave the run and return to the hub. */
  onExit?: () => void;
}

/** A live value in the run's top bar. */
function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 text-right">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">
        {label}
      </div>
      <div className="tabular font-display text-lg font-bold leading-tight text-ink">
        {value}
      </div>
    </div>
  );
}

const keyName = (code: string) =>
  code.replace(/^Key/, '').replace('Escape', 'Esc');

export function ThemedGameCanvas({
  game,
  onGameEnd,
  onExit,
  currencyService,
  audioManager,
  achievementService,
  analyticsOwnerId,
}: ThemedGameCanvasProps) {
  const { canvasRef, fit, trackFrame } = useCanvas(
    GAME_CONFIG.CANVAS_WIDTH,
    GAME_CONFIG.CANVAS_HEIGHT
  );
  const { isInitialized, isRunning, startGame, stopGame, pauseGame, resumeGame } =
    useGameModule(
      canvasRef.current,
      game,
      currencyService,
      audioManager,
      achievementService,
      analyticsOwnerId,
      trackFrame
    );

  const [runState, setRunState] = useState<RunState>('loading');
  const [currentScore, setCurrentScore] = useState<GameScore>(EMPTY_SCORE);
  const [best, setBest] = useState(0);
  const [, setSoundChanges] = useState(0);
  const hasHandledGameOverRef = useRef(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const gameId = game?.manifest.id;
  const theme = getGameTheme(gameId ?? 'default');

  const renderFrame = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    try {
      game?.render(ctx);
    } catch (error) {
      console.error('Could not draw the game frame', error);
    }
  }, [canvasRef, game]);

  // The game is on screen before Start, not a black box.
  useEffect(() => {
    if (!isInitialized || !game) return;
    setRunState('ready');
    setCurrentScore(game.getScore?.() || EMPTY_SCORE);
    setBest(readBestScore(game.manifest.id));
    hasHandledGameOverRef.current = false;
    renderFrame();
  }, [isInitialized, game, renderFrame]);

  // Shows the results once per run, however it ended.
  const completeRun = useCallback(() => {
    if (!game || hasHandledGameOverRef.current) return;
    hasHandledGameOverRef.current = true;
    // The final values, including the time the live readouts skip.
    const finalScore = game.getScore?.() || EMPTY_SCORE;
    setCurrentScore(finalScore);
    setBest(recordScore(game.manifest.id, finalScore.score ?? 0));
    setRunState('ended');
    stopGame();
    renderFrame();
    onGameEnd?.(finalScore);
  }, [game, stopGame, onGameEnd, renderFrame]);

  useEffect(() => {
    if (!game || !isInitialized) return;

    const syncGameState = () => {
      if (game.isGameOver?.()) {
        completeRun();
        return;
      }
      const nextScore = game.getScore?.() || EMPTY_SCORE;
      setCurrentScore(previous =>
        previous.score === nextScore.score &&
        previous.coinsEarned === nextScore.coinsEarned
          ? previous
          : nextScore
      );
    };

    syncGameState();
    const interval = window.setInterval(syncGameState, 80);
    return () => clearInterval(interval);
  }, [game, isInitialized, completeRun]);

  // Keep the picture sharp at any window size, redrawing if nothing else will.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (fit() && isInitialized && !isRunning) renderFrame();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef, fit, isInitialized, isRunning, renderFrame]);

  const focusCanvas = () =>
    canvasRef.current?.focus({ preventScroll: true });

  const handleStart = () => {
    if (!game) return;
    if (runState === 'ended') {
      game.restart?.();
      hasHandledGameOverRef.current = false;
      setCurrentScore(game.getScore?.() || EMPTY_SCORE);
      setBest(readBestScore(game.manifest.id));
    }
    focusCanvas();
    setRunState('playing');
    startGame();
  };
  const handlePause = () => {
    if (runState !== 'playing') return;
    setRunState('paused');
    pauseGame();
  };
  const handleResume = () => {
    if (runState !== 'paused') return;
    focusCanvas();
    setRunState('playing');
    resumeGame();
  };
  const handleEndRun = () => {
    // Some games only finish from their running state.
    game?.resume?.();
    game?.finishRun?.();
    // Not every isGameOver() notices a run that was ended from outside.
    completeRun();
  };

  useRunControls({
    shellRef,
    state: runState,
    gameId,
    onStart: handleStart,
    onPause: handlePause,
    onResume: handleResume,
  });
  const { immersive, fullscreen, canFullscreen, toggleFullscreen } =
    useRunLayout(shellRef, handlePause);

  // Keyboard players start on the button that moves the run forward.
  useEffect(() => {
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      !shellRef.current?.contains(active)
    ) {
      return;
    }
    if (runState === 'ready') startRef.current?.focus({ preventScroll: true });
    if (runState === 'paused') {
      resumeRef.current?.focus({ preventScroll: true });
    }
  }, [runState]);

  if (!game) {
    return (
      <div className="flex h-96 items-center justify-center rounded-panel border border-line bg-surface text-sm text-ink-muted">
        No game selected
      </div>
    );
  }

  const { manifest } = game;
  const definition = getGameDefinition(manifest.id);
  const pad =
    definition && definition.touch !== 'native' ? definition.touch : null;
  const pauseKeys = (definition?.pauseKeys ?? ['KeyP', 'Escape'])
    .map(keyName)
    .join(' or ');
  // The game's own palette is allowed exactly one job in the harness: the rule
  // above its screen, so each cabinet still feels distinct.
  const accentStyle = { '--game-accent': theme.colors.primary } as CSSProperties;
  const idle = runState === 'ready' || runState === 'ended';
  const running = runState === 'playing' || runState === 'paused';
  const announcement = {
    loading: '',
    ready: `${manifest.title} ready.`,
    playing: 'Run in progress.',
    paused: `Paused. Press ${pauseKeys} to resume.`,
    ended: `Run over. Score ${(currentScore.score ?? 0).toLocaleString()}, ${formatCoins(currentScore.coinsEarned ?? 0)} coins.`,
  }[runState];

  return (
    <div
      ref={shellRef}
      style={accentStyle}
      data-testid="game-shell"
      data-run-state={runState}
      className={cn(
        'run-shell mx-auto w-full overflow-hidden rounded-panel border border-line bg-surface shadow-raised',
        immersive && 'is-immersive',
        pad && 'has-pad'
      )}
    >
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {/* Run bar */}
      <div className="run-bar flex items-center gap-3 border-b-2 border-[color:var(--game-accent)] px-3 py-3 sm:gap-4 sm:px-4">
        {immersive && !fullscreen && onExit && (
          <Button
            size="sm"
            variant="ghost"
            className="w-9 px-0"
            aria-label="Back to hub"
            // Mid-run it pauses first, so a stray tap cannot throw the run away.
            onClick={runState === 'playing' ? handlePause : onExit}
          >
            <Icon name="arrow-left" size={18} />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-base font-bold text-ink sm:text-lg">
            {manifest.title}
          </h2>
          <div className="run-theme hidden truncate text-xs text-ink-faint sm:block">
            {theme.name}
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <Readout
            label="Score"
            value={(currentScore.score ?? 0).toLocaleString()}
          />
          <Readout
            label="Coins"
            value={formatCoins(currentScore.coinsEarned ?? 0)}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={idle ? 'primary' : 'secondary'}
            disabled={runState === 'loading'}
            aria-label={
              runState === 'ended'
                ? 'Play again'
                : idle
                  ? 'Start'
                  : runState === 'paused'
                    ? 'Resume'
                    : 'Pause'
            }
            className="max-sm:w-9 max-sm:px-0"
            onClick={
              idle
                ? handleStart
                : runState === 'paused'
                  ? handleResume
                  : handlePause
            }
          >
            <Icon
              name={
                runState === 'ended'
                  ? 'replay'
                  : running && runState !== 'paused'
                    ? 'pause'
                    : 'play'
              }
              size={14}
            />
            <span className="max-sm:hidden">
              {runState === 'ended'
                ? 'Play again'
                : runState === 'paused'
                  ? 'Resume'
                  : runState === 'playing'
                    ? 'Pause'
                    : 'Start'}
            </span>
          </Button>
          {canFullscreen && (
            <Button
              size="sm"
              variant="ghost"
              className="w-9 px-0"
              aria-label={fullscreen ? 'Leave full screen' : 'Full screen'}
              title={fullscreen ? 'Leave full screen' : 'Full screen'}
              onClick={() => {
                toggleFullscreen();
                // Space must keep reaching the game, not this button.
                if (runState === 'playing') focusCanvas();
              }}
            >
              <Icon name={fullscreen ? 'shrink' : 'expand'} size={18} />
            </Button>
          )}
        </div>
      </div>

      {/* Screen */}
      <div className="run-stage relative bg-canvas-deep">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label={`${manifest.title} game screen`}
          className="run-canvas mx-auto block"
          onContextMenu={e => e.preventDefault()}
          style={{
            aspectRatio: '4 / 3',
            height: 'auto',
            backgroundColor: '#000000',
            // Suppress browser-level touch gestures (pinch-zoom, swipe-back,
            // double-tap zoom) over the canvas so the game owns every touch.
            touchAction: 'none',
          }}
        />

        {runState === 'loading' && <LoadingOverlay title={manifest.title} />}
        {runState === 'ready' && (
          <ReadyOverlay
            manifest={manifest}
            best={best}
            startRef={startRef}
            onStart={handleStart}
          />
        )}
        {runState === 'paused' && (
          <PausedOverlay
            manifest={manifest}
            muted={audioManager.isMutedState()}
            resumeRef={resumeRef}
            onResume={handleResume}
            onEndRun={game.finishRun ? handleEndRun : undefined}
            onToggleSound={() => {
              audioManager.toggleMute();
              setSoundChanges(n => n + 1);
            }}
            onExit={immersive ? onExit : undefined}
          />
        )}
        {runState === 'ended' && (
          <ResultsOverlay
            result={currentScore}
            previousBest={best}
            onStart={handleStart}
            onExit={onExit}
          />
        )}
      </div>

      {pad && (
        <div className="run-pad-slot">
          {/* Idle, it only holds its space so the screen never jumps. The
              remount between runs lets go of anything still held. */}
          <div
            key={runState === 'playing' ? 'live' : 'idle'}
            className={runState === 'playing' ? undefined : 'invisible'}
            inert={runState !== 'playing'}
          >
            <TouchPad controls={pad} />
          </div>
        </div>
      )}

      {/* Run footer */}
      <div className="run-footer hidden flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-ink-faint sm:flex">
        <p className="min-w-0 flex-1 truncate">{manifest.description}</p>
        <span className="whitespace-nowrap">Pause: {pauseKeys}</span>
      </div>
    </div>
  );
}

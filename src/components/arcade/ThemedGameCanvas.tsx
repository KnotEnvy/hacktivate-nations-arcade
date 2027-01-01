// ===== src/components/arcade/ThemedGameCanvas.tsx =====
'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import { useCanvas } from '@/hooks/useCanvas';
import { useGameModule } from '@/hooks/useGameModule';
import type { GameModule, GameScore } from '@/lib/types';
import { GAME_CONFIG } from '@/lib/constants';
import type { CurrencyService } from '@/services/CurrencyService';
import type { AudioManager } from '@/services/AudioManager';
import type { AchievementService } from '@/services/AchievementService';
import { getGameTheme } from '@/lib/gameThemes';
import { onPlayerSettingsChange } from '@/lib/playerSettings';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { TouchPad } from './TouchPad';
import {
  ControlsOverlay,
  LoadingOverlay,
  PausedOverlay,
  ReadyOverlay,
  ResultsPanel,
  type RunResult,
} from './RunOverlays';
import { useRunControls, type RunState } from './useRunControls';
import { useRunLayout } from './useRunLayout';
import { useUprightCanvas } from './useUprightCanvas';
import { readBestScore, recordScore } from './runRecords';
import { getGameDefinition } from '@/games/definitions';
import { AVAILABLE_GAMES } from '@/data/Games';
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
  /** Shown under the results of a finished run. */
  nextGame?: ReactNode;
  /** A passing message from the hub. It takes the title's place in the run bar. */
  notice?: ReactNode;
}

/** A live value in the run's top bar, written straight to the page each frame. */
function Readout({
  label,
  valueRef,
  spokenOnly = false,
}: {
  label: string;
  valueRef: Ref<HTMLDivElement>;
  /** The game draws this figure, so only a screen reader needs it here. */
  spokenOnly?: boolean;
}) {
  return (
    <div className={spokenOnly ? 'sr-only' : 'min-w-0 text-right'}>
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted max-sm:tracking-wider">
        {label}
      </div>
      <div
        ref={valueRef}
        className="tabular font-display text-lg font-bold leading-tight text-ink max-sm:text-sm"
      />
    </div>
  );
}

const write = (element: HTMLElement | null, text: string) => {
  if (element && element.textContent !== text) element.textContent = text;
};

const keyName = (code: string) =>
  code.replace(/^Key/, '').replace('Escape', 'Esc');

const subtitleOf = (id: string): string | undefined =>
  AVAILABLE_GAMES.find(entry => entry.id === id)?.tagline;

export function ThemedGameCanvas({
  game,
  onGameEnd,
  onExit,
  currencyService,
  audioManager,
  achievementService,
  analyticsOwnerId,
  nextGame,
  notice,
}: ThemedGameCanvasProps) {
  const { canvasRef, fit, trackFrame } = useCanvas(
    GAME_CONFIG.CANVAS_WIDTH,
    GAME_CONFIG.CANVAS_HEIGHT
  );
  const scoreRef = useRef<HTMLDivElement>(null);
  const coinsRef = useRef<HTMLDivElement>(null);
  const showScore = useCallback((score: GameScore) => {
    write(scoreRef.current, (score.score ?? 0).toLocaleString());
    write(coinsRef.current, formatCoins(score.coinsEarned ?? 0));
  }, []);
  const followScore = useCallback(() => {
    showScore(game?.getScore?.() ?? EMPTY_SCORE);
  }, [game, showScore]);
  const {
    isInitialized,
    isRunning,
    startGame,
    stopGame,
    pauseGame,
    resumeGame,
  } = useGameModule(
    canvasRef.current,
    game,
    currencyService,
    audioManager,
    achievementService,
    analyticsOwnerId,
    trackFrame,
    followScore
  );

  const [runState, setRunState] = useState<RunState>('loading');
  const [result, setResult] = useState<RunResult | null>(null);
  const [unlocks, setUnlocks] = useState<string[]>([]);
  const [best, setBest] = useState(0);
  const [decided, setDecided] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [, setSoundChanges] = useState(0);
  const hasHandledGameOverRef = useRef(false);
  const resumeAfterControlsRef = useRef(false);
  const knownUnlocksRef = useRef(new Set<string>());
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

  const focusCanvas = useCallback(
    () => canvasRef.current?.focus({ preventScroll: true }),
    [canvasRef]
  );

  // What the results will list is whatever unlocks from here on.
  const markUnlocks = useCallback(() => {
    knownUnlocksRef.current = new Set(
      achievementService.getUnlockedAchievementIds?.() ?? []
    );
    setUnlocks([]);
  }, [achievementService]);
  const readUnlocks = useCallback(() => {
    setUnlocks(
      (achievementService.getAchievements?.() ?? [])
        .filter(a => a.unlocked && !knownUnlocksRef.current.has(a.id))
        .map(a => a.title)
    );
  }, [achievementService]);
  // The server's answer can arrive after the results are up.
  useEffect(
    () => achievementService.onAchievementsChanged?.(readUnlocks),
    [achievementService, readUnlocks]
  );

  // The game is on screen before Start, not a black box. One with its own start
  // screen opens straight on it; nothing counts until it is played.
  useEffect(() => {
    if (!isInitialized || !game) return;
    hasHandledGameOverRef.current = false;
    setResult(null);
    setDecided(false);
    setControlsOpen(false);
    setBest(readBestScore(game.manifest.id));
    markUnlocks();
    showScore(game.getScore?.() || EMPTY_SCORE);
    if (game.opensOnTitle?.()) {
      setRunState('playing');
      startGame();
      focusCanvas();
    } else {
      setRunState('ready');
    }
    renderFrame();
  }, [
    isInitialized,
    game,
    renderFrame,
    markUnlocks,
    showScore,
    startGame,
    focusCanvas,
  ]);

  // Shows the results once per run, however it ended.
  const completeRun = useCallback(() => {
    if (!game || hasHandledGameOverRef.current) return;
    hasHandledGameOverRef.current = true;
    const finalScore = game.getScore?.() || EMPTY_SCORE;
    const played = game.hasPlayed?.() ?? true;
    // Handed over once: never twice, and never for a run nobody played.
    const toRecord = game.takeRunResult ? game.takeRunResult() : finalScore;
    const id = game.manifest.id;
    setResult({
      score: finalScore.score ?? 0,
      coins: finalScore.coinsEarned ?? 0,
      timeMs: game.getClockMs?.() ?? finalScore.timePlayedMs ?? 0,
      previousBest: played
        ? recordScore(id, finalScore.score ?? 0)
        : readBestScore(id),
      ending: game.getEnding?.() ?? 'lost',
      played,
    });
    showScore(finalScore);
    readUnlocks();
    setControlsOpen(false);
    setRunState('ended');
    stopGame();
    renderFrame();
    if (toRecord) onGameEnd?.(toRecord);
  }, [game, stopGame, onGameEnd, renderFrame, showScore, readUnlocks]);

  useEffect(() => {
    if (!game || !isInitialized) return;

    const syncGameState = () => {
      if (game.isGameOver?.()) {
        completeRun();
        return;
      }
      setDecided(game.isDecided?.() ?? false);
    };
    // Closing the page on a game's own recap must not lose the run.
    const onPageHide = () => {
      if (game.isDecided?.() && !game.isGameOver?.()) game.finishRun?.();
      syncGameState();
    };

    syncGameState();
    const interval = window.setInterval(syncGameState, 80);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(interval);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [game, isInitialized, completeRun]);

  const tall = useUprightCanvas(
    canvasRef,
    game,
    isInitialized && !!getGameDefinition(gameId ?? '')?.upright,
    renderFrame
  );

  // A comfort setting changed from the pause card shows on the frame behind it.
  useEffect(() => {
    if (!isInitialized || isRunning) return;
    return onPlayerSettingsChange(renderFrame);
  }, [isInitialized, isRunning, renderFrame]);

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

  const handleStart = () => {
    if (!game) return;
    if (runState === 'ended') {
      game.restart?.();
      hasHandledGameOverRef.current = false;
      setResult(null);
      setDecided(false);
      showScore(game.getScore?.() || EMPTY_SCORE);
      setBest(readBestScore(game.manifest.id));
    }
    markUnlocks();
    setControlsOpen(false);
    focusCanvas();
    setRunState('playing');
    startGame();
  };
  const handlePause = () => {
    // A decided run has nothing left to pause.
    if (runState !== 'playing') return;
    if (game?.isGameOver?.() || game?.isDecided?.()) return;
    setRunState('paused');
    pauseGame();
  };
  const handleAutoPause = () => {
    // Nothing is at stake on a start screen, so looking away costs nothing.
    if (game?.opensOnTitle?.() && !game.hasPlayed?.()) return;
    handlePause();
  };
  const handleResume = () => {
    setControlsOpen(false);
    if (runState !== 'paused') return;
    focusCanvas();
    setRunState('playing');
    resumeGame();
  };
  const handleEndRun = () => {
    // Some games only finish from their running state.
    game?.resume?.();
    if (game?.quitRun) game.quitRun();
    else game?.finishRun?.();
    // Not every isGameOver() notices a run that was ended from outside.
    completeRun();
  };
  const openControls = () => {
    resumeAfterControlsRef.current = runState === 'playing' && !decided;
    handlePause();
    setControlsOpen(true);
  };
  const closeControls = () => {
    setControlsOpen(false);
    if (resumeAfterControlsRef.current) handleResume();
  };

  useRunControls({
    shellRef,
    state: runState,
    gameId,
    onStart: handleStart,
    onPause: handlePause,
    onAutoPause: handleAutoPause,
    onResume: handleResume,
  });
  const { immersive, fullscreen, canFullscreen, toggleFullscreen } =
    useRunLayout(shellRef, handleAutoPause);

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
    if (runState === 'paused' && !controlsOpen) {
      resumeRef.current?.focus({ preventScroll: true });
    }
  }, [runState, controlsOpen]);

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
  const subtitle = subtitleOf(manifest.id);
  // The game's own palette is allowed exactly one job in the harness: the rule
  // above its screen, so each cabinet still feels distinct.
  const accentStyle = {
    '--game-accent': theme.colors.primary,
  } as CSSProperties;
  const ended = runState === 'ended';
  const announcement = {
    loading: '',
    ready: `${manifest.title} ready.`,
    playing: 'Run in progress.',
    paused: `Paused. Press ${pauseKeys} to resume.`,
    ended: `Run over. Score ${(result?.score ?? 0).toLocaleString()}, ${formatCoins(result?.coins ?? 0)} coins.`,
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
        ended && 'is-ended',
        pad && 'has-pad'
      )}
    >
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {/* Run bar. One line, so a phone keeps its height for the game. */}
      <div className="run-bar flex items-center gap-2 border-b-2 border-[color:var(--game-accent)] px-3 py-3 sm:gap-4 sm:px-4">
        {immersive && !fullscreen && onExit && (
          <Button
            size="sm"
            variant="ghost"
            className="w-9 px-0"
            aria-label="Back to hub"
            // Mid-run it pauses first, so a stray tap cannot throw the run away.
            onClick={
              runState === 'playing' && !decided && game.hasPlayed?.() !== false
                ? handlePause
                : onExit
            }
          >
            <Icon name="arrow-left" size={18} />
          </Button>
        )}
        <div className="relative min-w-0 flex-1">
          <div className={notice ? 'invisible' : undefined}>
            <h2
              className={cn(
                'font-display font-bold leading-tight text-ink max-sm:line-clamp-2 max-sm:text-sm sm:text-lg',
                // The smallest phones have room for two figures or a name.
                !definition?.showsScore && 'max-[359px]:sr-only'
              )}
            >
              {manifest.title}
            </h2>
            <div className="run-theme text-xs text-ink-muted max-sm:hidden">
              {subtitle}
            </div>
          </div>
          {notice && (
            <div className="absolute inset-x-0 -inset-y-2 flex items-center">
              {notice}
            </div>
          )}
        </div>

        {/* On a phone a notice needs this room as well. */}
        <div
          className={cn(
            'flex items-center gap-2 sm:gap-5',
            notice && 'max-sm:hidden'
          )}
        >
          <Readout
            label="Score"
            valueRef={scoreRef}
            spokenOnly={definition?.showsScore}
          />
          <Readout label="Coins" valueRef={coinsRef} />
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="max-lg:w-9 max-lg:px-0"
            aria-label="Controls"
            aria-expanded={controlsOpen}
            disabled={runState === 'loading'}
            onClick={controlsOpen ? closeControls : openControls}
          >
            <Icon name="help" size={16} />
            <span className="max-lg:hidden">Controls</span>
          </Button>
          {/* The results below have their own Play again. */}
          {!ended && (
            <Button
              size="sm"
              variant={runState === 'ready' ? 'primary' : 'secondary'}
              disabled={runState === 'loading' || decided}
              aria-label={
                runState === 'ready' || runState === 'loading'
                  ? 'Start'
                  : runState === 'paused'
                    ? 'Resume'
                    : 'Pause'
              }
              className="max-sm:w-9 max-sm:px-0"
              onClick={
                runState === 'ready'
                  ? handleStart
                  : runState === 'paused'
                    ? handleResume
                    : handlePause
              }
            >
              <Icon
                name={runState === 'playing' ? 'pause' : 'play'}
                size={14}
              />
              <span className="max-sm:hidden">
                {runState === 'paused'
                  ? 'Resume'
                  : runState === 'playing'
                    ? 'Pause'
                    : 'Start'}
              </span>
            </Button>
          )}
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

      <div className="run-body">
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
              aspectRatio: tall
                ? `${GAME_CONFIG.CANVAS_WIDTH} / ${tall}`
                : '4 / 3',
              width: tall
                ? `min(100cqw, calc(100cqh * ${GAME_CONFIG.CANVAS_WIDTH / tall}))`
                : undefined,
              height: 'auto',
              backgroundColor: '#000000',
              // Suppress browser-level touch gestures (pinch-zoom, swipe-back,
              // double-tap zoom) over the canvas so the game owns every touch.
              touchAction: 'none',
            }}
          />

          {runState === 'loading' && <LoadingOverlay title={manifest.title} />}
          {runState === 'ready' && !controlsOpen && (
            <ReadyOverlay
              manifest={manifest}
              best={best}
              startRef={startRef}
              onStart={handleStart}
            />
          )}
          {runState === 'paused' && !controlsOpen && (
            <PausedOverlay
              manifest={manifest}
              muted={audioManager.isMutedState()}
              resumeRef={resumeRef}
              onResume={handleResume}
              onEndRun={
                game.finishRun && game.hasPlayed?.() !== false
                  ? handleEndRun
                  : undefined
              }
              onToggleSound={() => {
                audioManager.toggleMute();
                setSoundChanges(n => n + 1);
              }}
              onExit={immersive ? onExit : undefined}
            />
          )}
          {controlsOpen && (
            <ControlsOverlay manifest={manifest} onClose={closeControls} />
          )}
        </div>

        {/* Beside or below the screen, never over the game's own ending. */}
        {ended && result && (
          <ResultsPanel
            result={result}
            unlocks={unlocks}
            onStart={handleStart}
            onExit={onExit}
            nextGame={nextGame}
          />
        )}
      </div>

      {pad && !ended && (
        <div className="run-pad-slot">
          {/* Idle, it only holds its space so the screen never jumps. The
              remount between runs lets go of anything still held. */}
          <div
            key={runState === 'playing' ? 'live' : 'idle'}
            className={runState === 'playing' ? undefined : 'invisible'}
            inert={runState !== 'playing'}
          >
            <TouchPad controls={pad} compact={!!definition?.upright} />
          </div>
        </div>
      )}

      {/* Run footer */}
      {!ended && (
        <div className="run-footer hidden flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-ink-muted sm:flex">
          <p className="min-w-0 flex-1">{manifest.description}</p>
          <span className="whitespace-nowrap [@media(pointer:coarse)]:hidden">
            Pause: {pauseKeys}
          </span>
        </div>
      )}
    </div>
  );
}

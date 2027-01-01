// ===== src/hooks/useGameModule.ts =====
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameModule, Services } from '@/lib/types';
import { useInput } from '@/hooks/useInput';
import type { AudioManager } from '@/services/AudioManager';
import { getGameDefinition } from '@/games/definitions';
import { DEFAULT_GAMEPAD, GamepadKeys } from '@/services/virtualKeys';
import { Analytics } from '@/services/Analytics';
import type { CurrencyService } from '@/services/CurrencyService';
import type { AchievementService } from '@/services/AchievementService';

export function useGameModule(
  canvas: HTMLCanvasElement | null,
  game: GameModule | null,
  currencyService: CurrencyService,
  audioManager: AudioManager,
  achievementService: AchievementService,
  analyticsOwnerId?: string | null,
  /** Called with the real frame time in seconds, before the game updates. */
  onFrame?: (seconds: number) => void,
  /** Called after each frame is drawn. */
  onDrawn?: () => void
) {
  const { input } = useInput(canvas);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const servicesRef = useRef<Services | null>(null);
  const animationFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const onFrameRef = useRef(onFrame);
  const onDrawnRef = useRef(onDrawn);
  useEffect(() => {
    onFrameRef.current = onFrame;
    onDrawnRef.current = onDrawn;
  });

  useEffect(() => {
    if (!canvas || !game) return;

    // Initialize services
    const audio = audioManager; // Use the passed AudioManager instance
    const analytics = new Analytics(analyticsOwnerId);
    const currency = currencyService;
    const achievements = achievementService;

    const services: Services = { input, audio, analytics, currency, achievements };
    servicesRef.current = services;

    // AudioManager is already initialized in the ArcadeHub, no need to init again
    void analytics.init();
    currency.init();

    // Initialize game
    game.init(canvas, services);
    setIsInitialized(true);

    return () => {
      game.destroy?.();
    };
  }, [canvas, game, currencyService, audioManager, achievementService, input, analyticsOwnerId]);

  useEffect(() => {
    if (!isInitialized || !game) return;

    const definition = getGameDefinition(game.manifest.id);
    const gamepad = new GamepadKeys({
      ...DEFAULT_GAMEPAD,
      ...definition?.gamepad,
    });
    input.setLatching(!definition?.ownEvents);
    input.setActive(isRunning);

    const gameLoop = (currentTime: number) => {
      gamepad.poll();
      // The first frame's timestamp can predate the moment the loop started.
      const elapsed = Math.max(0, (currentTime - lastTimeRef.current) / 1000);
      onFrameRef.current?.(elapsed);
      const deltaTime = Math.min(elapsed, 0.05);
      lastTimeRef.current = currentTime;

      game.update(deltaTime);

      const ctx = canvas?.getContext('2d');
      if (ctx) {
        game.render(ctx);
      }
      input.endFrame();
      onDrawnRef.current?.();

      if (isRunning) {
        animationFrameRef.current = requestAnimationFrame(gameLoop);
      }
    };

    if (isRunning) {
      lastTimeRef.current = performance.now();
      animationFrameRef.current = requestAnimationFrame(gameLoop);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      gamepad.release();
    };
  }, [isInitialized, isRunning, game, canvas, input]);

  const startGame = useCallback(() => setIsRunning(true), []);
  // Stable: the shell's score poll depends on it.
  const stopGame = useCallback(() => setIsRunning(false), []);
  const pauseGame = () => {
    setIsRunning(false);
    game?.pause?.();
  };
  const resumeGame = () => {
    setIsRunning(true);
    game?.resume?.();
  };

  return {
    isInitialized,
    isRunning,
    startGame,
    stopGame,
    pauseGame,
    resumeGame,
    services: servicesRef.current,
  };
}

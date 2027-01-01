'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { isControlActivation } from '@/services/InputManager';
import { sendKey } from '@/services/virtualKeys';
import { getGameDefinition } from '@/games/definitions';

export type RunState = 'loading' | 'ready' | 'playing' | 'paused' | 'ended';

interface RunControls {
  shellRef: RefObject<HTMLDivElement | null>;
  state: RunState;
  gameId: string | undefined;
  /** Start a new run, or play again from the results. */
  onStart: () => void;
  onPause: () => void;
  /** The pause nobody asked for: the player looked or reached away. */
  onAutoPause: () => void;
  onResume: () => void;
}

const DEFAULT_PAUSE_KEYS = ['KeyP', 'Escape'];
const PAD_A = 0;
const PAD_START = 9;
/**
 * Buttons mashed as a run ends must not dismiss its results: at the results a
 * press counts only once presses have paused this long.
 */
export const RESULTS_QUIET_MS = 500;
const CONFIRM_KEYS = /^(Space|Enter|NumpadEnter)$/;
const OUTSIDE_CONTROLS =
  'button, a[href], input, select, textarea, [role="dialog"], [role="menu"]';

const padButtons = (): Set<number> => {
  const down = new Set<number>();
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (!pad?.connected) continue;
    if (pad.buttons[PAD_A]?.pressed) down.add(PAD_A);
    if (pad.buttons[PAD_START]?.pressed) down.add(PAD_START);
  }
  return down;
};

/**
 * Who hears the keyboard and gamepad during a run, and when it pauses by
 * itself. Games only ever receive fresh key presses made while a run is live.
 */
export function useRunControls(controls: RunControls): void {
  const latest = useRef(controls);
  useEffect(() => {
    latest.current = controls;
  });
  const held = useRef(new Set<string>());
  const lastPress = useRef(0);
  /** Whether the latest press was one that counts at the results. */
  const counts = useRef(false);
  const takePress = useRef((repeat = false) => {
    const now = performance.now();
    counts.current = !repeat && now - lastPress.current >= RESULTS_QUIET_MS;
    lastPress.current = now;
  }).current;

  useEffect(() => {
    if (controls.state === 'ended') {
      lastPress.current = performance.now();
      counts.current = false;
    }
    if (controls.state !== 'playing') return;
    const keys = held.current;
    return () => {
      // Games with their own listeners would otherwise keep these held.
      for (const code of [...keys]) {
        keys.delete(code);
        sendKey('keyup', code);
      }
    };
  }, [controls.state]);

  useEffect(() => {
    const isOurs = (target: EventTarget | null): boolean =>
      !(target instanceof Node) ||
      target === document ||
      target === document.body ||
      target === document.documentElement ||
      latest.current.shellRef.current?.contains(target) === true;

    // Capture on window runs before every game and InputManager listener.
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isOurs(e.target)) return;
      const { state, gameId, onPause, onResume } = latest.current;
      const running = state === 'playing';
      if (state === 'ended' && CONFIRM_KEYS.test(e.code)) {
        takePress(e.repeat);
        if (!counts.current) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      const pauseKeys =
        (gameId && getGameDefinition(gameId)?.pauseKeys) || DEFAULT_PAUSE_KEYS;
      if (
        (running || state === 'paused') &&
        pauseKeys.includes(e.code) &&
        !(e.ctrlKey || e.metaKey || e.altKey)
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) (running ? onPause : onResume)();
        return;
      }
      if (isControlActivation(e)) {
        // The focused button acts once; the game never hears it.
        if (e.repeat) e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (!running) {
        if (
          e.target instanceof HTMLCanvasElement &&
          /^(Space|Arrow)/.test(e.code)
        ) {
          e.preventDefault();
        }
        e.stopPropagation();
        return;
      }
      // Held since before the run went live, so not a press in this run.
      if (e.repeat && !held.current.has(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      held.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      held.current.delete(e.code);
      // Space clicks a button on release, wherever it went down.
      const { state } = latest.current;
      if (state === 'ended' && e.code === 'Space' && !counts.current) {
        e.preventDefault();
      }
    };

    // The same rule for a finger or a mouse that was mashing a fire button.
    const onPointerDown = (e: Event) => {
      if (latest.current.state === 'ended') takePress();
      onReachOutside(e);
    };
    const onClick = (e: MouseEvent) => {
      if (
        latest.current.state === 'ended' &&
        e.detail > 0 &&
        !counts.current &&
        e.target instanceof Element &&
        e.target.closest('.run-results')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    // Looking away, or reaching for the page's own controls, never costs a life.
    const pauseIfPlaying = () => {
      if (latest.current.state === 'playing') latest.current.onAutoPause();
    };
    const onVisibility = () => {
      if (document.hidden) pauseIfPlaying();
    };
    const onReachOutside = (e: Event) => {
      const target = e.target;
      if (!(target instanceof Element) || isOurs(target)) return;
      if (target.closest(OUTSIDE_CONTROLS)) pauseIfPlaying();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', pauseIfPlaying);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onReachOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', pauseIfPlaying);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onReachOutside);
    };
  }, [takePress]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    let previous = padButtons();
    let frame = 0;
    const poll = () => {
      frame = requestAnimationFrame(poll);
      const down = padButtons();
      const pressed = (button: number) =>
        down.has(button) && !previous.has(button);
      const start = pressed(PAD_START);
      const confirm = pressed(PAD_A);
      previous = down;
      if (!start && !confirm) return;
      takePress();
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      const { state, gameId, onStart, onPause, onResume } = latest.current;
      // A game that maps Start itself keeps it.
      const ownsStart = !!(
        gameId && getGameDefinition(gameId)?.gamepad?.[PAD_START]
      );
      if (start && !ownsStart && state === 'playing') onPause();
      else if ((confirm || (start && !ownsStart)) && state === 'paused') {
        onResume();
      } else if (
        (confirm || start) &&
        (state === 'ready' || (state === 'ended' && counts.current))
      ) {
        onStart();
      }
    };
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [takePress]);
}

'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { GAME_CONFIG } from '@/lib/constants';
import type { GameModule } from '@/lib/types';

// An upright phone shows the 4:3 picture about 390 CSS px wide. A game whose
// definition says `upright: true` gets a taller canvas there instead: the same
// 800 units wide, and as tall as the room under the shell's top bar. The shell
// owns the size, and the game draws for whatever height its canvas has.

const UPRIGHT = '(pointer: coarse) and (orientation: portrait)';
const MIN_HEIGHT = 1200;
/** With a touch pad underneath there is less room, and the picture keeps the width. */
const MIN_HEIGHT_OVER_PAD = 800;
const MAX_HEIGHT = 1650;

/** The tall canvas's height for `room` CSS px under a picture `width` wide. */
export function uprightHeight(
  room: number,
  width: number,
  overPad = false
): number {
  const height = (GAME_CONFIG.CANVAS_WIDTH * room) / width;
  return Math.max(
    overPad ? MIN_HEIGHT_OVER_PAD : MIN_HEIGHT,
    Math.min(MAX_HEIGHT, Math.floor(height / 20) * 20)
  );
}

/**
 * Keeps the canvas the right shape as the phone turns, mid-run or not.
 * Returns the tall height in use, or null for 4:3.
 */
export function useUprightCanvas(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  game: GameModule | null,
  enabled: boolean,
  redraw: () => void
): number | null {
  const [tall, setTall] = useState<number | null>(null);
  const redrawRef = useRef(redraw);
  useEffect(() => {
    redrawRef.current = redraw;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = canvas?.parentElement;
    if (!canvas || !stage || !game || !enabled) return;
    const query = window.matchMedia?.(UPRIGHT);
    // The pad leaves when the run ends; the picture keeps its shape over it.
    let padHeight = 0;

    const apply = () => {
      let next: number | null = null;
      if (query?.matches && stage.clientWidth) {
        const pad = canvas
          .closest('.run-shell')
          ?.querySelector<HTMLElement>('.run-pad-slot');
        if (pad) padHeight = pad.offsetHeight;
        // Measured to the foot of the window, not of the stage, so the picture
        // keeps its shape when the results take the space under it.
        const room =
          window.innerHeight - stage.getBoundingClientRect().top - padHeight;
        next = uprightHeight(room, stage.clientWidth, padHeight > 0);
      }
      setTall(next);
      const height = next ?? GAME_CONFIG.CANVAS_HEIGHT;
      if (canvas.height === height) return;
      game.resize?.(GAME_CONFIG.CANVAS_WIDTH, height);
      redrawRef.current();
    };

    apply();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(stage);
    window.addEventListener('resize', apply);
    query?.addEventListener?.('change', apply);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', apply);
      query?.removeEventListener?.('change', apply);
      if (canvas.height !== GAME_CONFIG.CANVAS_HEIGHT) {
        canvas.height = GAME_CONFIG.CANVAS_HEIGHT;
      }
      setTall(null);
    };
  }, [canvasRef, game, enabled]);

  return tall;
}

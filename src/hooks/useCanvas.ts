import { useCallback, useEffect, useRef, useState } from 'react';
import {
  attachSurface,
  pickSurfaceScale,
  type Surface,
} from '@/games/shared/render/surface';

const SLOW_FRAME = 0.024;
const SAMPLE_FRAMES = 90;

/** The run's canvas: fixed logical size, backing resolution fit to the screen. */
export function useCanvas(width: number, height: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);
  const surfaceRef = useRef<Surface | null>(null);
  const ceiling = useRef(Infinity);
  const sample = useRef({ frames: 0, time: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    surfaceRef.current = attachSurface(canvas, width, height);
    setCtx(context);
    return () => {
      surfaceRef.current?.detach();
      surfaceRef.current = null;
    };
  }, [width, height]);

  /** Match the backing store to the displayed size. True if it was redrawn. */
  const fit = useCallback((): boolean => {
    const surface = surfaceRef.current;
    const canvas = canvasRef.current;
    if (!surface || !canvas) return false;
    const wanted = Math.min(
      ceiling.current,
      pickSurfaceScale(canvas.clientWidth, width, window.devicePixelRatio || 1)
    );
    if (wanted === surface.scale) return false;
    surface.setScale(wanted);
    return true;
  }, [width]);

  /** Feed real frame times; drops resolution once on a machine that struggles. */
  const trackFrame = useCallback((seconds: number) => {
    const surface = surfaceRef.current;
    const s = sample.current;
    if (!surface || surface.scale <= 1 || seconds > 0.25) return;
    s.frames++;
    s.time += seconds;
    if (s.frames < SAMPLE_FRAMES) return;
    if (s.time / s.frames > SLOW_FRAME) {
      ceiling.current = Math.max(1, surface.scale - 0.5);
      surface.setScale(ceiling.current);
    }
    s.frames = s.time = 0;
  }, []);

  return { canvasRef, ctx, fit, trackFrame };
}

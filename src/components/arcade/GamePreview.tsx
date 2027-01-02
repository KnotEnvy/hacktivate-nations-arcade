'use client';

// A few seconds of a game in play, looping. The files come from
// scripts/capture-previews.mjs. Reduced motion and data saver get the still.

import { useEffect, useRef, useState } from 'react';
import { getPlayerSettings, onPlayerSettingsChange } from '@/lib/playerSettings';
import { prefersLightData } from '@/lib/network';
import { cn } from '@/lib/utils';

/** False until the browser is known to want moving pictures. */
export function useMovingPreviews(): boolean {
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const decide = () =>
      setMoving(!reduced?.matches && !getPlayerSettings().reducedMotion && !prefersLightData());
    decide();
    reduced?.addEventListener?.('change', decide);
    const off = onPlayerSettingsChange(decide);
    return () => {
      reduced?.removeEventListener?.('change', decide);
      off();
    };
  }, []);
  return moving;
}

export function GamePreview({
  gameId,
  moving,
  large = false,
  className,
}: {
  gameId: string;
  /** The front page's stage. Everywhere else they are small and get the half-size files. */
  large?: boolean;
  /** Play the loop; otherwise the still is shown, or the loop holds. */
  moving: 'play' | 'hold' | 'still';
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const still = moving === 'still';

  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === 'undefined') return;
    // Half of it at least: a sliver at the foot of a phone does not fetch a loop.
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting && entry.intersectionRatio >= 0.5),
      { threshold: [0, 0.5] }
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [still]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (moving === 'play' && onScreen) {
      // React does not set the attribute, and unmuted video may not autoplay.
      video.muted = true;
      // Refused autoplay leaves the still, which is fine.
      video.play()?.catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
  }, [moving, onScreen]);

  const shared = cn('block aspect-[4/3] w-full bg-canvas-deep object-cover', className);
  const file = `/previews/${gameId}${large ? '' : '-small'}`;
  const [width, height] = large ? [640, 480] : [320, 240];
  if (still) {
    // The same file is the video's poster, so it is fetched once.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${file}.jpg`} alt="" width={width} height={height} className={shared} />;
  }
  return (
    <video
      ref={videoRef}
      src={`${file}.webm`}
      poster={`${file}.jpg`}
      width={width}
      height={height}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      tabIndex={-1}
      className={shared}
    />
  );
}

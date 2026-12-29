'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';

/** Touch devices and narrow windows give the run the whole screen. */
const HANDHELD = '(pointer: coarse), (max-width: 640px)';

const subscribeHandheld = (onChange: () => void) => {
  const query = window.matchMedia?.(HANDHELD);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
};
const isHandheld = () => window.matchMedia?.(HANDHELD).matches ?? false;

export function useRunLayout(
  shellRef: RefObject<HTMLDivElement | null>,
  onLeaveFullscreen: () => void
) {
  const handheld = useSyncExternalStore(
    subscribeHandheld,
    isHandheld,
    () => false
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const onLeave = useRef(onLeaveFullscreen);
  useEffect(() => {
    onLeave.current = onLeaveFullscreen;
  });

  useEffect(() => {
    setCanFullscreen(!!document.fullscreenEnabled);
    const onChange = () => {
      const on =
        !!shellRef.current &&
        document.fullscreenElement === shellRef.current;
      setFullscreen(on);
      if (!on) onLeave.current();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [shellRef]);

  const toggleFullscreen = useCallback(() => {
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : shellRef.current?.requestFullscreen();
    // A refused request leaves the page as it was, which is fine.
    void request?.catch(() => {});
  }, [shellRef]);

  return {
    immersive: handheld || fullscreen,
    fullscreen,
    canFullscreen,
    toggleFullscreen,
  };
}

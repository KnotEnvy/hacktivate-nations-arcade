'use client';

// next/image's own lazy loading fetches well over a screen ahead, which on a
// phone is most of the front page. This asks only when the picture is near.

import Image, { type ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';

/** Give it a positioned parent with a size, as `fill` needs anyway. */
export function NearImage({ alt, ...props }: ImageProps) {
  const markRef = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const mark = markRef.current;
    if (!mark) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setNear(true),
      { rootMargin: '150px' }
    );
    observer.observe(mark);
    return () => observer.disconnect();
  }, []);

  if (near) return <Image alt={alt} {...props} />;
  return <span ref={markRef} aria-hidden className="absolute inset-0" />;
}

'use client';

// A suggestion shown once in a visit: when its moment first comes, until it is
// dismissed or the moment passes. It does not come back.

import { useCallback, useEffect, useState } from 'react';

const shown = new Set<string>();
const keyOf = (name: string) => `hna-guest-asked:${name}`;

const wasShown = (name: string): boolean => {
  try {
    return shown.has(name) || sessionStorage.getItem(keyOf(name)) !== null;
  } catch {
    return shown.has(name);
  }
};

const markShown = (name: string): void => {
  shown.add(name);
  try {
    sessionStorage.setItem(keyOf(name), '1');
  } catch {
    // Remembered for as long as the page is open.
  }
};

export function useGuestNudge(name: string, wanted: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!wanted) {
      setOpen(false);
    } else if (!wasShown(name)) {
      markShown(name);
      setOpen(true);
    }
  }, [name, wanted]);
  return { open: open && wanted, close: useCallback(() => setOpen(false), []) };
}

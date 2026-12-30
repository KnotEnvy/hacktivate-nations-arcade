'use client';

// Playing without an account. Everything here reads and writes this browser:
// no request is made for a guest, and nothing an account left behind is shown.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { setSaveOwner } from '@/games/shared/save/GameSave';
import { NO_PERKS } from '@/lib/payout';
import { AchievementService } from '@/services/AchievementService';
import { CurrencyService } from '@/services/CurrencyService';
import {
  buyGuestGame,
  chooseGuestStarter,
  onGuestChange,
  readGuest,
  recordGuestRun,
  setGuestActive,
  type GuestView,
} from '@/services/guest/guestStore';

const NOBODY: GuestView = {
  active: false,
  starter: null,
  games: [],
  coins: 0,
  runs: 0,
  full: false,
  hasProgress: false,
  kept: true,
  waiting: false,
};

export function useGuestPlay(signedIn: boolean, authLoading: boolean) {
  const [view, setView] = useState<GuestView>(NOBODY);
  /** The browser's storage has been read; the server cannot do that. */
  const [ready, setReady] = useState(false);
  /** A first game that another tab picked while this one had none. */
  const [pickedElsewhere, setPickedElsewhere] = useState<string | null>(null);
  const starter = useRef<string | null>(null);
  // The games' own copies of these, kept apart from any account's: a guest
  // counts no coins into an account's cache and earns no achievements.
  const [currency] = useState(() => new CurrencyService({ persist: false }));
  const [achievements] = useState(() => new AchievementService({ tracksOnly: true }));

  useEffect(() => {
    achievements.init();
    const read = () => {
      const next = readGuest();
      starter.current = next.starter;
      setView(next);
    };
    read();
    setReady(true);
    const stop = onGuestChange(read);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !event.key.startsWith('hna-guest')) return;
      const before = starter.current;
      read();
      if (before === null && starter.current) setPickedElsewhere(starter.current);
    };
    window.addEventListener('storage', onStorage);
    return () => {
      stop();
      window.removeEventListener('storage', onStorage);
    };
  }, [achievements]);

  const active = !signedIn && !authLoading && view.active;

  // A guest reads and writes the guest's saves, whoever was signed in before.
  useLayoutEffect(() => {
    if (active) setSaveOwner('guest');
  }, [active]);

  // Signing in ends guest play, so that signing out returns to the front page.
  useEffect(() => {
    if (signedIn && view.active) setGuestActive(false);
  }, [signedIn, view.active]);

  useEffect(() => {
    currency.setBalance(view.coins);
    // With no room for another run, a run is worth nothing, and says so.
    currency.setRewardModifiers(view.full ? { ...NO_PERKS, coinMultiplier: 0 } : NO_PERKS);
  }, [currency, view.coins, view.full]);

  const start = useCallback(() => setGuestActive(true), []);

  return {
    view,
    ready,
    pickedElsewhere,
    active,
    currency,
    achievements,
    start,
    choose: chooseGuestStarter,
    buy: buyGuestGame,
    record: recordGuestRun,
  };
}

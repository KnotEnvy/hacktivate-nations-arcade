'use client';

// Coins paid late for old achievements (api/arcade/progression/backPay.ts), and
// the one notice about them. They are in the balance already; this only tells.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { BackPay, SupabaseArcadeService } from '@/services/SupabaseArcadeService';

/** Loading the account does not wait longer than this for it. */
const WAIT_MS = 5_000;

export function useBackPay(session: Session | null, service: SupabaseArcadeService | null) {
  const [backPay, setBackPay] = useState<BackPay | null>(null);
  /** The newest payment told so far. */
  const told = useRef(0);
  const userId = session?.user.id;
  const accessToken = session?.access_token;

  useEffect(() => {
    told.current = 0;
    setBackPay(null);
  }, [userId]);

  const isNews = useCallback((next: BackPay) => {
    if (next.upTo <= told.current) return false;
    told.current = next.upTo;
    return true;
  }, []);

  /** Ask at sign-in. Null when nothing is owed or the answer is not coming. */
  const askBackPay = useCallback(
    async (from: SupabaseArcadeService, token: string) => {
      let timer: number | undefined;
      try {
        return await Promise.race([
          from.fetchBackPay({ accessToken: token }),
          new Promise<null>(resolve => {
            timer = window.setTimeout(() => resolve(null), WAIT_MS);
          }),
        ]);
      } catch (error) {
        console.warn('Back pay could not be asked for; next time:', error);
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    },
    []
  );

  /** What sign-in says is everything not seen yet. */
  const showAllBackPay = useCallback(
    (all: BackPay) => {
      if (isNews(all)) setBackPay(all);
    },
    [isNews]
  );

  /** A run was paid some: add it to a notice that is still open. */
  const showBackPay = useCallback(
    (next: BackPay) => {
      if (!isNews(next)) return;
      setBackPay(open => ({
        coins: next.coins + (open?.coins ?? 0),
        achievements: next.achievements + (open?.achievements ?? 0),
        upTo: next.upTo,
      }));
    },
    [isNews]
  );

  const dismissBackPay = useCallback(() => {
    setBackPay(null);
    if (!service || !accessToken || told.current === 0) return;
    // If this is lost, the notice comes back at the next sign-in. Nothing is paid twice.
    void service
      .markBackPaySeen(told.current, { accessToken })
      .catch(error => console.warn('Could not note that the notice was seen:', error));
  }, [accessToken, service]);

  return { backPay, askBackPay, showAllBackPay, showBackPay, dismissBackPay };
}

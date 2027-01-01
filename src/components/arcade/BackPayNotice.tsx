'use client';

import { formatCoins } from '@/lib/utils';
import type { BackPay } from '@/services/SupabaseArcadeService';
import { PageNotice } from './PageNotice';

/** Old achievements were paid: one notice for all of them. */
export function BackPayNotice({
  backPay,
  onDismiss,
}: {
  backPay: BackPay | null;
  onDismiss: () => void;
}) {
  if (!backPay) return null;
  const { coins, achievements } = backPay;
  return (
    <PageNotice
      good
      testId="back-pay"
      title={`You were owed ${formatCoins(coins)} coins for ${
        achievements === 1 ? 'an achievement' : `${achievements} achievements`
      } earned earlier.`}
      onDismiss={onDismiss}
    >
      They are in your balance now.
    </PageNotice>
  );
}

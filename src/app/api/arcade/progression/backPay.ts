// Until migration 005 an achievement was recorded without its coins. This pays
// those, once. 010 decides which rows they are and makes it happen once; the
// prices live in code, so they are sent along. Nothing here may fail a run or a
// sign-in: what goes wrong is logged, and tried again at the next one.

import { ACHIEVEMENTS } from '@/data/Achievements';
import type { createSupabaseServerClient } from '@/lib/supabase';
import {
  isMissingFunction,
  isMissingTable,
  reportMissingMigration,
  type DbError,
} from './database';

type Client = ReturnType<typeof createSupabaseServerClient>;

export interface BackPay {
  coins: number;
  achievements: number;
  /** The newest receipt in it, to say later that the player has seen it. */
  upTo: number;
}

const failed = (error: DbError) => {
  if (isMissingFunction(error) || isMissingTable(error)) {
    reportMissingMigration('Achievements from before 005 stay unpaid, and usernames are not checked.', '010');
  } else {
    console.error('[progression] back pay:', error.code ?? '', error.message);
  }
  return null;
};

/** Pay what is owed. Null when nothing was. */
export const payOwedAchievements = async (
  client: Client,
  userId: string
): Promise<BackPay | null> => {
  const { data: rows, error } = await client
    .from('achievements')
    .select('progress, unlocked_at')
    .eq('user_id', userId)
    .is('reward_awarded', null);
  // 42703: no such column. Before 005 nothing can be paid, which is logged there.
  if (error) return error.code === '42703' ? null : failed(error);
  // The others were paid at the time; 010 says how that shows.
  if (!rows?.some(row => row.progress === null && row.unlocked_at !== null)) return null;

  const { data, error: payError } = await client.rpc('pay_owed_achievements', {
    _user_id: userId,
    _rewards: ACHIEVEMENTS.map(({ id, reward }) => ({ id, reward })),
  });
  if (payError) return failed(payError);
  const paid = data as { coins: number; achievements: number; id: number | null } | null;
  return paid?.id ? { coins: paid.coins, achievements: paid.achievements, upTo: paid.id } : null;
};

/** Everything paid that the player has not closed the notice of. */
export const unseenBackPay = async (client: Client, userId: string): Promise<BackPay | null> => {
  const { data, error } = await client
    .from('achievement_back_pay')
    .select('id, coins, achievements')
    .eq('user_id', userId)
    .is('seen_at', null);
  if (error) return failed(error);
  if (!data?.length) return null;
  return data.reduce<BackPay>(
    (sum, row) => ({
      coins: sum.coins + row.coins,
      achievements: sum.achievements + row.achievements,
      upTo: Math.max(sum.upTo, row.id),
    }),
    { coins: 0, achievements: 0, upTo: 0 }
  );
};

export const markBackPaySeen = async (client: Client, userId: string, upTo: number) => {
  const { error } = await client
    .from('achievement_back_pay')
    .update({ seen_at: new Date().toISOString() })
    .eq('user_id', userId)
    .lte('id', upTo)
    .is('seen_at', null);
  if (error) failed(error);
};

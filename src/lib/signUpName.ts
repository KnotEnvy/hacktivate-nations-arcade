import type { User } from '@supabase/supabase-js';

/**
 * The name an account asked for at sign-up, or one made from its id. Anyone can
 * put anything in that data, so it may not even be text. The database has the
 * last word: a name it refuses is stored as "Player".
 */
export const signUpName = (user: Pick<User, 'id' | 'user_metadata'>): string => {
  const asked: unknown = user.user_metadata?.preferred_username;
  return (typeof asked === 'string' && asked.trim()) || `Player-${user.id.slice(0, 6)}`;
};

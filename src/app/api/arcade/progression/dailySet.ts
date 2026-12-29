// The day's three tasks: chosen here, from games the account owns, and stored
// once. Every request on the same day reads the same rows back.

import type { createSupabaseServerClient } from '@/lib/supabase';
import type { Json } from '@/lib/supabase.types';
import {
  createDailyChallengeId,
  DAILY_CHALLENGE_COUNT,
  getChallengeTemplateId,
  getDailyChallengeExpiresAt,
  getDayKey,
  isSwappedOut,
  pickDailyChallenges,
} from '@/lib/challenges';
import { sanitizeUnlockedGameIds } from '@/lib/gameCatalog';
import { DEFAULT_UNLOCKED_GAME_IDS } from '@/lib/unlocks';

type Client = ReturnType<typeof createSupabaseServerClient>;
type DbError = { message: string; code?: string };

const check = (step: string, error: DbError | null) => {
  if (error) throw new Error(`${step}: ${error.code ?? ''} ${error.message}`);
};

/** The games this account may play and be asked to play. */
export const ownedGameIds = (unlockedGames: string[] | null | undefined): string[] =>
  Array.from(
    new Set([...DEFAULT_UNLOCKED_GAME_IDS, ...sanitizeUnlockedGameIds(unlockedGames ?? [])])
  );

const readDay = async (client: Client, userId: string, dayKey: string) => {
  const { data, error } = await client
    .from('challenge_assignments')
    .select('*')
    .eq('user_id', userId)
    .gte('expires_at', new Date().toISOString());
  check('load challenges', error);
  return (data ?? []).filter(
    row => row.challenge_id.startsWith(`daily-${dayKey}-`) && !isSwappedOut(row)
  );
};

/** Today's assignments, creating whatever is missing of the three. */
export const ensureDailyChallenges = async (
  client: Client,
  userId: string,
  unlockedGames: string[] | null | undefined,
  now: Date = new Date()
) => {
  const dayKey = getDayKey(now);
  const owned = new Set(ownedGameIds(unlockedGames));
  const rows = await readDay(client, userId, dayKey);

  // Sets an older page chose can hold tasks for games this account does not
  // own. Those with nothing earned on them yet are swapped out.
  const unreachable = rows.filter(
    row => row.game_id && !owned.has(row.game_id) && row.progress === 0 && !row.completed_at
  );
  if (rows.length >= DAILY_CHALLENGE_COUNT && unreachable.length === 0) return rows;

  const kept = rows.filter(row => !unreachable.includes(row));
  const expiresAt = getDailyChallengeExpiresAt(createDailyChallengeId(dayKey, 'any'))!;
  const picks = pickDailyChallenges({
    seed: userId,
    dayKey,
    ownedGameIds: Array.from(owned),
    heldTemplateIds: kept.map(row => getChallengeTemplateId(row.challenge_id)),
  }).map(template => ({
    challengeId: createDailyChallengeId(dayKey, template.templateId),
    title: template.title,
    description: template.description,
    type: template.type,
    gameId: template.gameId ?? null,
    target: template.target,
    reward: template.reward,
  }));
  const retire = unreachable.map(row => row.challenge_id);

  const { error } = await client.rpc('assign_daily_challenges', {
    _user_id: userId,
    _expires_at: expiresAt,
    _challenges: picks as unknown as Json,
    _retire: retire,
  });

  // Without 007 there is no lock, but every request for this account and day
  // picks the same tasks, and an existing row is never written over.
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    if (retire.length > 0) {
      const { error: retireError } = await client
        .from('challenge_assignments')
        .update({ expires_at: now.toISOString() })
        .eq('user_id', userId)
        .in('challenge_id', retire)
        .eq('progress', 0)
        .is('completed_at', null);
      check('retire challenges', retireError);
    }
    if (picks.length > 0) {
      const { error: insertError } = await client.from('challenge_assignments').upsert(
        picks.map(pick => ({
          user_id: userId,
          challenge_id: pick.challengeId,
          title: pick.title,
          description: pick.description,
          type: pick.type,
          game_id: pick.gameId,
          target: pick.target,
          progress: 0,
          reward: pick.reward,
          completed_at: null,
          expires_at: expiresAt,
        })),
        { onConflict: 'user_id,challenge_id', ignoreDuplicates: true }
      );
      check('assign challenges', insertError);
    }
  } else {
    check('assign challenges', error);
  }

  return readDay(client, userId, dayKey);
};

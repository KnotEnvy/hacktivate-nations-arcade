-- Daily challenges chosen once per account per day, and a record of whether each
-- leaderboard score arrived live or late. Safe to run more than once; deletes
-- nothing. The app works without it. Apply after 005.

begin;

-- 'live', 'late', or null when unknown (every score from before this file).
-- Each recorded run inserts its own rows, so a column default is enough.
alter table public.leaderboard_scores add column if not exists arrival text;
alter table public.leaderboard_scores
  alter column arrival set default nullif(current_setting('arcade.score_arrival', true), '');

-- commit_arcade_session from 005, labelling the scores it inserts.
create or replace function public.commit_arcade_session_checked(
  _user_id uuid,
  _mutation_id text,
  _expected_games_played integer,
  _game_id text,
  _score integer,
  _reward integer,
  _bonus_coins integer,
  _play_seconds integer,
  _level integer,
  _experience integer,
  _stats jsonb,
  _settings jsonb,
  _achievements jsonb,
  _challenges jsonb,
  _arrival text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  -- Local to this transaction.
  perform set_config('arcade.score_arrival', coalesce(_arrival, ''), true);
  v_result := public.commit_arcade_session(
    _user_id, _mutation_id, _expected_games_played, _game_id, _score, _reward,
    _bonus_coins, _play_seconds, _level, _experience, _stats, _settings,
    _achievements, _challenges
  );
  perform set_config('arcade.score_arrival', '', true);
  return v_result;
end;
$$;

-- Store a day's tasks, one request at a time per account, so two first logins
-- get the same three. `_retire` lists tasks the account cannot do: one is set
-- aside (kept, expired) only while nothing has been earned on it.
create or replace function public.assign_daily_challenges(
  _user_id uuid,
  _expires_at timestamptz,
  _challenges jsonb,
  _retire text[]
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_have integer;
  v_added integer;
begin
  perform 1 from public.player_state where user_id = _user_id for update;

  update public.challenge_assignments
     set expires_at = now(), updated_at = now()
   where user_id = _user_id
     and challenge_id = any(coalesce(_retire, '{}'))
     and expires_at = _expires_at
     and progress = 0
     and completed_at is null
     and claimed_at is null;

  select count(*) into v_have
    from public.challenge_assignments
   where user_id = _user_id and expires_at = _expires_at;

  insert into public.challenge_assignments (
    user_id, challenge_id, title, description, type, game_id, target, progress,
    reward, expires_at
  )
  select _user_id,
         item ->> 'challengeId',
         item ->> 'title',
         item ->> 'description',
         (item ->> 'type')::public.challenge_type,
         item ->> 'gameId',
         (item ->> 'target')::integer,
         0,
         (item ->> 'reward')::integer,
         _expires_at
    from jsonb_array_elements(_challenges) with ordinality as list(item, position)
   where not exists (
           select 1 from public.challenge_assignments a
            where a.user_id = _user_id and a.challenge_id = item ->> 'challengeId'
         )
   order by position
   limit greatest(3 - v_have, 0)
  on conflict (user_id, challenge_id) do nothing;

  get diagnostics v_added = row_count;
  return v_added;
end;
$$;

revoke all on function public.commit_arcade_session_checked(
  uuid, text, integer, text, integer, integer, integer, integer, integer, integer,
  jsonb, jsonb, jsonb, jsonb, text
) from public, anon, authenticated;
grant execute on function public.commit_arcade_session_checked(
  uuid, text, integer, text, integer, integer, integer, integer, integer, integer,
  jsonb, jsonb, jsonb, jsonb, text
) to service_role;

revoke all on function public.assign_daily_challenges(uuid, timestamptz, jsonb, text[])
  from public, anon, authenticated;
grant execute on function public.assign_daily_challenges(uuid, timestamptz, jsonb, text[])
  to service_role;

commit;

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';

-- Progression, rewards and account data.
-- Non-destructive and safe to run again. Apply after 002, 003 and 004.
-- If 003 or 004 is ever run again, run this afterwards: they restore older
-- versions of functions replaced here.
--
-- See DOCS/SUPABASE-PRODUCTION-RUNBOOK.md before touching a live database.

begin;

do $$
begin
  if to_regclass('public.player_state') is null
    or to_regclass('public.wallets') is null
    or to_regclass('public.game_saves') is null
    or to_regclass('public.leaderboard_scores') is null then
    raise exception '005 needs the existing arcade schema, including 002, 003 and 004.';
  end if;
end $$;

-- What an achievement unlock paid. NULL means it was unlocked before rewards
-- were credited by the server, and nothing was paid for it.
alter table public.achievements add column if not exists reward_awarded integer;

-- completed_at means "target reached"; claimed_at means "coins paid".
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'challenge_assignments'
      and column_name = 'claimed_at'
  ) then
    alter table public.challenge_assignments add column claimed_at timestamptz;
    -- Finished days are closed without a retroactive payment. A challenge
    -- completed today was never paid (the old claim read completion as
    -- "already claimed"), so the next recorded run pays it.
    update public.challenge_assignments
    set claimed_at = completed_at
    where completed_at is not null and expires_at <= now();
  end if;
end $$;

-- One row per recorded run: permanent replay protection and the rate limit.
create table if not exists public.session_receipts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mutation_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);

create index if not exists session_receipts_recent
  on public.session_receipts (user_id, created_at desc);

alter table public.session_receipts enable row level security;
revoke all on table public.session_receipts from anon, authenticated;

-- RLS already refuses these writes. Removing the grants too means one stray
-- policy cannot open them.
revoke insert, update, delete, truncate on
  public.player_state,
  public.wallets,
  public.achievements,
  public.challenge_assignments,
  public.leaderboard_scores,
  public.game_saves
from anon, authenticated;
revoke delete, truncate on public.profiles from anon, authenticated;

-- Names and avatars are shown to everyone on the leaderboards. "not valid"
-- leaves existing rows alone and checks new writes.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_username_length') then
    alter table public.profiles
      add constraint profiles_username_length check (char_length(username) <= 64) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_length') then
    alter table public.profiles
      add constraint profiles_avatar_length check (char_length(avatar) <= 512) not valid;
  end if;
end $$;

-- >>> functions shared with 001_init.sql

-- Every function below locks player_state, then wallets, then challenge rows,
-- so concurrent calls for one player queue up instead of deadlocking.

-- Insert the achievements the player does not have yet and pay for exactly
-- those. _achievements is [{"id": text, "reward": integer}].
create or replace function public.grant_arcade_achievements(
  _user_id uuid,
  _achievements jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ids jsonb := '[]'::jsonb;
  v_coins integer := 0;
  v_balance integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;
  if _achievements is null or jsonb_typeof(_achievements) <> 'array' then
    raise exception 'Achievements must be a JSON array.';
  end if;

  perform 1 from public.player_state as ps where ps.user_id = _user_id for update;
  if not found then
    raise exception 'Player state not found.';
  end if;
  select w.balance into v_balance from public.wallets as w
  where w.user_id = _user_id for update;
  if not found then
    raise exception 'Wallet not found.';
  end if;

  with wanted as (
    select distinct on (item ->> 'id')
      item ->> 'id' as achievement_id,
      greatest(0, least(coalesce((item ->> 'reward')::integer, 0), 10000)) as reward
    from jsonb_array_elements(_achievements) as t(item)
    where coalesce(btrim(item ->> 'id'), '') <> ''
  ),
  inserted as (
    insert into public.achievements as a
      (user_id, achievement_id, progress, unlocked_at, updated_at, reward_awarded)
    select _user_id, wanted.achievement_id, null, now(), now(), wanted.reward
    from wanted
    on conflict (user_id, achievement_id) do nothing
    returning a.achievement_id, a.reward_awarded
  )
  select
    coalesce(jsonb_agg(inserted.achievement_id order by inserted.achievement_id), '[]'::jsonb),
    coalesce(sum(inserted.reward_awarded), 0)::integer
  into v_ids, v_coins
  from inserted;

  if v_coins > 0 then
    update public.wallets as w
    set balance = w.balance + v_coins,
      lifetime_earned = w.lifetime_earned + v_coins,
      updated_at = now()
    where w.user_id = _user_id
    returning w.balance into v_balance;

    update public.player_state as ps
    set stats = jsonb_set(
        ps.stats,
        '{coinsEarned}',
        to_jsonb(coalesce((ps.stats ->> 'coinsEarned')::numeric, 0) + v_coins)
      ),
      updated_at = now()
    where ps.user_id = _user_id;
  end if;

  return jsonb_build_object('achievementIds', v_ids, 'coins', v_coins, 'balance', v_balance);
end;
$$;

-- Record one finished run, atomically. The server route computes the next
-- progression state from a snapshot and names it with _expected_games_played;
-- if another run landed in between, nothing is written and the status is
-- 'conflict' so the route can recompute.
-- _challenges is [{"challengeId": text, "progress": int, "payout": int}].
create or replace function public.commit_arcade_session(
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
  _achievements jsonb default '[]'::jsonb,
  _challenges jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_state public.player_state%rowtype;
  v_balance integer;
  v_mutation_id text := nullif(btrim(_mutation_id), '');
  v_processed text[];
  v_item jsonb;
  v_challenge public.challenge_assignments%rowtype;
  v_payout integer;
  v_day_claims integer;
  v_challenge_coins integer := 0;
  v_paid jsonb := '[]'::jsonb;
  v_grant jsonb;
  v_level integer;
  v_experience integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;
  if _user_id is null or v_mutation_id is null or length(v_mutation_id) > 128 then
    raise exception 'A user id and mutation id are required.';
  end if;
  if _game_id is null or btrim(_game_id) = '' or length(_game_id) > 64 then
    raise exception 'A valid game id is required.';
  end if;
  if _expected_games_played is null or _score is null or _play_seconds is null
    or _level is null or _experience is null
    or coalesce(_reward, -1) < 0 or coalesce(_bonus_coins, -1) < 0 then
    raise exception 'Session values are missing or negative.';
  end if;
  if coalesce(jsonb_typeof(_stats), '') <> 'object'
    or coalesce(jsonb_typeof(_settings), '') <> 'object'
    or coalesce(jsonb_typeof(_challenges), '') <> 'array' then
    raise exception 'Session state has the wrong shape.';
  end if;

  insert into public.player_state (user_id) values (_user_id) on conflict (user_id) do nothing;
  insert into public.wallets (user_id) values (_user_id) on conflict (user_id) do nothing;

  select * into v_state from public.player_state as ps
  where ps.user_id = _user_id for update;
  select w.balance into v_balance from public.wallets as w
  where w.user_id = _user_id for update;

  -- Ids recorded by the previous commit function live in settings.
  v_processed := case
    when jsonb_typeof(v_state.settings -> 'processedSessionMutationIds') = 'array'
      then array(select jsonb_array_elements_text(v_state.settings -> 'processedSessionMutationIds'))
    else '{}'::text[]
  end;

  if v_mutation_id = any(v_processed) or exists (
    select 1 from public.session_receipts as r
    where r.user_id = _user_id and r.mutation_id = v_mutation_id
  ) then
    return jsonb_build_object(
      'status', 'duplicate', 'balance', v_balance,
      'level', v_state.level, 'experience', v_state.experience
    );
  end if;

  if v_state.games_played <> _expected_games_played then
    return jsonb_build_object('status', 'conflict');
  end if;

  if (
    select count(*) from public.session_receipts as r
    where r.user_id = _user_id and r.created_at > v_now - interval '1 minute'
  ) >= 30 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  insert into public.session_receipts (user_id, mutation_id) values (_user_id, v_mutation_id);

  for v_item in select value from jsonb_array_elements(_challenges) loop
    -- Only the current day's assignments move or pay.
    update public.challenge_assignments as ca
    set progress = greatest(ca.progress, least((v_item ->> 'progress')::integer, ca.target)),
      completed_at = coalesce(
        ca.completed_at,
        case
          when greatest(ca.progress, (v_item ->> 'progress')::integer) >= ca.target then v_now
        end
      ),
      updated_at = v_now
    where ca.user_id = _user_id
      and ca.challenge_id = v_item ->> 'challengeId'
      and ca.expires_at > v_now
      and ca.expires_at <= v_now + interval '24 hours'
    returning ca.* into v_challenge;

    if not found then
      continue;
    end if;

    if v_challenge.progress >= v_challenge.target and v_challenge.claimed_at is null then
      select count(*) into v_day_claims from public.challenge_assignments as ca
      where ca.user_id = _user_id
        and ca.expires_at = v_challenge.expires_at
        and ca.claimed_at is not null;

      -- Three daily challenges are offered, so three can be paid.
      if v_day_claims < 3 then
        v_payout := greatest(0, least(coalesce((v_item ->> 'payout')::integer, 0), 5000));
        update public.challenge_assignments as ca
        set claimed_at = v_now
        where ca.user_id = _user_id and ca.challenge_id = v_challenge.challenge_id;
        v_challenge_coins := v_challenge_coins + v_payout;
        v_paid := v_paid || jsonb_build_array(
          jsonb_build_object('challengeId', v_challenge.challenge_id, 'reward', v_payout)
        );
      end if;
    end if;
  end loop;

  update public.player_state as ps
  set level = greatest(ps.level, _level),
    experience = greatest(ps.experience, _experience),
    games_played = ps.games_played + 1,
    total_play_time = ps.total_play_time + greatest(_play_seconds, 0),
    stats = _stats || jsonb_build_object(
      'coinsEarned',
      coalesce((_stats ->> 'coinsEarned')::numeric, 0) + _bonus_coins + v_challenge_coins,
      'challengesCompleted',
      coalesce((_stats ->> 'challengesCompleted')::numeric, 0) + jsonb_array_length(v_paid)
    ),
    -- Merge, so keys this function does not know about survive.
    settings = (case when jsonb_typeof(ps.settings) = 'object' then ps.settings else '{}'::jsonb end)
      || _settings
      || jsonb_build_object(
        'processedSessionMutationIds',
        to_jsonb((v_processed || v_mutation_id)[greatest(1, cardinality(v_processed) - 98):])
      ),
    last_active_at = v_now,
    updated_at = v_now
  where ps.user_id = _user_id
  returning ps.level, ps.experience into v_level, v_experience;

  update public.wallets as w
  set balance = w.balance + _reward + _bonus_coins + v_challenge_coins,
    lifetime_earned = w.lifetime_earned + _reward + _bonus_coins + v_challenge_coins,
    updated_at = v_now
  where w.user_id = _user_id;

  v_grant := public.grant_arcade_achievements(_user_id, coalesce(_achievements, '[]'::jsonb));

  perform public.upsert_leaderboard_score(_user_id, _game_id, 'all_time', date '1970-01-01', _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'daily', date_trunc('day', v_now)::date, _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'weekly', date_trunc('week', v_now)::date, _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'monthly', date_trunc('month', v_now)::date, _score);

  return jsonb_build_object(
    'status', 'committed',
    'balance', v_grant -> 'balance',
    'level', v_level,
    'experience', v_experience,
    'achievementIds', v_grant -> 'achievementIds',
    'achievementCoins', v_grant -> 'coins',
    'challengeRewards', v_paid,
    'bonusCoins', _bonus_coins
  );
end;
$$;

-- Pays a completed challenge the run commit has not paid. Idempotent.
create or replace function public.claim_trusted_challenge(
  _user_id uuid, _challenge_id text, _reward integer
) returns table (balance integer, reward_awarded integer, already_claimed boolean)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_challenge public.challenge_assignments%rowtype;
  v_balance integer;
  v_day_claims integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service role required.'; end if;
  if coalesce(_reward, -1) < 0 then raise exception 'Reward must be non-negative.'; end if;

  perform 1 from public.player_state as ps where ps.user_id = _user_id for update;
  select w.balance into v_balance from public.wallets as w
  where w.user_id = _user_id for update;
  if not found then raise exception 'Wallet not found.'; end if;

  select * into v_challenge from public.challenge_assignments as ca
  where ca.user_id = _user_id and ca.challenge_id = _challenge_id for update;
  if not found then raise exception 'Challenge assignment not found.'; end if;
  if v_challenge.progress < v_challenge.target then raise exception 'Challenge target not met.'; end if;

  select count(*) into v_day_claims from public.challenge_assignments as ca
  where ca.user_id = _user_id
    and ca.expires_at = v_challenge.expires_at
    and ca.claimed_at is not null;

  if v_challenge.claimed_at is not null or v_day_claims >= 3 then
    return query select v_balance, 0, true;
    return;
  end if;

  update public.challenge_assignments as ca
  set claimed_at = now(), completed_at = coalesce(ca.completed_at, now()), updated_at = now()
  where ca.user_id = _user_id and ca.challenge_id = _challenge_id;

  update public.wallets as w
  set balance = w.balance + _reward,
    lifetime_earned = w.lifetime_earned + _reward,
    updated_at = now()
  where w.user_id = _user_id
  returning w.balance into v_balance;

  update public.player_state as ps
  set stats = ps.stats || jsonb_build_object(
      'coinsEarned', coalesce((ps.stats ->> 'coinsEarned')::numeric, 0) + _reward,
      'challengesCompleted', coalesce((ps.stats ->> 'challengesCompleted')::numeric, 0) + 1
    ),
    updated_at = now()
  where ps.user_id = _user_id;

  return query select v_balance, _reward, false;
end;
$$;

create or replace function public.apply_trusted_unlock_purchase(
  _user_id uuid, _cost integer, _unlocked_tiers integer[], _unlocked_games text[]
) returns table (balance integer, unlocked_tiers integer[], unlocked_games text[])
language plpgsql security definer set search_path = public, pg_temp
as $$
-- The output columns share names with table columns: every table column below
-- is qualified.
declare
  v_balance integer;
  v_current_tiers integer[];
  v_current_games text[];
  v_added_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service role required.'; end if;
  if coalesce(_cost, -1) < 0 then raise exception 'Cost must be non-negative.'; end if;

  select coalesce(ps.unlocked_tiers, '{}'), coalesce(ps.unlocked_games, '{}')
  into v_current_tiers, v_current_games
  from public.player_state as ps where ps.user_id = _user_id for update;
  if not found then raise exception 'Player state not found.'; end if;

  select w.balance into v_balance from public.wallets as w
  where w.user_id = _user_id for update;
  if not found then raise exception 'Wallet not found.'; end if;

  if not (v_current_tiers <@ coalesce(_unlocked_tiers, '{}'))
    or not (v_current_games <@ coalesce(_unlocked_games, '{}')) then
    raise exception 'Unlock state changed concurrently.';
  end if;

  v_added_count :=
    cardinality(array(select unnest(coalesce(_unlocked_tiers, '{}')) except select unnest(v_current_tiers))) +
    cardinality(array(select unnest(coalesce(_unlocked_games, '{}')) except select unnest(v_current_games)));
  -- A repeated purchase is free, whatever the balance is by now.
  if v_added_count = 0 then
    return query select v_balance, v_current_tiers, v_current_games;
    return;
  end if;
  if v_added_count <> 1 then raise exception 'Exactly one unlock may be purchased.'; end if;
  if v_balance < _cost then raise exception 'Insufficient balance.'; end if;

  update public.wallets as w set balance = w.balance - _cost, updated_at = now()
  where w.user_id = _user_id returning w.balance into v_balance;
  update public.player_state as ps set unlocked_tiers = _unlocked_tiers,
    unlocked_games = _unlocked_games, updated_at = now() where ps.user_id = _user_id;
  return query select v_balance, _unlocked_tiers, _unlocked_games;
end;
$$;

create or replace function public.upsert_game_save(
  _game_id text,
  _payload jsonb
) returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if _game_id is null or _game_id !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    raise exception 'A valid game id is required.';
  end if;

  if _payload is null or jsonb_typeof(_payload) <> 'object' then
    raise exception 'Save payload must be a JSON object.';
  end if;

  -- Bytes. The browser allows 65,536 bytes of compact JSON; jsonb's text form
  -- adds a space after every separator, so this backstop is twice that.
  if octet_length(_payload::text) > 131072 then
    raise exception 'Save payload exceeds the supported size.';
  end if;

  if not exists (
    select 1 from public.game_saves as s where s.user_id = v_user_id and s.game_id = _game_id
  ) and (select count(*) from public.game_saves as s where s.user_id = v_user_id) >= 64 then
    raise exception 'Too many saved games.';
  end if;

  insert into public.game_saves (user_id, game_id, payload, updated_at)
  values (v_user_id, _game_id, _payload, v_now)
  on conflict (user_id, game_id) do update set
    payload = excluded.payload,
    updated_at = v_now;

  return v_now;
end;
$$;

-- New functions are executable by everyone until revoked.
revoke all on function public.grant_arcade_achievements(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.commit_arcade_session(uuid, text, integer, text, integer, integer, integer, integer, integer, integer, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.claim_trusted_challenge(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.apply_trusted_unlock_purchase(uuid, integer, integer[], text[]) from public, anon, authenticated;
revoke all on function public.upsert_game_save(text, jsonb) from public, anon;
grant execute on function public.grant_arcade_achievements(uuid, jsonb) to service_role;
grant execute on function public.commit_arcade_session(uuid, text, integer, text, integer, integer, integer, integer, integer, integer, jsonb, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.claim_trusted_challenge(uuid, text, integer) to service_role;
grant execute on function public.apply_trusted_unlock_purchase(uuid, integer, integer[], text[]) to service_role;
grant execute on function public.upsert_game_save(text, jsonb) to authenticated;
grant execute on function public.upsert_game_save(text, jsonb) to service_role;

-- <<< functions shared with 001_init.sql

commit;

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';

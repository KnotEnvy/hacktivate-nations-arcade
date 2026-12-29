-- Base schema for Hacktivate Arcade persistence.
-- NEW, EMPTY PROJECTS ONLY. This script DROPS every arcade table, including all
-- player profiles, wallets, scores and saves. For an existing database, see
-- DOCS/SUPABASE-PRODUCTION-RUNBOOK.md.
-- Apply in the Supabase SQL editor.

create extension if not exists "pgcrypto";

-- Drop dependent objects first for clean rebuilds.
drop view if exists public.leaderboards_view;
drop function if exists public.commit_trusted_game_session(uuid, text, integer, integer, text[], integer, integer, jsonb, jsonb, jsonb, text);
drop function if exists public.record_leaderboard_score(text, integer);
drop function if exists public.upsert_leaderboard_score(uuid, text, public.leaderboard_period, date, integer);
drop function if exists public.upsert_game_save(text, jsonb);
drop function if exists public.commit_arcade_session(uuid, text, integer, text, integer, integer, integer, integer, integer, integer, jsonb, jsonb, jsonb, jsonb);
drop function if exists public.grant_arcade_achievements(uuid, jsonb);
drop table if exists public.session_receipts cascade;
drop table if exists public.game_saves cascade;
drop table if exists public.leaderboard_scores cascade;
drop table if exists public.game_sessions cascade;
drop table if exists public.challenge_assignments cascade;
drop table if exists public.achievements cascade;
drop table if exists public.wallets cascade;
drop table if exists public.player_state cascade;
drop table if exists public.profiles cascade;

drop type if exists public.challenge_type;
drop type if exists public.leaderboard_period;

-- Enums
create type public.leaderboard_period as enum ('daily', 'weekly', 'monthly', 'all_time');
create type public.challenge_type as enum ('daily', 'weekly');

-- Public profiles (safe for public read)
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null constraint profiles_username_length check (char_length(username) <= 64),
  avatar text constraint profiles_avatar_length check (char_length(avatar) <= 512),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Private per-player state
create table public.player_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  level integer not null default 1,
  experience integer not null default 0,
  total_play_time integer not null default 0,
  games_played integer not null default 0,
  last_active_at timestamptz,
  unlocked_tiers integer[] not null default '{0}',
  unlocked_games text[] not null default '{}',
  stats jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- Wallet balances
create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance integer not null default 0,
  lifetime_earned integer not null default 0,
  updated_at timestamptz default now()
);

-- Achievements per user
create table public.achievements (
  user_id uuid references public.profiles(id) on delete cascade,
  achievement_id text not null,
  progress numeric,
  unlocked_at timestamptz,
  updated_at timestamptz default now(),
  -- What the unlock paid; null when nothing was credited.
  reward_awarded integer,
  primary key (user_id, achievement_id)
);

-- Challenge assignments per user
create table public.challenge_assignments (
  user_id uuid references public.profiles(id) on delete cascade,
  challenge_id text not null,
  title text not null,
  description text not null,
  type public.challenge_type not null,
  game_id text,
  target integer not null,
  progress integer not null default 0,
  reward integer not null default 0,
  completed_at timestamptz,
  expires_at timestamptz not null,
  updated_at timestamptz default now(),
  -- completed_at means "target reached"; claimed_at means "coins paid".
  claimed_at timestamptz,
  primary key (user_id, challenge_id)
);

-- Cloud game saves: one opaque JSON save document per (user, game). State
-- only — never coins/unlocks (those ride trusted session metrics). Browser
-- clients read their own row via RLS and write ONLY via upsert_game_save.
create table public.game_saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- One row per recorded run: permanent replay protection and the rate limit.
create table public.session_receipts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mutation_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);

create index session_receipts_recent
  on public.session_receipts (user_id, created_at desc);

-- Leaderboard score entries. Each submitted session can occupy its own row,
-- so one dominant player can hold multiple ranks for a title/period.
create table public.leaderboard_scores (
  id uuid primary key default gen_random_uuid(),
  game_id text not null,
  period public.leaderboard_period not null,
  period_start date not null,
  user_id uuid references public.profiles(id) on delete cascade,
  score integer not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index leaderboard_scores_rank
  on public.leaderboard_scores (game_id, period, period_start, score desc, created_at asc, id asc);

create index leaderboard_scores_user_lookup
  on public.leaderboard_scores (user_id, game_id, period, period_start);

-- Leaderboard view for UI
create or replace view public.leaderboards_view as
select
  ls.id,
  ls.game_id,
  ls.user_id,
  p.username,
  p.avatar,
  ls.score,
  row_number() over (
    partition by ls.game_id, ls.period, ls.period_start
    order by ls.score desc, ls.created_at asc, ls.id asc
  ) as rank,
  ls.period,
  ls.period_start,
  ls.created_at,
  ls.updated_at
from public.leaderboard_scores ls
join public.profiles p on p.id = ls.user_id;

-- Helper function to append one score for a single period.
-- The name is kept for app/type compatibility with existing route code.
create or replace function public.upsert_leaderboard_score(
  _user_id uuid,
  _game_id text,
  _period public.leaderboard_period,
  _period_start date,
  _score integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.leaderboard_scores (
    user_id,
    game_id,
    period,
    period_start,
    score,
    created_at,
    updated_at
  ) values (
    _user_id,
    _game_id,
    _period,
    _period_start,
    _score,
    now(),
    now()
  );
end;
$$;

-- Record a score across all periods for the current user
create or replace function public.record_leaderboard_score(
  game_id text,
  score integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  day_start date := date_trunc('day', now())::date;
  week_start date := date_trunc('week', now())::date;
  month_start date := date_trunc('month', now())::date;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  perform public.upsert_leaderboard_score(uid, game_id, 'all_time', date '1970-01-01', score);
  perform public.upsert_leaderboard_score(uid, game_id, 'daily', day_start, score);
  perform public.upsert_leaderboard_score(uid, game_id, 'weekly', week_start, score);
  perform public.upsert_leaderboard_score(uid, game_id, 'monthly', month_start, score);
end;
$$;

-- The commit used before commit_arcade_session (below). Kept so an older
-- deployment keeps working, and as the fallback before 005 is applied.
-- Assumptions:
-- - player_state.settings.processedSessionMutationIds is a JSON array of text ids.
-- - challenge_progress_payload matches the route's validated challenge update objects.
-- - the caller has already ensured the user's profile row exists so FK-backed inserts can succeed.
create or replace function public.commit_trusted_game_session(
  _user_id uuid,
  _game_id text,
  _score integer,
  _reward_awarded integer,
  _achievement_ids text[],
  _next_games_played integer,
  _next_total_play_time integer,
  _next_stats jsonb,
  _next_settings jsonb,
  _challenge_progress_payload jsonb default '[]'::jsonb,
  _client_mutation_id text default null
) returns table (
  balance integer,
  reward_awarded integer,
  duplicate boolean,
  achievement_ids text[]
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_current_player_state public.player_state%rowtype;
  v_current_wallet public.wallets%rowtype;
  v_mutation_id text := nullif(btrim(_client_mutation_id), '');
  v_existing_mutation_ids text[] := '{}'::text[];
  v_next_settings jsonb;
  v_normalized_achievement_ids text[] := '{}'::text[];
  v_inserted_achievement_ids text[] := '{}'::text[];
  v_updated_balance integer := 0;
  v_challenge_payload jsonb;
  v_challenge_row record;
begin
  if _user_id is null then
    raise exception 'user id is required.';
  end if;

  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;

  if _game_id is null or btrim(_game_id) = '' then
    raise exception 'game id is required.';
  end if;

  if _reward_awarded is null or _reward_awarded < 0 then
    raise exception 'reward awarded must be a non-negative integer.';
  end if;

  if _next_games_played is null then
    raise exception 'next games_played is required.';
  end if;

  if _next_total_play_time is null then
    raise exception 'next total_play_time is required.';
  end if;

  if _next_stats is null then
    raise exception 'next stats are required.';
  end if;

  if _next_settings is null then
    raise exception 'next settings are required.';
  end if;

  insert into public.player_state (user_id)
  values (_user_id)
  on conflict (user_id) do nothing;

  insert into public.wallets (user_id)
  values (_user_id)
  on conflict (user_id) do nothing;

  select *
  into v_current_player_state
  from public.player_state
  where user_id = _user_id
  for update;

  if not found then
    raise exception 'Player state not found for trusted session commit.';
  end if;

  select *
  into v_current_wallet
  from public.wallets
  where user_id = _user_id
  for update;

  if not found then
    raise exception 'Wallet not found for trusted session commit.';
  end if;

  select coalesce(array_agg(value), '{}'::text[])
  into v_existing_mutation_ids
  from jsonb_array_elements_text(
    coalesce(v_current_player_state.settings -> 'processedSessionMutationIds', '[]'::jsonb)
  ) as t(value);

  if v_mutation_id is not null and v_mutation_id = any(v_existing_mutation_ids) then
    return query
    select
      v_current_wallet.balance,
      0,
      true,
      '{}'::text[];
    return;
  end if;

  v_next_settings := coalesce(_next_settings, v_current_player_state.settings, '{}'::jsonb);

  if v_mutation_id is not null then
    if jsonb_typeof(v_next_settings -> 'processedSessionMutationIds') = 'array' then
      select coalesce(array_agg(value), '{}'::text[])
      into v_existing_mutation_ids
      from jsonb_array_elements_text(v_next_settings -> 'processedSessionMutationIds') as t(value);
    else
      v_existing_mutation_ids := '{}'::text[];
    end if;

    v_existing_mutation_ids := array_remove(v_existing_mutation_ids, v_mutation_id);
    v_existing_mutation_ids := array_append(v_existing_mutation_ids, v_mutation_id);

    if coalesce(array_length(v_existing_mutation_ids, 1), 0) > 100 then
      v_existing_mutation_ids := v_existing_mutation_ids[
        array_length(v_existing_mutation_ids, 1) - 99 : array_length(v_existing_mutation_ids, 1)
      ];
    end if;

    v_next_settings := jsonb_set(
      v_next_settings,
      '{processedSessionMutationIds}',
      to_jsonb(v_existing_mutation_ids),
      true
    );
  end if;

  if coalesce(array_length(_achievement_ids, 1), 0) > 0 then
    select coalesce(array_agg(achievement_id order by achievement_id), '{}'::text[])
    into v_normalized_achievement_ids
    from (
      select distinct achievement_id
      from unnest(_achievement_ids) as t(achievement_id)
      where achievement_id is not null and btrim(achievement_id) <> ''
    ) distinct_achievement_ids;
  end if;

  if coalesce(array_length(v_normalized_achievement_ids, 1), 0) > 0 then
    with inserted_achievements as (
      insert into public.achievements (
        user_id,
        achievement_id,
        progress,
        unlocked_at,
        updated_at
      )
      select
        _user_id,
        achievement_id,
        null,
        v_now,
        v_now
      from unnest(v_normalized_achievement_ids) as t(achievement_id)
      on conflict (user_id, achievement_id) do nothing
      returning achievement_id
    )
    select coalesce(array_agg(achievement_id order by achievement_id), '{}'::text[])
    into v_inserted_achievement_ids
    from inserted_achievements;
  end if;

  v_challenge_payload := case
    when jsonb_typeof(_challenge_progress_payload) = 'object' then jsonb_build_array(_challenge_progress_payload)
    when jsonb_typeof(_challenge_progress_payload) = 'array' then coalesce(_challenge_progress_payload, '[]'::jsonb)
    else '[]'::jsonb
  end;

  for v_challenge_row in
    select distinct on (challenge_id)
      challenge_id,
      title,
      description,
      type_text,
      game_id,
      target,
      progress,
      reward,
      completed,
      expires_at
    from (
      select
        nullif(btrim(coalesce(item ->> 'challengeId', item ->> 'challenge_id')), '') as challenge_id,
        coalesce(item ->> 'title', '') as title,
        coalesce(item ->> 'description', '') as description,
        coalesce(item ->> 'type', item ->> 'challenge_type') as type_text,
        nullif(btrim(coalesce(item ->> 'gameId', item ->> 'game_id')), '') as game_id,
        (coalesce(item ->> 'target', '0'))::integer as target,
        (coalesce(item ->> 'progress', '0'))::integer as progress,
        (coalesce(item ->> 'reward', '0'))::integer as reward,
        coalesce((item ->> 'completed')::boolean, false) as completed,
        coalesce((item ->> 'expiresAt')::timestamptz, (item ->> 'expires_at')::timestamptz) as expires_at,
        ord
      from jsonb_array_elements(v_challenge_payload) with ordinality as payload(item, ord)
    ) challenge_updates
    where challenge_id is not null
    order by challenge_id, ord desc
  loop
    insert into public.challenge_assignments (
      user_id,
      challenge_id,
      title,
      description,
      type,
      game_id,
      target,
      progress,
      reward,
      completed_at,
      expires_at,
      updated_at
    ) values (
      _user_id,
      v_challenge_row.challenge_id,
      v_challenge_row.title,
      v_challenge_row.description,
      v_challenge_row.type_text::public.challenge_type,
      v_challenge_row.game_id,
      v_challenge_row.target,
      least(v_challenge_row.progress, v_challenge_row.target),
      v_challenge_row.reward,
      case
        when v_challenge_row.completed or v_challenge_row.progress >= v_challenge_row.target then v_now
        else null
      end,
      v_challenge_row.expires_at,
      v_now
    )
    on conflict (user_id, challenge_id) do update set
      title = excluded.title,
      description = excluded.description,
      type = excluded.type,
      game_id = excluded.game_id,
      target = excluded.target,
      progress = greatest(public.challenge_assignments.progress, excluded.progress),
      reward = excluded.reward,
      completed_at = coalesce(public.challenge_assignments.completed_at, excluded.completed_at),
      expires_at = excluded.expires_at,
      updated_at = v_now;
  end loop;

  update public.player_state
  set
    games_played = _next_games_played,
    total_play_time = _next_total_play_time,
    stats = _next_stats,
    settings = v_next_settings,
    last_active_at = v_now,
    updated_at = v_now
  where user_id = _user_id;

  if not found then
    raise exception 'Failed to update player state.';
  end if;

  update public.wallets as wallets
  set
    balance = wallets.balance + _reward_awarded,
    lifetime_earned = wallets.lifetime_earned + _reward_awarded,
    updated_at = v_now
  where user_id = _user_id
  returning wallets.balance into v_updated_balance;

  if not found then
    raise exception 'Failed to update wallet.';
  end if;

  perform public.upsert_leaderboard_score(_user_id, _game_id, 'all_time', date '1970-01-01', _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'daily', date_trunc('day', v_now)::date, _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'weekly', date_trunc('week', v_now)::date, _score);
  perform public.upsert_leaderboard_score(_user_id, _game_id, 'monthly', date_trunc('month', v_now)::date, _score);

  return query
  select
    v_updated_balance,
    _reward_awarded,
    false,
    v_inserted_achievement_ids;
end;
$$;

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.player_state enable row level security;
alter table public.wallets enable row level security;
alter table public.achievements enable row level security;
alter table public.challenge_assignments enable row level security;
alter table public.leaderboard_scores enable row level security;
alter table public.game_saves enable row level security;
alter table public.session_receipts enable row level security;
revoke all on table public.session_receipts from anon, authenticated;

-- Browsers never write progression tables: no policies, and no grants either.
revoke insert, update, delete, truncate on
  public.player_state,
  public.wallets,
  public.achievements,
  public.challenge_assignments,
  public.leaderboard_scores,
  public.game_saves
from anon, authenticated;
revoke delete, truncate on public.profiles from anon, authenticated;

-- Profiles policies
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public" on public.profiles
  for select using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Player state policies
drop policy if exists "player_state_own" on public.player_state;
create policy "player_state_select_own" on public.player_state
  for select using (auth.uid() = user_id);

-- Wallet policies
drop policy if exists "wallets_upsert_own" on public.wallets;
create policy "wallets_select_own" on public.wallets for select using (auth.uid() = user_id);

-- Achievements policies
drop policy if exists "achievements_upsert_own" on public.achievements;
create policy "achievements_select_own" on public.achievements for select using (auth.uid() = user_id);

-- Challenges policies
drop policy if exists "challenge_assignments_own" on public.challenge_assignments;
create policy "challenge_assignments_select_own" on public.challenge_assignments for select using (auth.uid() = user_id);

-- Leaderboards policies
drop policy if exists "leaderboard_scores_select_public" on public.leaderboard_scores;
create policy "leaderboard_scores_select_public" on public.leaderboard_scores
  for select using (true);

drop policy if exists "leaderboard_scores_modify_own" on public.leaderboard_scores;

-- Game save policies (reads via RLS; writes only through upsert_game_save)
drop policy if exists "game_saves_select_own" on public.game_saves;
create policy "game_saves_select_own" on public.game_saves
  for select using (auth.uid() = user_id);

revoke all on function public.upsert_leaderboard_score(uuid, text, public.leaderboard_period, date, integer) from public, anon, authenticated;
revoke all on function public.record_leaderboard_score(text, integer) from public, anon, authenticated;
revoke all on function public.commit_trusted_game_session(uuid, text, integer, integer, text[], integer, integer, jsonb, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.upsert_leaderboard_score(uuid, text, public.leaderboard_period, date, integer) to service_role;
grant execute on function public.commit_trusted_game_session(uuid, text, integer, integer, text[], integer, integer, jsonb, jsonb, jsonb, text) to service_role;

-- >>> functions shared with 005_progression_rewards.sql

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

-- <<< functions shared with 005_progression_rewards.sql

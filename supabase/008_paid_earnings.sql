-- Earnings that wait in a save are paid once, however many copies of the save
-- there are: this remembers what was paid of each visit's earnings.
-- Safe to run more than once; deletes nothing. Needs 005. The app works without
-- it, but a restored save can then be paid again.
--
-- See DOCS/SUPABASE-PRODUCTION-RUNBOOK.md before touching a live database.

begin;

do $$
begin
  if not exists (
    select 1 from pg_proc
    where pronamespace = 'public'::regnamespace and proname = 'commit_arcade_session'
  ) then
    raise exception '008 needs commit_arcade_session from 005.';
  end if;
end $$;

-- claim_id names one visit to a game. The paid columns hold the stretches of
-- that visit's score and pickups already paid: [[from, to], ...].
create table if not exists public.paid_earnings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id text not null,
  claim_id text not null,
  score_paid jsonb not null default '[]'::jsonb,
  pickups_paid jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, claim_id)
);

-- Only the server reads or writes it.
alter table public.paid_earnings enable row level security;
revoke all on public.paid_earnings from public, anon, authenticated;
grant select, insert, update on public.paid_earnings to service_role;

-- commit_arcade_session from 005, labelling the run's scores as 007 does and
-- recording what the run was paid for, all or nothing. It locks the account and
-- refuses a plan made before another run landed, so _paid is never out of date.
create or replace function public.commit_arcade_session_paid(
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
  _arrival text,
  _paid jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  -- Local to this transaction. Does nothing before 007.
  perform set_config('arcade.score_arrival', coalesce(_arrival, ''), true);
  v_result := public.commit_arcade_session(
    _user_id, _mutation_id, _expected_games_played, _game_id, _score, _reward,
    _bonus_coins, _play_seconds, _level, _experience, _stats, _settings,
    _achievements, _challenges
  );
  perform set_config('arcade.score_arrival', '', true);

  if v_result ->> 'status' = 'committed' then
    insert into public.paid_earnings as p
      (user_id, game_id, claim_id, score_paid, pickups_paid)
    select _user_id, _game_id, item ->> 'claim_id', item -> 'score_paid', item -> 'pickups_paid'
      from jsonb_array_elements(coalesce(_paid, '[]'::jsonb)) as item
    on conflict (user_id, game_id, claim_id) do update
      set score_paid = excluded.score_paid,
          pickups_paid = excluded.pickups_paid,
          updated_at = now();
  end if;
  return v_result;
end;
$$;

-- New functions are executable by everyone until revoked.
revoke all on function public.commit_arcade_session_paid(
  uuid, text, integer, text, integer, integer, integer, integer, integer, integer,
  jsonb, jsonb, jsonb, jsonb, text, jsonb
) from public, anon, authenticated;
grant execute on function public.commit_arcade_session_paid(
  uuid, text, integer, text, integer, integer, integer, integer, integer, integer,
  jsonb, jsonb, jsonb, jsonb, text, jsonb
) to service_role;

commit;

-- Make the API see the new table and function at once.
notify pgrst, 'reload schema';

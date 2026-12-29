-- Save revisions: a write names the copy it was based on, and a stale one is
-- refused instead of replacing newer progress.
-- Non-destructive and safe to run again. Apply after 004 (005 may come before or
-- after, and may be run again at any time).
--
-- See DOCS/SUPABASE-PRODUCTION-RUNBOOK.md before touching a live database.

begin;

do $$
begin
  if to_regclass('public.game_saves') is null then
    raise exception '006 needs public.game_saves from 004.';
  end if;
end $$;

-- A constant default does not rewrite the table: existing saves read as 1.
alter table public.game_saves add column if not exists revision bigint not null default 1;
-- The write that produced this revision, so a browser that never got the answer
-- can recognise its own save.
alter table public.game_saves add column if not exists write_id text;

-- Copies that were replaced by choice, or by a browser that names no revision.
create table if not exists public.game_save_copies (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id text not null,
  payload jsonb not null,
  revision bigint not null,
  saved_at timestamptz not null,
  kept_at timestamptz not null default now()
);

create index if not exists game_save_copies_recent
  on public.game_save_copies (user_id, game_id, id desc);

alter table public.game_save_copies enable row level security;
drop policy if exists "game_save_copies_select_own" on public.game_save_copies;
create policy "game_save_copies_select_own" on public.game_save_copies
  for select using (auth.uid() = user_id);
revoke insert, update, delete, truncate on public.game_save_copies from anon, authenticated;

-- Keep a copy, and at most the ten newest for a game.
create or replace function public.keep_game_save_copy(_save public.game_saves)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  insert into public.game_save_copies (user_id, game_id, payload, revision, saved_at)
  values (_save.user_id, _save.game_id, _save.payload, _save.revision, _save.updated_at);

  delete from public.game_save_copies as c
  where c.user_id = _save.user_id and c.game_id = _save.game_id
    and c.id not in (
      select k.id from public.game_save_copies as k
      where k.user_id = _save.user_id and k.game_id = _save.game_id
      order by k.id desc limit 10
    );
end;
$$;

-- upsert_game_save (004 and 005) knows nothing of revisions, and older browser
-- tabs still call it. This moves the revision on for them, so newer browsers see
-- that the save changed. It keeps what was replaced, once an hour at most,
-- because those tabs save often.
create or replace function public.track_game_save_revision()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.revision is distinct from old.revision or new.payload is not distinct from old.payload then
    return new;
  end if;
  new.revision := old.revision + 1;
  new.write_id := null;
  if not exists (
    select 1 from public.game_save_copies as c
    where c.user_id = old.user_id and c.game_id = old.game_id
      and c.kept_at > now() - interval '1 hour'
  ) then
    perform public.keep_game_save_copy(old);
  end if;
  return new;
end;
$$;

drop trigger if exists game_saves_track_revision on public.game_saves;
create trigger game_saves_track_revision
  before update on public.game_saves
  for each row execute function public.track_game_save_revision();

-- Save, if _base_revision is still the stored revision (0: "there is none").
-- Answers {"status": "saved", "revision", "updatedAt"} or, with nothing written,
-- {"status": "conflict", "revision", "updatedAt", "writeId", "payload"}.
-- _keep_replaced: the player chose this copy over the stored one; keep that one.
create or replace function public.save_game(
  _game_id text,
  _payload jsonb,
  _base_revision bigint,
  _write_id text,
  _keep_replaced boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_row public.game_saves%rowtype;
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
  -- The same limits as upsert_game_save in 005.
  if octet_length(_payload::text) > 131072 then
    raise exception 'Save payload exceeds the supported size.';
  end if;
  if _base_revision is null or _base_revision < 0 then
    raise exception 'A base revision is required.';
  end if;
  if _write_id is null or btrim(_write_id) = '' or length(_write_id) > 64 then
    raise exception 'A write id is required.';
  end if;

  select * into v_row from public.game_saves as s
  where s.user_id = v_user_id and s.game_id = _game_id for update;

  if not found then
    if (select count(*) from public.game_saves as s where s.user_id = v_user_id) >= 64 then
      raise exception 'Too many saved games.';
    end if;
    insert into public.game_saves as s (user_id, game_id, payload, updated_at, revision, write_id)
    values (v_user_id, _game_id, _payload, v_now, _base_revision + 1, _write_id)
    on conflict (user_id, game_id) do nothing
    returning s.* into v_row;
    if found then
      return jsonb_build_object(
        'status', 'saved', 'revision', v_row.revision, 'updatedAt', v_row.updated_at);
    end if;
    -- Another device created it a moment ago.
    select * into v_row from public.game_saves as s
    where s.user_id = v_user_id and s.game_id = _game_id for update;
  end if;

  -- The same write again, or the same progress from elsewhere: already saved.
  if v_row.write_id = _write_id or v_row.payload = _payload then
    return jsonb_build_object(
      'status', 'saved', 'revision', v_row.revision, 'updatedAt', v_row.updated_at);
  end if;

  if v_row.revision <> _base_revision then
    return jsonb_build_object(
      'status', 'conflict', 'revision', v_row.revision, 'updatedAt', v_row.updated_at,
      'writeId', v_row.write_id, 'payload', v_row.payload);
  end if;

  if _keep_replaced then
    perform public.keep_game_save_copy(v_row);
  end if;

  update public.game_saves as s
  set payload = _payload, updated_at = v_now, revision = v_row.revision + 1, write_id = _write_id
  where s.user_id = v_user_id and s.game_id = _game_id
  returning s.* into v_row;
  return jsonb_build_object(
    'status', 'saved', 'revision', v_row.revision, 'updatedAt', v_row.updated_at);
end;
$$;

-- New functions are executable by everyone until revoked.
revoke all on function public.keep_game_save_copy(public.game_saves) from public, anon, authenticated;
revoke all on function public.track_game_save_revision() from public, anon, authenticated;
revoke all on function public.save_game(text, jsonb, bigint, text, boolean) from public, anon;
grant execute on function public.save_game(text, jsonb, bigint, text, boolean) to authenticated;
grant execute on function public.save_game(text, jsonb, bigint, text, boolean) to service_role;

commit;

-- Make the API see the new function and columns at once.
notify pgrst, 'reload schema';

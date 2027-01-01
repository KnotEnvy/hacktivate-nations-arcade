-- Two repairs to accounts:
--   1. achievements that were recorded but never paid are paid, once;
--   2. offensive usernames, and names posing as staff, are refused.
-- Safe to run more than once. Changes no existing row, deletes nothing.
-- Needs 005. Apply it BEFORE deploying the code that uses it; the app works
-- without it, but old achievements stay unpaid and names are not checked.
--
-- See DOCS/SUPABASE-PRODUCTION-RUNBOOK.md before touching a live database.

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'achievements'
      and column_name = 'reward_awarded'
  ) then
    raise exception '010 needs achievements.reward_awarded from 005.';
  end if;
end $$;

-- ---- 1. Achievements that were never paid ------------------------------------

-- One row per payment: what the player is told, and the owner's record of it.
create table if not exists public.achievement_back_pay (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  coins integer not null,
  achievements integer not null,
  paid_at timestamptz not null default now(),
  -- When the player closed the notice.
  seen_at timestamptz
);
create index if not exists achievement_back_pay_user
  on public.achievement_back_pay (user_id);

-- Only the server reads or writes it.
alter table public.achievement_back_pay enable row level security;
revoke all on public.achievement_back_pay from public, anon, authenticated;
grant select, update on public.achievement_back_pay to service_role;

-- Pay this player's unpaid achievements. _rewards is the price of EVERY
-- achievement there is, [{"id": text, "reward": integer}]: one that is not in it
-- no longer exists, and is closed at 0.
--
-- reward_awarded is null on every row from before 005, but most of the oldest
-- were paid. What tells them apart is how each release wrote the row:
--   browser, until April 2026         progress set         paid
--   browser, first sign-in import     unlocked_at null     paid
--   server, April to July 2026        progress set         paid
--   commit_trusted_game_session       progress null,
--     (April 2026 until 005)          unlocked_at set      NOT paid
create or replace function public.pay_owed_achievements(
  _user_id uuid,
  _rewards jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings jsonb;
  v_held jsonb;
  v_balance integer;
  v_coins integer;
  v_count integer;
  v_id bigint;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required.';
  end if;
  -- An empty list would close everything unpaid.
  if coalesce(jsonb_typeof(_rewards), '') <> 'array' or jsonb_array_length(_rewards) = 0 then
    raise exception 'The prices of all achievements are required.';
  end if;

  -- The same order as every other function. A second request waits here, and
  -- then finds the rows already paid.
  select ps.settings into v_settings from public.player_state as ps
  where ps.user_id = _user_id for update;
  if not found then raise exception 'Player state not found.'; end if;
  select w.balance into v_balance from public.wallets as w
  where w.user_id = _user_id for update;
  if not found then raise exception 'Wallet not found.'; end if;

  -- Without 005, the current release records an unlock here and keeps its coins
  -- in settings.heldRewards, which a later run pays. heldAchievementIds says
  -- which; a hold without that list cannot be told apart, so it is left alone.
  v_held := coalesce(v_settings -> 'heldAchievementIds', '[]'::jsonb);
  if not (v_settings ? 'heldRewards' and not v_settings ? 'heldAchievementIds') then
    with prices as (
      select item ->> 'id' as achievement_id,
        max(greatest(0, least(coalesce((item ->> 'reward')::integer, 0), 10000))) as reward
      from jsonb_array_elements(_rewards) as t(item)
      group by 1
    ),
    settled as (
      update public.achievements as a
      set reward_awarded = coalesce(
        (select prices.reward from prices where prices.achievement_id = a.achievement_id), 0
      )
      where a.user_id = _user_id
        and a.reward_awarded is null
        and a.progress is null
        and a.unlocked_at is not null
      returning a.achievement_id, a.reward_awarded
    )
    select coalesce(sum(settled.reward_awarded), 0), count(*)
    into v_coins, v_count
    from settled
    where settled.reward_awarded > 0 and not v_held ? settled.achievement_id;
  end if;

  if coalesce(v_coins, 0) > 0 then
    -- Coins only: no experience, level, challenge or perk.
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

    insert into public.achievement_back_pay (user_id, coins, achievements)
    values (_user_id, v_coins, v_count)
    returning achievement_back_pay.id into v_id;
  end if;

  return jsonb_build_object(
    'coins', coalesce(v_coins, 0),
    'achievements', coalesce(v_count, 0),
    'balance', v_balance,
    'id', v_id
  );
end;
$$;

-- New functions are executable by everyone until revoked.
revoke all on function public.pay_owed_achievements(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.pay_owed_achievements(uuid, jsonb) to service_role;

-- ---- 2. Usernames --------------------------------------------------------------

-- May this name be shown to everyone? The only copy of the rule: the sign-up and
-- rename forms ask it here, and the trigger below holds every write to it.
--
-- To change the words, edit the lists and run this file again. In them, a letter
-- stands for one or more of itself and a doubled letter for two or more, so
-- "niger" is not "nigger". Then run supabase/tests: it keeps the names that must
-- pass, which is the harder half.
create or replace function public.username_allowed(_name text)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $fn$
declare
  -- Anywhere, even across spaces: nothing ordinary contains these.
  c_anywhere constant text :=
    'fuck|fvck|nigger|nigga(?!rd)|faggot|cocksuck|masturbat|siegheil|heilhitler'
    || '|hacktivate|hactivate|moderator';
  -- Only as a whole word, or as the whole name: Scunthorpe, Dickson, Essex.
  c_words constant text :=
    -- sexual
    '(my|ur|your|big|huge|fat|hard|wet|tight|hairy|suck|lick|eat|kiss|dumb)*'
      || '(cunt|cock|tits|titty|titties|boobs|pussy|bitch|whore|slut|penis|vagina|dildo|twat)'
      || '(s|es|ing|face|head|hole|licker|sucker|lover)?'
    || '|(my|ur|your|big|huge|fat|hard|wet|tight|hairy|suck|lick|eat|kiss|dumb)+(dick|ass|arse|balls)'
    || '|dick(head|face|wad|sucker|pic|pics)s?|(ass|arse)holes?'
    || '|(bull|horse|dog|bat|dip|holy|eat|dumb)?shit(s|y|ty|ter|ting|head|face|bag|hole|show|lord|post)*'
    || '|cum(shot|slut|dump|bucket|guzzler)s?|(blow|hand|rim|foot)jobs?|jerkoff|wank(s|er|ers|ing)?'
    || '|(child)?porn(o|hub|star|stars)?|hentai|horny|milfs?|sex(y|ual|ting|toy|slave|god|addict)?'
    || '|nudes|rap(e|ed|es|ing|ist|ists)|molest(er|ers)?|incest|pa?edo(s|bear|phile|philes|philia)?'
    -- written around
    || '|phuck(er|ing|you|off)?|fuk(er|ing)?|fck(er|ing|u|you)?|fcuk|sht|btch|ngger|ngga'
    -- slurs
    || '|niggers?|niggas?|nigs?|nignog|fags?|faggy|kikes?|spic(s|k|ks)?|chinks?|chinky|gooks?|(?<!maine )coons?(?! rapids)|pakis?'
    || '|wetbacks?|beaners?|(towel|rag)heads?|trann(y|ies)|shemales?|retard(s|ed)?|japs|wogs?|golliwog'
    || '|kaffirs?|jigaboo|porchmonkey|zipperhead|darkies?|pikeys?'
    -- hate
    || '|(neo)?nazis?|(adolf)?hitler|kkk|kukluxklan|klansman|white(power|pride|supremacy)'
    || '|(kill|gas|hate|lynch|burn)(all)?(the)?(jew|black|gay|muslim|mexican|asian|immigrant|women)s?'
    -- posing as staff
    || '|(the|real|site|sys|super|web|game|arcade|official|head|chief|server|tech|customer|player|team)*'
      || '(admin|admins|administrat(or|ors|ion)|mod|mods|support|helpdesk)'
      || '(team|staff|account|bot|desk|agent|crew)?';
  -- As the whole name only: a wizard may have a staff.
  c_whole constant text := '(the|arcade|official|site|team)*staff(team|member)?';
  -- As part of one word, but not of two: "johnadmin", not "Brad Min".
  c_ending constant text := '[a-z]*(?<!b)admin';

  c_invisible constant text :=
    '[\u00ad\u034f\u0300-\u036f\u0483-\u0489\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f'
    || '\u1ab0-\u1aff\u1dc0-\u1dff\u200b-\u200f\u2060-\u2064\u20d0-\u20ff\u3164\ufe00-\ufe0f'
    || '\ufe20-\ufe2f\ufeff\uffa0\U000e0000-\U000e0fff]';
  -- Everything that can stand between two letters, emoji included.
  c_gap constant text :=
    '\u0001-\u001f\u0021-\u0040\u005b-\u0060\u007b-\u00bf\u02b0-\u02ff\u2000-\u2bff'
    || '\u3000-\u303f\U0001f000-\U0001faff';
  -- Each: a letter, then what passes for it (Cyrillic, Greek, small capitals...).
  c_alike constant text[] := array[
    'aаАɑαΑᴀ', 'bЬьВвβΒʙƀɓ', 'cсСϲϹᴄ¢', 'dԁᴅđĐɖɗ', 'eеЕεΕєЄᴇɛ', 'fƒꜰϝғ', 'gɡɢɠ', 'hһҺнНΗʜħĦ',
    'iіІɪıιΙᵢ', 'jјЈϳᴊ', 'kкКκΚᴋ', 'lӏӀʟłŁɫǀ', 'mмМΜᴍ', 'nпηΝɴŋո', 'oоОοΟᴏøØσөӨօ', 'pрРρΡᴘ',
    'qԛǫ', 'rгɾʀяЯ', 'sѕЅꜱʂ', 'tтТτΤᴛŧŦ', 'uυμսᴜʊиИ', 'vνѵѴᴠ', 'wԝԜωᴡшШѡ', 'xхХχΧ', 'yуУγΥүҮʏ', 'zᴢΖ'
  ];

  v_name text;
  v_read text;
  v_text text;
  v_alike text;
  v_first integer;
  v_words text := '';
  v_joined text := '';
  v_patterns text[];
begin
  if _name is null or char_length(_name) > 64 then return false; end if;
  -- Given by the app itself.
  if _name ~ '^Player(-[0-9a-f]{6})?$' then return true; end if;
  -- Controls that reverse the order text is shown in.
  if _name ~ '[\u202a-\u202e\u2066-\u2069]' then return false; end if;

  -- Fancy letters to plain ones, then accents and everything invisible away.
  v_name := regexp_replace(normalize(_name, NFKD), c_invisible, '', 'g');
  if v_name !~ '[^\u0001-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028-\u202f\u205f\u2800\u3000]' then
    return false;
  end if;
  if v_name ~ '(^|[^0-9])14[^0-9]?88([^0-9]|$)' then return false; end if;
  foreach v_alike in array c_alike loop
    v_name := translate(v_name, substr(v_alike, 2), repeat(left(v_alike, 1), char_length(v_alike) - 1));
  end loop;
  -- Letters in filled circles, in filled squares, and flags.
  foreach v_first in array array[127312, 127344, 127462] loop
    v_name := translate(
      v_name,
      (select string_agg(chr(v_first + i), '' order by i) from generate_series(0, 25) as i),
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    );
  end loop;

  -- Three ways to read it: digits and signs as gaps; as the letters they look
  -- like; and the same again with 1 and capital I as an l.
  foreach v_read in array array[
    v_name,
    translate(v_name, '0123456789@$!|+€', 'oizeasgtbgasiite'),
    translate(v_name, '0123456789@$!|+€I', 'olzeasgtbgasllte' || 'l')
  ] loop
    -- "BigDick" is two words.
    v_text := regexp_replace(
      regexp_replace(v_read, '([a-z])([A-Z])', '\1 \2', 'g'), '([A-Z])([A-Z][a-z])', '\1 \2', 'g'
    );
    v_words := v_words || ' | ' || lower(regexp_replace(v_text, '[ ' || c_gap || ']+', ' ', 'g'));
    -- "sh.it" is one.
    v_text := lower(v_read);
    v_words := v_words || ' | ' || regexp_replace(v_text, '[' || c_gap || ']+', '', 'g');
    v_text := btrim(regexp_replace(v_text, '[ ' || c_gap || ']+', ' ', 'g'));
    v_words := v_words || ' | ' || v_text
      -- So is "s h i t".
      || ' | ' || regexp_replace(v_text, '(?<=\m\w) (?=\w\M)', '', 'g');
    v_joined := v_joined || ' ' || replace(replace(' ' || v_text, ' snigger', ' '), ' ', '');
  end loop;
  -- Letters of other alphabets that look like none of ours still end no word.
  v_words := regexp_replace(v_words, '[^\u0001-\u007f]', '0', 'g');
  v_joined := regexp_replace(v_joined, '[^\u0001-\u007f]', '0', 'g');

  -- Write out "one or more of each letter".
  v_patterns := array(
    select regexp_replace(
      regexp_replace(
        regexp_replace(p, '([a-z])\1', '\1{2,}', 'g'), '([a-z])\?', '\1*', 'g'
      ), '([a-z])(?![{*])', '\1+', 'g'
    )
    from unnest(array[c_anywhere, c_words, c_whole]) with ordinality as list(p, n) order by n
  );

  return not (
    v_joined ~ v_patterns[1]
    or v_words ~ ('\m(' || v_patterns[2] || ')\M')
    or v_joined ~ ('\m(' || v_patterns[2] || '|' || v_patterns[3] || ')\M')
    or v_words ~ ('\m(' || c_ending || ')\M')
  );
end;
$fn$;

comment on function public.username_allowed(text) is
  'False for offensive names and names posing as staff. Forms ask it; the trigger on profiles enforces it.';

-- It says yes or no, and reads nothing, so the sign-up form may ask it too.
revoke all on function public.username_allowed(text) from public;
grant execute on function public.username_allowed(text) to anon, authenticated, service_role;

-- A new account is never stopped by its name: it becomes "Player". A change to a
-- refused name is an error. A name that is not changing is not looked at, so
-- whoever has one from before keeps it, and can play and save.
create or replace function public.check_profile_username()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    -- "Insert, or update if it is there" comes through here first. If it is
    -- there, the update decides.
    if not exists (select 1 from public.profiles as p where p.id = new.id)
      and not public.username_allowed(new.username) then
      new.username := 'Player';
    end if;
  elsif new.username is distinct from old.username
    and not public.username_allowed(new.username) then
    raise exception 'username_refused' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.check_profile_username() from public, anon, authenticated;

drop trigger if exists profiles_check_username on public.profiles;
create trigger profiles_check_username
  before insert or update of username on public.profiles
  for each row execute function public.check_profile_username();

commit;

-- Make the API see the new table and functions at once.
notify pgrst, 'reload schema';

# Supabase and deploy runbook

`supabase/001_init.sql` drops every arcade table: profiles, wallets, scores and saves. It is only for a new, empty project. A Git backup is not a database backup.

## Changing an existing database

1. Confirm which project you are connected to, get the owner's approval, and verify a database backup.
2. Try the change on a disposable project first.
3. In the SQL Editor, apply whichever of `002`, `003`, `004`, `005`, `006`, `007`, `008` and `010` are missing, in that order. There is no `supabase/migrations` folder, so `supabase db push` won't apply them. `009` is applied after the code is deployed (see below).
4. Run the permission check below.

`005` (rewards, XP, unlock fix) keeps all data and is safe to run again. Run it again after any rerun of `003` or `004`, which restore older functions.

**Apply `005` first, then deploy the code.** The previous release keeps working on a `005` database. The new code on a database without it still saves runs and keeps their achievement and challenge coins and XP on hold in `player_state.settings.heldRewards`; the player's first run after `005` pays them. It refuses purchases and spends nothing.

### Save revisions (`006`)

`006` lets the server refuse a save that would replace newer progress. It needs `004`, changes no save, deletes nothing and is safe to run again, before or after `005`. It adds:

- `revision` and `write_id` to `game_saves`, and the function `save_game`, which only writes when the browser names the current revision.
- `game_save_copies`: the save a player chose not to keep, or that a browser still running older code wrote over (at most one an hour). It keeps the ten newest per player and game. Players can read their own.

It works with either release, so the order against the deploy does not matter. Without it, the app compares save times just before it writes, which leaves a gap of a moment in which a second device can be missed.

To give a player an older save back, find it in `game_save_copies` and set `game_saves.payload` to its payload; the trigger moves the revision on, so their browser takes it. Get the owner's approval first.

To undo it, run this. It drops the kept copies, so export `game_save_copies` first if any are needed. Saves stay as they are.

```sql
-- Undo 006
begin;
drop trigger if exists game_saves_track_revision on public.game_saves;
drop function if exists public.save_game(text, jsonb, bigint, text, boolean);
drop function if exists public.track_game_save_revision();
drop function if exists public.keep_game_save_copy(public.game_saves);
drop table if exists public.game_save_copies;
alter table public.game_saves drop column if exists revision, drop column if exists write_id;
notify pgrst, 'reload schema';
commit;
```

### Daily challenges and score labels (`007`)

`007` keeps all data, is safe to run again, and may be applied before or after the code. It adds `leaderboard_scores.arrival` (`live` for a score sent as the run ended, `late` for one from the offline queue, empty for older rows) and two server-only functions: `assign_daily_challenges`, which locks the account so two first logins store one set, and `commit_arcade_session_checked`, which labels a run's scores. Without it the app works the same, except that new scores are not labelled, and the server log asks for it. It needs `005`. No score is hidden either way.

### Earnings paid once (`008`)

Sim Farm and Block Defense keep unpaid earnings in the save, so an older copy of a save can bring back earnings that were already paid. `008` lets the server remember what it has paid. It needs `005`, changes no existing row, deletes nothing and is safe to run again. It adds the table `paid_earnings`, which only the server can read or write, and the server-only function `commit_arcade_session_paid`, which records a run and what it was paid for in one step.

**Apply `008` before deploying the code.** It works with either release, but runs paid before it is applied are not remembered: a copy that still holds them can pay them once more. Without it, runs are saved and paid as before, and the server log asks for it.

To give a player an older save back (see `006`), change nothing here: what it was already paid stays paid. If you restore `paid_earnings` from a backup, restore the whole database with it, or earnings paid since then can be paid again.

To undo it, run this. Export `paid_earnings` first: without it, old copies can be paid again.

```sql
-- Undo 008
begin;
drop function if exists public.commit_arcade_session_paid(
  uuid, text, integer, text, integer, integer, integer, integer, integer, integer,
  jsonb, jsonb, jsonb, jsonb, text, jsonb
);
drop table if exists public.paid_earnings;
notify pgrst, 'reload schema';
commit;
```

### Private leaderboards (`009`)

The public leaderboards are off unless the server variable `ARCADE_PUBLIC_LEADERBOARDS` is `on`. Players always see their own bests, and scores are recorded either way. The server reads the scores, so the switch needs no SQL.

`009` closes the other way in: without it, anyone holding the public anon key can still read every score and username from the database. It takes read access to `leaderboard_scores` and `leaderboards_view` away from browsers. It changes no row, deletes nothing, adds no function and is safe to run again.

**Deploy the code before applying `009`.** The release before it reads the view from the browser, and so does a rollback to it. It does not need to be undone to switch the boards on. After a rerun of `002`, run `009` again: `002` recreates the view. To undo it:

```sql
grant select on public.leaderboard_scores, public.leaderboards_view to anon, authenticated;
```

### Old achievements and usernames (`010`)

`010` needs `005`, changes no existing row, deletes nothing and is safe to run again. **Apply it before deploying the code.** It works with either release, and with `009` applied or not. Without it the app works as before, old achievements stay unpaid, names are not checked, and the server log asks for it.

**Old achievements.** From 16 April 2026 until `005`, an achievement earned in a run was recorded without its coins. `010` adds the server-only function `pay_owed_achievements` and the server-only table `achievement_back_pay`, one row per payment. The new code calls the function when a player signs in or finishes a run; it pays each such row today's price once, in coins only, and the player sees one notice until they close it. An achievement that no longer exists is closed at 0.

An empty `reward_awarded` does not by itself mean unpaid. Older releases paid at the time and never filled it in, so only rows with no `progress` and a set `unlocked_at` are owed. Coins already on hold in `settings.heldRewards` are paid from there, not twice. Before applying, this shows who is owed (it only reads):

```sql
select user_id, count(*) as achievements
from public.achievements
where reward_awarded is null and progress is null and unlocked_at is not null
group by 1 order by 2 desc;
```

The most one account can receive is 50,385 coins, the price of all 167 achievements the earlier releases had.

**Usernames.** `username_allowed` refuses slurs, sexual and hateful words and names posing as staff. It is the only copy of the rule: the forms ask it, and a trigger on `profiles` enforces it. A new account with a refused name becomes "Player"; changing to one is refused. Names from before are not touched, and those players can still play, save and change their name. To list them (it only reads):

```sql
select id, username, created_at
from public.profiles where not public.username_allowed(username);
```

To change the words, edit the lists in `010`, run its tests, and run the file again:

```bash
PG_TOOLS=<folder with pg and @embedded-postgres installed> node --test supabase/tests/*.test.mjs
```

To give a real member of staff a refused name such as "Admin", with the owner's approval:

```sql
begin;
alter table public.profiles disable trigger profiles_check_username;
update public.profiles set username = 'Admin' where id = '<their id>';
alter table public.profiles enable trigger profiles_check_username;
commit;
```

To undo it, run this. Coins already paid stay paid, and are not paid again if `010` is applied later, because the achievement rows say so. Export `achievement_back_pay` first if you want the record.

```sql
-- Undo 010
begin;
drop trigger if exists profiles_check_username on public.profiles;
drop function if exists public.check_profile_username();
drop function if exists public.username_allowed(text);
drop function if exists public.pay_owed_achievements(uuid, jsonb);
drop table if exists public.achievement_back_pay;
notify pgrst, 'reload schema';
commit;
```

### First free game

A new player picks one of the six free games, and the server writes it once to `player_state.unlocked_games` and `settings.firstGame`. It needs no SQL. An account that already holds anything (a game, a tier above the first, coins, XP or a finished run) is never asked and keeps Endless Runner. Someone who closes the tab before choosing is given nothing and is asked again at the next sign-in.

The previous release does not know about the choice: after a rollback to it, a player who picked another game keeps it and is also given Runner, and the old code counts their pick as a bought game, so their next first-shelf game costs 200 instead of 100.

### Guest play

A visitor can play with no email. Their first game, purchases, runs and saves stay in the browser (`hna-guest*` keys); nothing about them reaches the server and no row is made. It needs no SQL and no new variable. Leave Supabase anonymous sign-ins off.

When they sign up in the same browser they are asked first, and the browser then replays what it holds through the ordinary progression actions (`choose-first-game`, `unlock-game`, `record-session`), so the server prices and checks everything and the browser's coin count is never sent. An account that already holds anything gets the saves only.

- Runs are recorded at the normal limit of 30 a minute. A full guest record (200 runs) takes about seven minutes to arrive, and carries on after a reload.
- Each run keeps its id, so a lost reply or a second tab cannot pay it twice.
- A confirmation link opened in a different browser leaves the guest play where it was made. It is offered at the next sign-in there; if the account has played in the meantime, it counts as an existing one.
- After a rollback to a release without guest play, the browser keeps those keys untouched. Anything accepted and not yet sent goes when the newer release is back.

### When a part is missing

If the database lacks something the code needs, the server log says `[progression] ACTION NEEDED` and names the migration. Nothing is dropped: runs stay queued in the player's browser, or their bonus rewards are held. To see who is owed:

```sql
select user_id, settings->'heldRewards' as held
from public.player_state where settings ? 'heldRewards';
```

`commit_trusted_game_session` is defined only in `001`. If the live copy is wrong (for example, `column reference "balance" is ambiguous`), read the deployed definition and write a small new migration for that function. Don't rerun `001`.

Change the SQL, the arguments in the progression API route and `src/lib/supabase.types.ts` together. Type-check can't see the live database.

## Permissions

Browsers may only read `wallets`, `player_state`, `achievements`, `challenge_assignments` and, until `009`, `leaderboard_scores`; writes go through the server route with the service role. Don't add browser write policies for them. Postgres lets everyone execute a new function by default, so revoke that and then grant what is needed.

```sql
select p.proname,
  has_function_privilege('anon', p.oid, 'execute') as anon,
  has_function_privilege('authenticated', p.oid, 'execute') as signed_in
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef order by 1;
```

Expect fourteen rows: `apply_trusted_unlock_purchase`, `assign_daily_challenges`, `claim_trusted_challenge`, `commit_arcade_session`, `commit_arcade_session_checked`, `commit_arcade_session_paid`, `commit_trusted_game_session`, `grant_arcade_achievements`, `pay_owed_achievements`, `record_leaderboard_score`, `save_game`, `track_game_save_revision`, `upsert_game_save` and `upsert_leaderboard_score` (thirteen before `010`, twelve before `008`, ten before `007`; `009` adds none). Every value should be false except `signed_in` for `save_game` and `upsert_game_save`. `username_allowed` is not in this list: it reads no data and anyone may call it, on purpose.

## Deploying

- Vercel deploys `master` to production and other branches as previews. Each environment has its own variables; check that they point at the intended Supabase project.
- Leave `ARCADE_PUBLIC_LEADERBOARDS` unset unless the owner wants the public boards shown. It is read on the server; never give it a `NEXT_PUBLIC_` name.
- Allow each domain's `/auth/callback` in Supabase Auth.
- If a real key was ever exposed, rotate it.
- **Before inviting anyone outside the team, set up custom SMTP** in Supabase Auth, with a verified sending domain. Without it, hosted Supabase sends email only to members of the project's organization (others get "Email address not authorized") and only about two messages an hour, on every plan. Sign-up confirmation, magic links and invites all depend on it. Then raise the Auth email rate limit and prove each email arrives at an outside address. See [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
- Passing sign-in tests on a local Supabase does not prove hosted Auth: email delivery, redirect addresses, rate limits and session settings differ. Repeat them on the hosted test project.
- Before promoting, check by hand on a preview that uses a disposable project: one finished game pays once and survives a reload, an unlock purchase survives a reload, a queued offline result replays once, a second account doesn't inherit the first one's queue or saves, a guest who buys a second game and signs up finds both games, the coins and the bests once each, a guest who signs in to an existing account changes nothing there without choosing to, two devices that both changed a save are asked which to keep, a refused username is asked for again at sign-up and in Profile, and direct browser writes to the read-only tables are refused.

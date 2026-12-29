# Supabase and deploy runbook

`supabase/001_init.sql` drops every arcade table: profiles, wallets, scores and saves. It is only for a new, empty project. A Git backup is not a database backup.

## Changing an existing database

1. Confirm which project you are connected to, get the owner's approval, and verify a database backup.
2. Try the change on a disposable project first.
3. In the SQL Editor, apply whichever of `002`, `003` and `004` are missing, in that order. There is no `supabase/migrations` folder, so `supabase db push` won't apply them.
4. Run the permission check below.

`commit_trusted_game_session` is defined only in `001`. If the live copy is wrong (for example, `column reference "balance" is ambiguous`), read the deployed definition and write a small new migration for that function. Don't rerun `001`.

Change the SQL, the arguments in the progression API route and `src/lib/supabase.types.ts` together. Type-check can't see the live database.

## Permissions

Browsers may only read `wallets`, `player_state`, `achievements`, `challenge_assignments` and `leaderboard_scores`; writes go through the server route with the service role. Don't add browser write policies for them. Postgres lets everyone execute a new function by default, so revoke that and then grant what is needed.

```sql
select p.proname,
  has_function_privilege('anon', p.oid, 'execute') as anon,
  has_function_privilege('authenticated', p.oid, 'execute') as signed_in
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef order by 1;
```

Expect six rows: `apply_trusted_unlock_purchase`, `claim_trusted_challenge`, `commit_trusted_game_session`, `record_leaderboard_score`, `upsert_game_save` and `upsert_leaderboard_score`. Every value should be false except `signed_in` for `upsert_game_save`.

## Deploying

- Vercel deploys `master` to production and other branches as previews. Each environment has its own variables; check that they point at the intended Supabase project.
- Allow each domain's `/auth/callback` in Supabase Auth.
- If a real key was ever exposed, rotate it.
- Before promoting, check by hand on a preview that uses a disposable project: one finished game pays once and survives a reload, an unlock purchase survives a reload, a queued offline result replays once, a second account doesn't inherit the first one's queue, and direct browser writes to the read-only tables are refused.

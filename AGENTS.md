# Hacktivate Nations Arcade

Next.js + Supabase arcade. These are the things the code won't tell you.

- **`supabase/001_init.sql` deletes all player data.** Never run it on an existing database, not even to fix an error. Before any live database or deploy work, read `DOCS/SUPABASE-PRODUCTION-RUNBOOK.md` and get the owner's approval. `master` deploys to production.
- The Supabase service-role key is server-only. Keep it out of `NEXT_PUBLIC_*`, logs, screenshots and commits.
- Test signed-in play only on a disposable Supabase project with a QA account. If there isn't one, report that testing as blocked. The Playwright smoke test passes without auth, so it says nothing about saving.
- `npm test` and CI run only the release-approval suite, on purpose. Game and service tests are in `npm run test:dev`.
- Game-end metric keys, achievement `requirement.type` and localStorage keys are matched by name. A rename compiles but silently breaks achievements or saves.
- Before changing a game, check `DOCS/GAME-NOTES.md` for decisions and open work. Before changing menus or the shell, check `DOCS/UI-DESIGN-SYSTEM-HANDOFF.md`.

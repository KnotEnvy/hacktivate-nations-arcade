-- Keep the public leaderboards private while they are switched off.
--
-- The app decides whether to show the boards (ARCADE_PUBLIC_LEADERBOARDS) and
-- reads them on the server with the service role. Until this has run, anyone
-- holding the public anon key can still read every player's scores and names
-- straight from the database.
--
-- Apply it AFTER deploying the code that has /api/arcade/scores: the release
-- before that reads the view from the browser.
--
-- Safe to run again. Changes no row, deletes nothing, adds no function.
-- Scores go on being recorded.
--
-- To undo:
--   grant select on public.leaderboard_scores, public.leaderboards_view
--     to anon, authenticated;

begin;

revoke select on public.leaderboard_scores from anon, authenticated;
revoke select on public.leaderboards_view from anon, authenticated;

notify pgrst, 'reload schema';

commit;

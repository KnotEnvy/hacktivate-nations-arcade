# Hacktivate Nation Arcade

One arcade profile takes you from a round of Mini Golf to Coastline Turbo or Dungeon Crawl. Games share coins, unlocks and achievements, so changing cabinets doesn’t mean starting over.

<p>
  <img src="public/games/mini-golf/mini-golf-thumb.svg" width="112" alt="Mini Golf cabinet art">
  <img src="public/games/speed-racer/speed-racer-thumb.svg" width="112" alt="Coastline Turbo cabinet art">
  <img src="public/games/dungeon-crawl/dungeon-crawl-thumb.svg" width="112" alt="Dungeon Crawl cabinet art">
</p>

**[Run the arcade locally](#installation)** · [Browse the game registry](src/games/registry.ts) · [Studio games on itch.io](https://hacktivatenation.itch.io/)

**What’s in the source:** 27 playable games. Visitors can play the free ones as guests, with no email. This Next.js and TypeScript project uses Supabase for signed-in play and saved progression; the full hub requires a server, not a static GitHub Pages host.

## Installation

```bash
git clone https://github.com/KnotEnvy/hacktivate-nations-arcade.git
cd hacktivate-nations-arcade
npm install
cp env.example .env.local
npm run dev
```

Fill in `.env.local` with your Supabase project's URL, anon key and service-role key. The service-role key is server-only; never expose it to the browser or commit it. Without the URL and anon key nobody can sign in, though visitors can still play the free games as guests. Without the service-role key you can sign in, but coins, scores and unlocks aren't saved.

The arcade runs at `http://localhost:3000`. To look at the menus without Supabase, open `/dev/hub-preview`.

## Database

For a new, empty Supabase project, run `supabase/001_init.sql`, `supabase/006_save_revisions.sql`, `supabase/007_daily_challenges.sql`, `supabase/008_paid_earnings.sql`, `supabase/009_private_leaderboards.sql` and `supabase/010_account_fixes.sql` in the SQL Editor, in that order.

**Never run `001_init.sql` on a project that already has data. It drops every arcade table.** To update an existing project or deploy, follow the [Supabase and deploy runbook](DOCS/SUPABASE-PRODUCTION-RUNBOOK.md).

## Checks

```bash
npm run type-check
npm run lint
npm test
npm run build
```

`npm test` runs the short release suite. Use `npm run test:dev` for the game and service tests.

---

**Hacktivate Nation Studios** · [Games & devlogs](https://hacktivatenation.itch.io/) · [YouTube](https://www.youtube.com/@hacktivatenation) · [Build updates on X](https://x.com/Hacktivate16708)

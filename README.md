# Hacktivate Nation Arcade

One arcade profile takes you from a round of Mini Golf to Speed Racer or Dungeon Crawl. Games share coins, unlocks and leaderboards, so changing cabinets doesn’t mean starting over.

<p>
  <img src="public/games/mini-golf/mini-golf-thumb.svg" width="112" alt="Mini Golf cabinet art">
  <img src="public/games/speed-racer/speed-racer-thumb.svg" width="112" alt="Speed Racer cabinet art">
  <img src="public/games/dungeon-crawl/dungeon-crawl-thumb.svg" width="112" alt="Dungeon Crawl cabinet art">
</p>

**[Run the arcade locally](#installation)** · [Browse the game registry](src/games/registry.ts) · [Studio games on itch.io](https://hacktivatenation.itch.io/)

**What’s in the source:** 18 registered mini-games out of 27 catalog entries. The other nine are marked coming soon in the hub. This Next.js and TypeScript project uses Supabase for signed-in play and saved progression; the full hub requires a server, not a static GitHub Pages host.

## Current State

- The arcade hub, progression loop, auth flow, trusted progression route, sync outbox, and leaderboard plumbing are already implemented.
- The [game registry](src/games/registry.ts) maps each implemented game to its module. The [catalog](src/data/Games.ts) also includes upcoming cabinets.
- The production UX is sign-in-first; the old guest gameplay/profile flow is no longer the intended path.
- PWA install/offline claims are intentionally disabled until the required assets and service-worker surface are complete.
- The production home route uses a lightweight boot shell and loads the full arcade hub, Supabase auth/sync clients, and procedural audio system dynamically for faster startup.
- The harness UI (hub shell, game selection, run shell) runs on a single design system defined in the `@theme` block of `src/app/globals.css`; see `DOCS/UI-DESIGN-SYSTEM-HANDOFF.md`. There is no `tailwind.config.mjs` — Tailwind v4 reads the theme from the stylesheet.

## Installation

```bash
git clone https://github.com/KnotEnvy/hacktivate-nations-arcade.git
cd hacktivate-nations-arcade
npm install
npm run type-check
npm run dev
```

The app runs on `http://localhost:3000` by default. Use `npm run build` and `npm start` for a production build.

## Supabase Setup

Copy `env.example` to `.env.local` for local development and fill in the values:

```bash
cp env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=... # server-only, never expose to the client
```

Required files and services:

- `src/lib/supabase.ts` initializes the browser client
- `src/lib/supabase.types.ts` contains generated database typings
- `src/services/SupabaseArcadeService.ts` centralizes profile, wallet, achievement, challenge, and leaderboard calls
- `src/hooks/useSupabaseAuth.ts` owns auth bootstrap and auth actions
- `supabase/001_init.sql` provisions a new clean database
- `supabase/003_lock_down_progression.sql` hardens an existing database for public launch

Never run `supabase/001_init.sql` against an existing project with data; it drops and rebuilds the arcade schema. Existing projects must apply the numbered migration required by the change. For the current launch candidate, apply `supabase/003_lock_down_progression.sql`, then regenerate `src/lib/supabase.types.ts` after any future schema change.

If Supabase env vars are absent or broken, auth is unavailable and the app remains behind the sign-in gate.

## Game Registry Notes

Speed Racer is complete and registered. Treat `src/games/registry.ts` as the source of truth for released playable games, and keep `src/data/Games.ts` aligned for catalog display.

If adding or replacing a game later:

1. Create the game folder under `src/games/<id>`
2. Implement the `GameModule` interface or extend `src/games/shared/BaseGame.ts`
3. Register the game in `src/games/registry.ts`
4. Align the catalog entry in `src/data/Games.ts`, including its `category` and `tagline` (the arcade library uses both)
5. Add the thumbnail under `public/games/<id>/<id>-thumb.svg`
6. Verify the end-of-game payload reports the score, reward, and any stats needed for shared progression/analytics
7. Run the verification commands and test the game through the signed-in hub

If you are replacing an existing coming-soon catalog entry, keep the id aligned across `src/data/Games.ts`, `src/games/registry.ts`, any thumbnail path, and any game-specific challenge or analytics references.

## Scripts

- `npm run dev` starts the development server
- `npm run build` creates a production build
- `npm start` runs the production build
- `npm run lint` runs ESLint
- `npm run type-check` runs TypeScript without emitting files
- `npm test -- --runInBand` runs the 10-test release approval suite
- `npm run test:dev -- --runInBand` runs the broader development-era Jest suites when you need them
- `npm run build` creates a production build
- `npm run e2e` runs the optional Playwright browser smoke tests
- `npm run dev` also serves `/dev/hub-preview`, a mock-state harness for reviewing the menus without Supabase (stripped before build)

The current deploy gate is:

```bash
npm.cmd run type-check
npm.cmd run lint
npm.cmd test -- --runInBand
npm.cmd run build
```

GitHub Actions runs a production dependency audit before that required gate. The Jest step is intentionally small and data-driven; use `npm run test:dev` while actively changing a subsystem. Playwright is kept as a manual browser-smoke job because it checks the current signed-in access boundary, not a full signed-in gameplay session.

## Production Notes

- Do not commit populated `.env` files
- Keep `SUPABASE_SERVICE_ROLE_KEY` out of the client bundle and deployment logs
- Deploy the full app to Vercel or another Next.js server host; GitHub Pages cannot serve the trusted API route
- Apply `supabase/003_lock_down_progression.sql` to the existing Supabase project before public deployment
- Treat `src/games/registry.ts` as the source of truth for what is actually playable
- Keep the live Supabase project, `supabase/001_init.sql`, and `src/lib/supabase.types.ts` aligned
- Use `DOCS/VERCEL-PRODUCTION-RUNBOOK.md` and `DOCS/SUPABASE-PRODUCTION-RUNBOOK.md` before promoting a preview to production

---

**Hacktivate Nation Studios** · [Games & devlogs](https://hacktivatenation.itch.io/) · [YouTube](https://www.youtube.com/@hacktivatenation) · [Build updates on X](https://x.com/Hacktivate16708)

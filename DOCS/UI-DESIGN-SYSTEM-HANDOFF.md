# Menu and shell UI

- Use the components in `src/components/ui` and the `@theme` tokens in `globals.css`. Review at `/dev/hub-preview` under `npm run dev`.
- Amber means currency, red a problem, emerald earned, violet the one primary action.
- The look is clean and dark. Retro CRT (scanlines, chromatic aberration, pixel fonts) was rejected; the flags for it in `gameThemes.ts` are unused.

## Filling an upright phone

A 4:3 picture on an upright phone is about 390 × 290 CSS px. A game can ask for the rest of the screen:

1. Set `upright: true` in the game's `definition.ts`. The shell then makes the canvas 800 wide and 1200 to 1650 tall on a phone held upright (from 800 when the game also has the touch pad, which goes compact under it), and 800 × 600 everywhere else. It also drops the "Turn your phone sideways" hint.
2. Draw from `this.canvas.height`. Above 600 means upright: lay the panels out above or below the play area and draw it larger. Check the height in both `onUpdate` and `onRender` (or in `onResize`), because the phone can turn mid-run, and `onRenderEnded` must handle both shapes too.
3. Keep the run when it turns: change only layout, gesture distances and sprite detail. Never reset game state.
4. Touch positions arrive in canvas units, so map them through the same offset and scale you draw with.
5. Letter for the smallest phone: 320 px wide shows the canvas at 0.4, so 28 units is 11 CSS px and 110 units is a 44 px button. When a run ends the shell shrinks the picture (0.27 on a 320 × 568 phone), so what `onRenderEnded` draws needs 42 units.

Do not set the canvas's size or CSS from a game. `src/games/block` is the example: `render/layout.ts` holds the tall layout, `fitScreen` in `BlockPuzzleGame.ts` picks it, and `useUprightCanvas.ts` is the shell's half.

## Front door

- Playing as a guest and signing in are the same size, side by side. A guest has the free tier only.
- A guest's coins are this browser's count: label them so wherever they are a total, and say "this browser", never "this device". Ask for an account at natural moments (a locked game, the next shelf's price, a new best), once a visit each, never during a run.
- A question about whose progress to keep highlights neither answer. A free game's save is only best figures (`src/services/bestSaves.ts`): the account's is kept without asking unless this browser holds a better one, and choosing the browser's puts the two together. A server best score raises the account's in-game best when the account loads; Minesweeper's times and Memory's moves are not on the server.
- A move from guest to account ends with one notice in the page (`PageNotice`), not pop-ups.
- Play comes before statistics. The featured card leads with a real save ("Continue: Spring, year 2"), then a score to beat. Never invent a score or a sample row.
- A new account picks its free game, so do not assume it owns `runner`: ask `ownedGameIds` or the unlock state's `starter`.
- `public/previews/` holds four-second recordings of the six free games. Record them again with `scripts/capture-previews.mjs` (needs the dev server and ffmpeg) after one of those games changes its look. Reduced motion and data saver get the still.
- Warm only the game the player is likely to open next, and nothing under data saver.

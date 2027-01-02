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
- The front page shows one free game large and in play (`FrontStage.tsx`), with all six as small stills under it. A tap on any of them plays it, as a tap on an owned game does when signed in (the owner's decision, 2027-01-01): guest play starts and it becomes the free first game. A mouse resting on a small one, or the keyboard reaching it, shows it on the stage. Only the game on show has its clip fetched. The stage takes turns by itself, every twelve seconds (each turn fetches a clip of about 200 KB), only while it plays, is on screen and nobody has pointed at a game. Reduced motion and data saver get stills and no turns. Six equal clips were tried and read as small and dim.
- `public/previews/` holds four-second recordings of the six free games, from `scripts/capture-previews.mjs` (needs the dev server and ffmpeg; its header lists the `PREVIEW_*` switches, including a shared browser). Record again after one of those games changes its look, and look at every clip afterwards. Each is cropped to the action (`FRAME`), shows the game's best moment and fades its end into its start. The stage's copy is 640 × 480 and about 200 KB, so the first one is most of the front page's first load: keep that load under 284 KB on a phone. The first-game chooser plays six at once from the half-size `-small` copies (about 60 KB each). A game whose page does not load keeps the files it has.
- Warm only the game the player is likely to open next, and nothing under data saver.

## Cards, prices and presses

- Locked art keeps its colour under a shade and lights up on hover and focus. No greyscale and no lock over the picture: a locked game has to look worth its coins.
- A price the player cannot pay yet is a readable label ("Need 3,000") with an amber line along the button's foot showing how far their coins go (`.coin-meter`, `--meter`). Do not dim the label to show the button is off.
- Every press in the menus makes one click, at the player's sound settings, from `usePressSound` on the hub's root. It is quiet during a run and in the sound panel. Do not add `playSound('click')` to a button: it plays twice.
- The unlock moment (ring, sheen, "Unlocked") shows only on the card the player unlocked from, within a minute. State that arrives from elsewhere changes the card quietly.
- Earned achievements are emerald. Amber stays with coins.
- `--color-ink-faint` is the faintest text and meets 4.5:1 on every surface. Use nothing fainter for words.
- Card buttons are 44 px tall on phones.
- The touch pad's stick is as clear as its buttons: ring, knob and arrows at rest, violet when held. Its sizes and hit areas are fixed.
- The library pictures of Endless Runner, Memory Match, Minesweeper and Tap Dodge are the games' own drawing: a square crop of a good moment, as WebP inside the SVG. When a game changes its look, its library picture changes with it.
- Focus never falls back to the top of the page after an unlock. A dialog closed by Escape, "Not now" or a press outside gives focus back to the button that opened it. When that button is gone because the unlock went through, focus goes to the card's Play, or for a shelf to its first card: never to a button that buys, because a second Enter would press it.
- A dialog is never taller than the screen: on a phone held sideways the unlock dialog leaves its picture out.
- `/dev/hub-preview` opens like the hub (featured game, then statistics), makes unlocks for real in its mock state, and has a Results state with a new best.

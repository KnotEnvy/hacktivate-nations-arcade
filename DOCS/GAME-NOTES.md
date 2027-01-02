# Game notes

## All games

- Each game should look, sound and read as if its own studio made it. Games share only the platform fonts, amber for currency and red for problems.
- The run shell owns pause (P and Escape). A game that needs one of those keys lists its `pauseKeys` in its `definition.ts`. Crystal Caverns has its own Escape menu; ask before removing it.
- `src/games/<folder>/definition.ts` holds what the platform needs: controls, touch buttons, server score limits, achievements, `save: true`. The server imports it, so it must not import game code.
- Canvas size always reads 800×600; the real backing store can be up to twice that. `getImageData` and `drawImage(canvas, …)` see real pixels.
- A save belongs to the account that loaded it. Use `GameSave`, never a storage key of your own, and clear anything the save still owes (`unpaid`) only in `onGameEnd`: the platform has a receipt for the run by then. Saves get copied, so count what is owed with `shared/save/purse.ts` and report it as `earnings`; the server then pays each part once.
- Use only self-made or openly licensed assets (CC BY 4.0 or freer).
- A key still held from the shell's Start button must not act on a game's first screen.
- Achievement metrics must be numbers on the game-end payload. Only the server's unlock is permanent.
- A new game needs `category` and `tagline` in `Games.ts`, and the approval test's ID list and counts updated.
- `showsScore: true` in `definition.ts` hides the shell's Score readout. Set it only where the game draws the same score itself, at every size.
- Every game fills an upright phone, and each one only redraws for it: no rule, speed, spawn or hitbox may read the tall layout. A view that shows more or less of what is coming changes the difficulty.
- Four games were renamed for players; their ids, folders, classes and saved keys keep the old names on purpose. `puzzle-quest` is The Gilded Psalter, `asteroids` is Rockfall, `speed-racer` is Coastline Turbo, `breakout` is Neon Bricks. Don't bring the old names back into anything a player reads. Rockfall's and Neon Bricks' title art is in `components/arcade/TitleMarquee.tsx`.

## Tap Dodge, Memory and Snake

- Tap Dodge has no effects behind the hazards on the road itself, obstacle glows, after-images or lane warnings, for readability. Scenery stays on the verges. High and low beams share a color on purpose; tell them apart by shape. It hops on release so a swipe doesn't also hop.
- Tap Dodge upright keeps every rule on the 800×600 highway and only draws it onto a taller road (`systems/upright.ts`): the road ahead is stretched, so a row still arrives after the same time. Don't move a spawn line or a speed for the tall layout.
- Memory has no shuffle power-up because it punishes memorizing. Upright it keeps each table's rows and columns, so a night plays and pays the same.
- Snake upright is the same 31×19 grid drawn a quarter turn (`systems/Layout.ts`), so the field, speed and odds are untouched. Arrows and swipes follow the screen. Turning the phone mid-run holds the snake for `TURN_HOLD` so the new view can be read.
- Snake's golden apple is undecided: amber means currency, and it would raise payouts.

## Standing still

- Tap Dodge and Neon Bricks pay for pickups only if the player has moved recently (`IDLE_PAYS_FOR`). Measure an active player before shortening it: at 5s Tap Dodge took 11% from players who were only waiting out rows.

## Tower Builder

- A missed first floor gets one more try, once a run, before the safety net is used. A sliver landing always pays at least 1.
- Upright, the 800×600 world is only drawn lower on a taller sheet (`render/tall.ts`), so fall time and swing are the same on every screen. Keep rules in `core/` unaware of the canvas height.

## Minesweeper

- Boards are dealt so they can be finished by reasoning (`systems/Solver.ts`), on all three sizes. The squares the first press opens score only on a clear.
- Upright, Easy fits the width. Medium and Hard show through a window of 80-unit squares (32 CSS px) that drags; a press that travels past `TALL_DRIFT` moves the field and opens nothing.

## Neon Bricks (`breakout`)

- Upright, the rules stay on the 800×600 court and only the drawing is taller (`systems/upright.ts`), with readouts above and thumb room below. Don't change the physics, the bricks or the paddle for the tall layout: flight time is the difficulty.

## The Gilded Psalter (`puzzle-quest`), Puzzle RPG and Rhythm Challenge

- Upright, The Gilded Psalter and Puzzle RPG only rearrange: a full-width board with the fight above it, and the same rules and rolls. Turning the phone mid-stroke in Puzzle RPG drops the stroke without spending a turn.
- Rhythm Challenge's upright lanes are longer, so notes fall faster by the same factor (`travelStretch` in `render/highway.ts`): a note is on screen exactly as long on every layout. Keep it that way. The upright page leaves out lane key binding, the early/late bar and the section list.

## Space Shooter and Rockfall (`asteroids`)

- Upright, Rockfall is the same field drawn a quarter turn, and Space Shooter keeps its field and only spreads the drawing.

## Retro Strike (`bowling`) and Coastline Turbo (`speed-racer`)

- Upright changes only the drawing. Never move a pin, a speed or a spawn for the tall layout.

## Endless Runner

- Upright keeps the wide screen's view ahead, with sky and ground filling the height. A closer camera was suggested and turned down: it cuts the warning before an obstacle. Crystal Caverns keeps its sideways view for the same reason.

## Dungeon Crawl

- All text is original, terse and mythic, in second person. No TSR or Wizards of the Coast names. Never commit or quote the reference books in `DOCS/ADD2ndEdition/`.
- Saves stay at `version: 2`; give every new field a default. A version the loader doesn't know loads as an empty roster. Never lower `LEVEL_CAP`: heroes above it are dropped. Never rename or remove a saved ID or lower a limit the loader clamps to, because the next save makes the loss permanent.
- Never take back what a hero earned, and never raise an existing achievement's `value`.
- Dice notation appears only on the hit-die labels. The thief's skill percentages are the only probabilities on screen.
- Feature-complete since 2026-08-04. New content needs the owner's direction; polish doesn't.
- In a draft, 1–4 only moves the cursor; Space or Enter takes it. The Quest Board turns its page with Left and Right.
- The cast is drawn in code (`rendering/figures/`): flat cut facets rimmed by the torch, one outline per character. Figures stand on their origin and the hitbox ends at the feet (`figures.test.ts`).
- `Lighting` samples its soft layers to the nearest texel on purpose; smoothing them looks the same and costs more than the whole cast.
- Upright is a closer camera under a band of readouts (`rendering/view.ts`). The zoom is the closest that keeps the whole pool of torchlight on screen, never farther than the wide view sees sideways, and off-screen wind-ups and bolts are marked at the edge. No rule may read the camera.
- Change a tile only through `TileMap.set`, or the cached floor drawing goes stale. New flourishes here and in Puzzle RPG must not call `Math.random`, because that shifts the rolls that follow.
- Waiting on the owner (new content): few quests for levels 11–19; no level-17 boon; cleric and mage have one class great boon, fighter and thief two.

## Sim Farm

- Nothing writes over a farm without asking. The one it replaces is kept (one per mode) in the `sim-farm-spare` save, on this device only and not cloud-synced: three farms plus three spares would not fit one 64 KB save.

## Crystal Caverns

- Its old device-wide `crystal-caverns-*` keys are only read, to offer that progress to an account. Don't write or delete them.
- Story canon is in `CRYSTAL_CAVERNS_STORY.md`. Any cutscene must be skippable.
- Not built: Level 2's braziers and mirrors, the Captain's Journal, and separate final lines for each Level 4 choice (the story document has none).
- The Captain's speech in the game differs from the story document; the game's version stands until the owner decides.

# Adding a game

A game is a folder in `src/games/<id>` with two files.

## `logic.ts`: rules, shared by browser and server

Export a `GameLogic<Config, Log>` (see `sdk/types.ts`).

- `createConfig(seed)` builds the whole challenge from `createRng(seed)`.
- `logSchema` is a zod schema for the player's inputs, with tight limits.
- `minElapsedMs(config, log)` is the least real time the log needs.
- `evaluate(config, log)` replays the inputs. Return `{ ok: false }` for anything that could not
  have happened, and add a flag for anything merely superhuman.

No DOM, no clock, no `Math.random`. For physics, use a fixed step and only `+ - * /` and
`Math.sqrt`: trigonometric functions can differ between browsers and the server.

## `view.tsx`: drawing and input

Receives `{ config, paused, reducedMotion, onComplete }`. Call `onComplete(log)` once.

- Canvas games use `useCanvasGame` (`sdk/canvas.ts`) and register listeners and frames through
  the `Lifecycle` it provides, so everything is removed on exit.
- Time comes from `GameClock`, which stops when paused.
- Support touch, mouse and keyboard, and drop non-essential motion under `reducedMotion`.

## Register it

1. Add the id to `GameId` in `sdk/types.ts`, and a new `Category` if it needs one.
2. Add the logic to `registry.ts` and the view to `views.tsx`.
3. Draw a 300×360 cover in `components/game/cover.tsx`.
4. Add a migration that inserts the row in `public.games`.

Adding to `registry.ts` changes the rotation for future days. Days already played are stored.

## Test it

In `tests/unit/games.test.ts`: same seed gives the same config, a perfect log scores 100, an
impossible log is rejected, every generated config can be solved. In
`tests/e2e/games.spec.ts`: a bot plays it on phone and desktop. Make the bot's strategy work on
every seed, since practice seeds are random.

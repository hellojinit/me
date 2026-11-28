# Louvre After Dark

The party game served at `/game` (page shell: `src/pages/game.astro`). It is
intentionally not linked from the rest of the site.

| File | What it holds |
|---|---|
| `cards.ts` | The Regular, Spicy, Unhinged and Wild card lists. Edit cards here. |
| `engine.ts` | The rules: turns, decks, timer maths, scoring, Wild effects, undo, and validation of saved games. No DOM. |
| `engine.test.ts` | Tests for the rules. Run with `npm test`. |
| `views.ts` | One function per screen, returning markup from the game state. |
| `app.ts` | Glue: renders screens, maps button taps to engine calls, runs the clock, saves. |
| `html.ts` | Small template tag that escapes everything interpolated into markup. |
| `storage.ts` | Load and save to `localStorage`. |
| `feedback.ts` | Chimes, vibration, win confetti and the screen wake lock. |
| `game.css` | All styling. |

## How it fits together

`app.ts` holds a single `GameState` object. A tap on any element with a
`data-action` attribute runs the matching entry in `actions`, which calls one
engine function; the state is then saved and the screen re-rendered from it.

To add a Wild card with behaviour: add it to `WILD` in `cards.ts` with a new
`fx` value, handle that `fx` in `engine.ts`, and add a test.

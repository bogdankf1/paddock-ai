# Activity-driven car speed — Design

**Date:** 2026-06-25
**Status:** Approved (design)
**Branch:** `feat/activity-driven-car-speed`

## Problem

Paddock AI's thesis (`paddock-ai.md`) is that "the metaphor is not cosmetic —
every visual element maps to a real agent behavior." Today it is cosmetic in one
key way: a car on track laps at a **constant** `LAP_SECONDS` (28s) regardless of
what the agent is doing. Reading files, writing a large edit, and running tests
all look identical. The single most valuable read of the visualization —
*glance at the car, know what your agent is doing right now* — is missing.

## Goal

Make a car's lap speed reflect its current activity, so the motion is legible
from across the room: deliberate when reading/analyzing, steady when running
commands, surging when producing code.

This is the "Option A — speed modulation" approach. We explicitly rejected
"Option B — literal sector placement" (drive the car to Eau Rouge for reasoning,
Kemmel for writing): an agent can dwell in one activity for a long time, which
would leave the car frozen at a corner. Option A turns duration into *laps at a
pace*, never paralysis, and doesn't require annotating where each named corner
sits on the SVG path.

## Decisions (locked during brainstorming)

1. **Approach:** A — speed modulation on a continuous lap. Not literal sectors.
2. **Contrast:** Bold + smoothed. Wide enough to read from across the room, but
   eased so transitions feel like real acceleration/braking, not teleports.
3. **Tool → band mapping:** three bands (below).
4. **Scope:** speed only. No activity-based tint or surge trail in this MVP
   (the car already tints by *state* and carries a per-agent identity color;
   adding activity tint would overload the color channel).

## Key existing fact

The store **already tracks the current tool**. `deriveLightTransitions` in
`src/state/claudeStore.ts` sets `agent.activeTool` when a `tool_use` content
block starts (and from `PreToolUse` hook events), and clears it to `null` on
`content_block_stop` / `PostToolUse`. So no new event plumbing or store machinery
is required — the `Car` simply does not read `activeTool` yet.

## Speed bands

Relative to `baseSpeed = 1 / LAP_SECONDS` (factor `1.0` = today's 28s lap):

| Band   | Factor | Approx lap | Tools |
|--------|--------|-----------|-------|
| Slow   | `0.62` | ~45s      | `Read`, `Grep`, `Glob`, `WebFetch`, `WebSearch` |
| Cruise | `1.0`  | ~28s      | `Bash`, `Task`, `TodoWrite`, **and any unrecognized tool (default)** |
| Fast   | `1.85` | ~15s      | `Write`, `Edit`, `MultiEdit`, `NotebookEdit` |

Thinking / planning is unchanged: the car is in the pit (handled by the existing
`PLANNING`/`IDLE` branch). This feature only affects on-track motion
(`EXECUTING` / `COMPLETE`).

## Mechanism

### New module: `src/lib/carSpeed.ts` (pure, isolated, testable)

Exports:

- Constants: `SPEED_SLOW = 0.62`, `SPEED_CRUISE = 1.0`, `SPEED_FAST = 1.85`,
  `DWELL_SECONDS = 1.5`, `EASE_RATE = 4`.
- `speedFactorForTool(tool: string | null): number` — band lookup (case-handled
  against the tool name; unknown → `SPEED_CRUISE`).
- `advanceSpeed(state, activeTool, dt): SpeedState` — the pure per-frame step,
  where `SpeedState = { factor: number; heldFactor: number; dwell: number }`.
- `initialSpeedState(): SpeedState` — starts at cruise (`factor = heldFactor =
  SPEED_CRUISE`, `dwell = 0`).

`advanceSpeed` logic, each call:

1. If `activeTool` is non-null: `heldFactor = speedFactorForTool(activeTool)`
   and `dwell = DWELL_SECONDS` (refresh the hold).
2. Else if `dwell > 0`: `dwell = max(0, dwell - dt)` (keep holding the last band).
3. Else: `heldFactor = SPEED_CRUISE` (settle back to cruise).
4. Always ease: `factor += (heldFactor - factor) * min(1, dt * EASE_RATE)`.

### Why the dwell matters

A `Read` can return in ~50ms. Without the dwell, the slow band would be active
for a single frame and never be perceived. The dwell guarantees that every
observed tool influences speed for at least ~`DWELL_SECONDS` (eased in, held,
eased back), making it perceptible. Conversely, a long streaming `Write` keeps
`activeTool` set for its whole duration → a sustained surge. Rapid
read/read/read refreshes the hold each time → steady slow.

### `Car` change in `src/components/Track.tsx` (surgical)

- Keep `tRef` (the position along the path). Add a `speedStateRef`
  (`useRef(initialSpeedState())`) alongside it to hold the eased speed state.
- **Only inside the existing `freeDriving` branch:** call
  `advanceSpeed(speedStateRef.current, agent.activeTool, dt)`, store the result
  back, and advance `t` by `baseSpeed * speedStateRef.current.factor * dt`
  instead of `baseSpeed * dt`.
- The pit/coast/wobble branch is untouched. When the car leaves `freeDriving`
  (e.g. follow-up → pit), reset `speedStateRef` to `initialSpeedState()` so the
  next out-lap starts clean at cruise.

This is ~10 changed lines in the component; all numbers and logic live in
`carSpeed.ts`.

## Edge cases & known limitations

- **`COMPLETE` cool-down lap:** no active tool, dwell long expired → calm cruise
  pace. Desirable.
- **Gap with mid-execution text** (model narrating, no tool running): holds the
  last band for the dwell window, then eases to cruise. Never snaps to pit,
  because the state is still `EXECUTING`.
- **Parallel tools** (multiple `tool_use` blocks in one turn): `activeTool` is a
  single last-writer-wins field today. This feature does **not** change that
  (it would require store work and is out of scope). The dwell + easing smooth
  the resulting flicker. Documented as a known limitation.

## Testing

No test runner is configured in the repo yet. This work introduces a minimal
**Vitest** setup (the project already uses Vite) and unit-tests the pure
`carSpeed` module only:

- `speedFactorForTool` returns the correct band for representative tools and
  `SPEED_CRUISE` for unknown/`null`.
- `advanceSpeed` over a scripted sequence of `(activeTool, dt)` ticks:
  - a slow tool pulls `factor` down toward `SPEED_SLOW`;
  - after the tool clears, `factor` is held near the slow band for ~`DWELL_SECONDS`;
  - past the dwell with no tool, `factor` eases back toward `SPEED_CRUISE`;
  - a fast tool ramps `factor` up toward `SPEED_FAST` and settles.

The Pixi/React tick wiring in `Track.tsx` is verified by running the live app
(`pnpm tauri dev`) and watching real sessions — not unit-tested.

## Files touched

- **New:** `src/lib/carSpeed.ts`
- **New:** `src/lib/carSpeed.test.ts`
- **Edit:** `src/components/Track.tsx` (Car tick loop)
- **Add:** Vitest dev dependency + config + `test` script in `package.json`

## Out of scope (explicitly)

- Literal sector/corner placement (Option B).
- Activity-based car tint or surge trail / glow.
- Fixing the single-field `activeTool` for parallel tools.
- Fuel-warning slowdowns and error/retry car behavior (separate MVP gaps).

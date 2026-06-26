# Fuel consequence + error limp — Design

**Date:** 2026-06-25
**Status:** Approved (design)
**Branch:** `feat/activity-driven-car-speed` (builds on the activity-driven car speed feature)
**Related:** `2026-06-25-activity-driven-car-speed-design.md`

## Problem

Two of the three MVP gaps in `paddock-ai.md`'s "metaphor is not cosmetic" thesis remain:

1. **Fuel is counted but never felt.** Tokens accumulate (`tokensUsed`), there's a 200k tank (`tankCapacity`) and a sidebar bar, but token depletion has zero on-track consequence. The vision calls for "fuel warning light, car slows."
2. **Error is under-expressed.** On `ERROR` the car already tints red (`carTint`, `Track.tsx:52`), coasts off-track toward the pit (ERROR isn't "free driving"), and weather flips to a yellow/red flag. But the car coasts to the pit *point* and sits **on the racing line** (not parked in a pit slot), and the return is the same gentle glide as going idle — there's no deliberate "this one broke" read.

## Goals

- Make low fuel **felt**: a blinking warning light plus a gentle, legible slowdown near empty — without lying about a still-running agent (never a hard stop).
- Make error **felt**: the car limps to the pit at a crawl, parks properly in its pit slot, and shows a red hazard pulse.

## Decisions (locked during brainstorming)

1. **Fuel effect:** warning light + gentle slow near empty. Threshold 15%, continuous ease to a floor of 0.45× at empty. No hard stop.
2. **Error behavior:** limp to pit & park in a slot (red tint + flag already exist); add a hazard pulse.
3. **`RETRYING` dropped:** the `claude -p` stream surfaces no retry event, so there's no data to drive it. Model `ERROR` only.
4. **Out of scope:** full-course yellow (all cars slow), hard fuel-empty stop, the single-field `activeTool` parallel-tool limitation.

## Composition model

On-track lap speed becomes:

```
t advances by  baseSpeed × activityFactor × fuelFactor
```

- `activityFactor` — from the existing `carSpeed` module (read/cruise/write bands).
- `fuelFactor` — new; `1.0` until fuel is low, easing to `0.45` at empty.
- `ERROR` is a **state**, not a speed multiplier: it pulls the car off the track to the pit (limp + park), so fuel does not apply while errored.

Example: a low-fuel writing car moves at `1.85 × 0.45 ≈ 0.83×` — still moving, but the empty tank caps the surge. Thematically right (can't push hard on an empty tank).

## Part A — Fuel module (`src/lib/fuel.ts`, pure & testable)

Mirrors `carSpeed.ts`: pure logic, no React/Pixi, unit-tested.

Constants:
- `FUEL_WARN_FRACTION = 0.15`
- `FUEL_MIN_FACTOR = 0.45`

Functions:
- `fuelFraction(tokensUsed, tankCapacity): number` — `clamp(1 - tokensUsed / tankCapacity, 0, 1)`. If `tankCapacity <= 0`, return `1` (treat as full; avoids divide-by-zero).
- `fuelFactor(tokensUsed, tankCapacity): number` — let `f = fuelFraction(...)`. If `f >= FUEL_WARN_FRACTION` return `1`. Else return `FUEL_MIN_FACTOR + (1 - FUEL_MIN_FACTOR) * (f / FUEL_WARN_FRACTION)`. Continuous: `1.0` at exactly 15%, `0.45` at 0%.
- `isFuelWarning(tokensUsed, tankCapacity): boolean` — `fuelFraction(...) < FUEL_WARN_FRACTION`.

Fuel **refills on a new run**: the `started` lifecycle already resets `tokensUsed = 0` (`claudeStore.ts:440`). No store change needed.

## Part B — `Car` tick changes (`src/components/Track.tsx`)

All changes are in the `Car` component; the store is untouched.

1. **Capture at render** (alongside the existing `activeTool` / `agentState` captures): `tokensUsed` and `tankCapacity` from `agent`.
2. **Compose fuel into speed** — in the `freeDriving` branch only, multiply the activity factor by `fuelFactor(tokensUsed, tankCapacity)`:
   ```
   const factor = speedStateRef.current.factor * fuelFactor(tokensUsed, tankCapacity);
   tRef.current = (tRef.current + baseSpeed * factor * dt) % 1;
   ```
3. **One blink accumulator** — add `blinkRef` that accumulates `dt` every frame; `blink = Math.sin(blinkRef.current * BLINK_RATE)` drives both the fuel light and the hazard pulse (`BLINK_RATE ≈ 8` → ~1.3 Hz).
4. **Warning-light node** — add a second graphics node (`lightRef`, a small dot) positioned with the car each frame. Per frame:
   - `isFuelWarning(...)` and on track → **amber** (`0xf59e0b`), alpha pulsed by `blink`.
   - else `ERROR` → **red** (`0xef4444`), alpha pulsed by `blink` (hazard).
   - else → hidden.
   One node, color/visibility chosen by cause — amber for fuel, red for hazard.

## Part C — Error limp & park (`src/components/Track.tsx`)

In the non-`freeDriving` (coast) branch:
- **Park in a slot:** include `ERROR` in the "parked" condition that applies the perpendicular pit-slot offset (`pitOffsetFor(index)`), so an errored car fans into its slot instead of sitting on the racing line. `IDLE`/`PLANNING` already do this.
- **Limp:** when `agentState === "ERROR"`, scale the coast speed by `ERROR_LIMP_FACTOR = 0.5` so the return is a crawl, not a normal glide.
- **Wobble stays PLANNING-only** (errored cars don't wobble; they hazard-pulse via the light node).
- After `COMPLETE_HOLD_MS` (4s) the agent drops to `IDLE` exactly as today.

## Files & testing

- **New:** `src/lib/fuel.ts` — pure fuel logic.
- **New:** `src/lib/fuel.test.ts` — Vitest unit tests:
  - `fuelFraction`: full (0 tokens → 1), half (100k/200k → 0.5), empty (≥200k → 0), over-tank clamps to 0, `tankCapacity = 0` → 1.
  - `fuelFactor`: ≥15% → 1.0; boundary at 15% → 1.0; 0% → 0.45; ~7.5% → ~0.725; monotonic non-increasing as fuel drops.
  - `isFuelWarning`: false at 20%, false exactly at 15% (`< 0.15`), true at 10%.
- **Edit:** `src/components/Track.tsx` — compose fuel into speed; add `blinkRef` + `lightRef`; error limp/park/hazard.
- **Manual:** error motion, the fuel slowdown, and the blinking lights are verified by eye in the live app (Pixi `useTick` can't be unit-tested).

## Out of scope (explicitly)

- `RETRYING` state (no signal in the stream).
- Full-course yellow / global slowdown when any agent errors.
- Hard fuel-empty stop or "retired" car.
- Parallel-tool handling for `activeTool` (pre-existing known limitation).

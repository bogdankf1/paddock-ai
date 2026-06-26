# Activity-driven Car Speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a car's lap speed reflect the agent's current tool activity (read = slow, bash/default = cruise, write = surge) instead of a constant lap.

**Architecture:** A new pure module `src/lib/carSpeed.ts` maps `agent.activeTool` (already tracked in the store) to a target speed factor and eases the car toward it each frame, holding a band for a short "dwell" so brief tools stay perceptible. The `Car` tick in `src/components/Track.tsx` calls this module only while on track; the pit/coast logic is untouched.

**Tech Stack:** React 19, `@pixi/react` v8 (`useTick`), TypeScript, Vite, pnpm. Adds Vitest for unit-testing the pure module.

**Spec:** `docs/superpowers/specs/2026-06-25-activity-driven-car-speed-design.md`

---

## File Structure

- **Create `src/lib/carSpeed.ts`** — pure speed logic: band constants, `speedFactorForTool`, `SpeedState`, `initialSpeedState`, `advanceSpeed`. No React/Pixi imports, so it is unit-testable in isolation.
- **Create `src/lib/carSpeed.test.ts`** — Vitest unit tests for the module.
- **Create `vitest.config.ts`** — minimal, isolated test config (so tests don't load the Tauri-specific `vite.config.ts`).
- **Modify `src/components/Track.tsx`** — the `Car` tick loop reads `agent.activeTool` and applies the eased speed factor while on track.
- **Modify `package.json`** — add `vitest` dev-dep + `test` scripts.

---

## Task 1: Vitest setup + `speedFactorForTool` (band lookup)

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/lib/carSpeed.test.ts`
- Create: `src/lib/carSpeed.ts`

- [ ] **Step 1: Install Vitest**

Run:
```bash
pnpm add -D vitest
```
Expected: `vitest` appears under `devDependencies` in `package.json`.

- [ ] **Step 2: Add test scripts to `package.json`**

In the `"scripts"` block, add `test` and `test:watch` so it reads:

```json
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "tauri": "tauri",
    "test": "vitest run",
    "test:watch": "vitest"
  },
```

- [ ] **Step 3: Create `vitest.config.ts`**

Create `vitest.config.ts` at the repo root. A dedicated config keeps the test run isolated from the Tauri/React/Tailwind `vite.config.ts` (the module under test is pure logic — no DOM needed):

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
```

- [ ] **Step 4: Write the failing test for `speedFactorForTool`**

Create `src/lib/carSpeed.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  speedFactorForTool,
  SPEED_SLOW,
  SPEED_CRUISE,
  SPEED_FAST,
} from "./carSpeed";

describe("speedFactorForTool", () => {
  it("returns the slow factor for read/search tools", () => {
    expect(speedFactorForTool("Read")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("Grep")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("WebFetch")).toBe(SPEED_SLOW);
  });

  it("returns the fast factor for write/edit tools", () => {
    expect(speedFactorForTool("Write")).toBe(SPEED_FAST);
    expect(speedFactorForTool("Edit")).toBe(SPEED_FAST);
    expect(speedFactorForTool("MultiEdit")).toBe(SPEED_FAST);
  });

  it("returns cruise for bash, unknown tools, and null", () => {
    expect(speedFactorForTool("Bash")).toBe(SPEED_CRUISE);
    expect(speedFactorForTool("SomeFutureTool")).toBe(SPEED_CRUISE);
    expect(speedFactorForTool(null)).toBe(SPEED_CRUISE);
  });
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run:
```bash
pnpm test
```
Expected: FAIL — Vitest cannot resolve `./carSpeed` (module does not exist yet). This confirms the runner works and finds the test.

- [ ] **Step 6: Implement `carSpeed.ts` (constants + lookup)**

Create `src/lib/carSpeed.ts`:

```ts
// Maps the agent's current tool to a lap-speed factor (relative to baseSpeed,
// where 1.0 == today's constant ~28s lap). Pure module — no React/Pixi — so it
// can be unit-tested directly.

export const SPEED_SLOW = 0.62; // read / search  → ~45s lap
export const SPEED_CRUISE = 1.0; // bash / default → ~28s lap
export const SPEED_FAST = 1.85; // write / edit   → ~15s lap

const SLOW_TOOLS = new Set(["Read", "Grep", "Glob", "WebFetch", "WebSearch"]);
const FAST_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

export function speedFactorForTool(tool: string | null): number {
  if (tool && SLOW_TOOLS.has(tool)) return SPEED_SLOW;
  if (tool && FAST_TOOLS.has(tool)) return SPEED_FAST;
  return SPEED_CRUISE;
}
```

- [ ] **Step 7: Run the test to verify it passes**

Run:
```bash
pnpm test
```
Expected: PASS — 3 passing tests in `carSpeed.test.ts`.

- [ ] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts src/lib/carSpeed.ts src/lib/carSpeed.test.ts
git commit -m "$(cat <<'EOF'
Add carSpeed band lookup + Vitest setup

speedFactorForTool maps tool names to slow/cruise/fast bands.
Introduces Vitest (vitest run) for the pure speed module.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Task 2: `advanceSpeed` + `initialSpeedState` (eased dwell stepper)

**Files:**
- Modify: `src/lib/carSpeed.ts`
- Modify: `src/lib/carSpeed.test.ts`

- [ ] **Step 1: Append the failing tests for the stepper**

Add the following to the END of `src/lib/carSpeed.test.ts` (after the existing `describe`), and update the import line at the top of the file to include the new symbols.

Update the import at the top to:

```ts
import {
  advanceSpeed,
  initialSpeedState,
  speedFactorForTool,
  SPEED_SLOW,
  SPEED_CRUISE,
  SPEED_FAST,
  DWELL_SECONDS,
  type SpeedState,
} from "./carSpeed";
```

Append this block at the end of the file:

```ts
// Run advanceSpeed for `frames` ticks of `dt` seconds with a fixed tool.
function run(
  state: SpeedState,
  activeTool: string | null,
  dt: number,
  frames: number,
): SpeedState {
  let s = state;
  for (let i = 0; i < frames; i++) s = advanceSpeed(s, activeTool, dt);
  return s;
}

describe("advanceSpeed", () => {
  const dt = 1 / 60; // one 60fps frame

  it("starts at cruise", () => {
    expect(initialSpeedState().factor).toBe(SPEED_CRUISE);
  });

  it("eases the factor down toward slow while a read tool runs", () => {
    const s = run(initialSpeedState(), "Read", dt, 60); // ~1s reading
    expect(s.factor).toBeLessThan(SPEED_CRUISE);
    expect(s.factor).toBeCloseTo(SPEED_SLOW, 1);
  });

  it("eases the factor up toward fast while a write tool runs", () => {
    const s = run(initialSpeedState(), "Write", dt, 60);
    expect(s.factor).toBeGreaterThan(SPEED_CRUISE);
    expect(s.factor).toBeCloseTo(SPEED_FAST, 1);
  });

  it("holds the slow band briefly after the tool ends (dwell)", () => {
    let s = run(initialSpeedState(), "Read", dt, 60); // settle near slow
    s = run(s, null, dt, 30); // 0.5s gap < DWELL_SECONDS
    expect(s.dwell).toBeGreaterThan(0);
    expect(s.factor).toBeCloseTo(SPEED_SLOW, 1); // still slow
  });

  it("eases back to cruise once the dwell window passes", () => {
    let s = run(initialSpeedState(), "Read", dt, 60);
    // drain the full dwell window, then enough frames to ease back up
    s = run(s, null, dt, Math.ceil(DWELL_SECONDS / dt) + 90);
    expect(s.dwell).toBe(0);
    expect(s.factor).toBeCloseTo(SPEED_CRUISE, 1);
  });

  it("refreshes the dwell every frame a tool is active (sustained slow)", () => {
    const s = run(initialSpeedState(), "Grep", dt, 300); // 5s searching
    expect(s.dwell).toBe(DWELL_SECONDS);
    expect(s.factor).toBeCloseTo(SPEED_SLOW, 1);
  });
});
```

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run:
```bash
pnpm test
```
Expected: FAIL — `advanceSpeed`, `initialSpeedState`, `DWELL_SECONDS`, and `SpeedState` are not exported yet (import error / undefined). The Task 1 `speedFactorForTool` tests are unaffected.

- [ ] **Step 3: Implement the stepper in `carSpeed.ts`**

Append the following to the END of `src/lib/carSpeed.ts`:

```ts
export const DWELL_SECONDS = 1.5; // hold a band this long after its tool ends
export const EASE_RATE = 4; // higher = snappier glide (~0.5s to settle)

export type SpeedState = {
  factor: number; // current eased factor applied to baseSpeed
  heldFactor: number; // the band currently being targeted
  dwell: number; // seconds left holding heldFactor after the tool ended
};

export function initialSpeedState(): SpeedState {
  return { factor: SPEED_CRUISE, heldFactor: SPEED_CRUISE, dwell: 0 };
}

// Advance the eased speed by one frame. Pure: returns a new SpeedState.
export function advanceSpeed(
  state: SpeedState,
  activeTool: string | null,
  dt: number,
): SpeedState {
  let heldFactor = state.heldFactor;
  let dwell = state.dwell;

  if (activeTool) {
    // A tool is running: target its band and refresh the dwell window.
    heldFactor = speedFactorForTool(activeTool);
    dwell = DWELL_SECONDS;
  } else if (dwell > 0) {
    // Gap between tools: keep holding the last band for a beat.
    dwell = Math.max(0, dwell - dt);
  } else {
    // Dwell expired with no tool: settle back to cruise.
    heldFactor = SPEED_CRUISE;
  }

  const factor =
    state.factor + (heldFactor - state.factor) * Math.min(1, dt * EASE_RATE);

  return { factor, heldFactor, dwell };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run:
```bash
pnpm test
```
Expected: PASS — all tests in `carSpeed.test.ts` green (Task 1 lookup tests + the 6 stepper tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/carSpeed.ts src/lib/carSpeed.test.ts
git commit -m "$(cat <<'EOF'
Add advanceSpeed eased dwell stepper

advanceSpeed eases the lap-speed factor toward the active tool's band
and holds it for DWELL_SECONDS so brief tools stay perceptible.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Task 3: Wire the eased speed into the `Car` tick

**Files:**
- Modify: `src/components/Track.tsx` (imports; `Car` refs at ~line 124-132; `useTick` body at ~line 134-157)

The `Car` component currently advances `t` at a constant `baseSpeed` while on track. We add a `speedStateRef`, capture `agent.activeTool` at render (mirroring how `agentState` is already captured), and multiply by the eased factor only inside the existing `freeDriving` branch.

- [ ] **Step 1: Add the import**

In `src/components/Track.tsx`, after the existing import of `spaPath` (line 5), add:

```ts
import { advanceSpeed, initialSpeedState } from "../lib/carSpeed";
```

- [ ] **Step 2: Add the speed-state ref**

In the `Car` component, alongside the existing refs (`graphicsRef`, `tRef`, `angleRef`, `wobbleRef` at ~line 124-127), add:

```ts
  const speedStateRef = useRef(initialSpeedState());
```

- [ ] **Step 3: Capture `activeTool` at render**

Just after the existing line `const agentState = agent.agentState;` (~line 132), add:

```ts
  const activeTool = agent.activeTool;
```

- [ ] **Step 4: Apply the eased factor in the `freeDriving` branch**

Replace the existing `if (freeDriving) { ... } else {` opening of the tick body. The current code is:

```ts
    if (freeDriving) {
      tRef.current = (tRef.current + baseSpeed * dt) % 1;
      wobbleRef.current = 0;
    } else {
```

Change it to:

```ts
    if (freeDriving) {
      speedStateRef.current = advanceSpeed(
        speedStateRef.current,
        activeTool,
        dt,
      );
      tRef.current =
        (tRef.current + baseSpeed * speedStateRef.current.factor * dt) % 1;
      wobbleRef.current = 0;
    } else {
      // Off track (pit/coast): reset so the next out-lap starts at cruise.
      speedStateRef.current = initialSpeedState();
```

Note: the `else` branch now opens with the reset line above, followed by the existing pit/coast code (`const d = forwardDistance(...)` etc.), which stays exactly as-is.

- [ ] **Step 5: Typecheck the change**

Run:
```bash
pnpm build
```
Expected: PASS — `tsc` reports no type errors and `vite build` completes. (`agent.activeTool` is `string | null`, which `advanceSpeed` accepts.)

- [ ] **Step 6: Manually verify in the live app**

The Pixi `useTick` motion can't be unit-tested; verify by eye.

Run (if not already running):
```bash
pnpm tauri dev
```

In the prompt bar, launch an agent with a task that reads then writes, e.g.:

> `List the files in src/, read package.json, then create a file at /tmp/paddock-check.txt containing a one-line haiku about Spa.`

Watch the selected car:
- **Rolls out of the pit** once it starts executing.
- **Slows to a deliberate crawl** while reading `package.json` (Read) — eased, not abrupt.
- **Cruises** while running the `ls`/Bash step.
- **Surges** noticeably when it Writes the file.
- On completion, a **calm cruise cool-down lap**, then returns to the pit.

Expected: speed changes are smooth (no teleport/jerk) and brief tools still produce a visible dip/surge thanks to the dwell.

- [ ] **Step 7: Commit**

```bash
git add src/components/Track.tsx
git commit -m "$(cat <<'EOF'
Drive car lap speed from active tool

Car eases its lap speed via carSpeed.advanceSpeed while on track:
read slows, bash cruises, write surges. Pit/coast logic unchanged.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Self-Review

**Spec coverage:**
- Speed bands (slow/cruise/fast, exact factors & tool lists) → Task 1 (`speedFactorForTool`, `SPEED_*`). ✔
- Pure `carSpeed.ts` module with `speedFactorForTool` / `advanceSpeed` / `initialSpeedState` / `SpeedState` → Tasks 1-2. ✔
- Dwell holds a brief tool perceptibly; eased transitions → Task 2 (`advanceSpeed`, `DWELL_SECONDS`, `EASE_RATE`) + dedicated tests. ✔
- Surgical `Track.tsx` change in the `freeDriving` branch only; reset on leaving freeDriving → Task 3. ✔
- Vitest setup + unit tests of the pure module; Pixi tick verified by running the app → Tasks 1-3. ✔
- COMPLETE cool-down = cruise, mid-execution gap holds-then-cruises → covered by `advanceSpeed` logic + Task 6 manual check. ✔
- Known limitation (parallel tools / single `activeTool` field) → documented in spec; intentionally not addressed (out of scope). ✔

**Placeholder scan:** No TBD/TODO; every code step shows complete code and exact commands with expected output. ✔

**Type consistency:** `SpeedState = { factor, heldFactor, dwell }` defined in Task 2 and used consistently in Task 3 (`speedStateRef.current.factor`). Function names (`speedFactorForTool`, `advanceSpeed`, `initialSpeedState`) and constants (`SPEED_SLOW/CRUISE/FAST`, `DWELL_SECONDS`, `EASE_RATE`) match across tasks. `advanceSpeed(state, activeTool, dt)` signature is identical in tests, implementation, and the `Car` call site. ✔

# Fuel Consequence + Error Limp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make low fuel felt (blinking warning light + gentle slowdown near empty) and make errors felt (the car limps to the pit, parks in its slot, and shows a red hazard pulse).

**Architecture:** A new pure module `src/lib/fuel.ts` (mirrors `carSpeed.ts`) maps token usage to a speed multiplier + a low-fuel flag. The `Car` tick in `src/components/Track.tsx` multiplies the activity speed by the fuel factor, renders one blinking warning-light node (amber for low fuel, red for error hazard), and handles `ERROR` as a state that limps the car to its pit slot.

**Tech Stack:** React 19, `@pixi/react` v8 (`useTick`, `pixiContainer`/`pixiGraphics`), TypeScript, Vite, pnpm, Vitest.

**Spec:** `docs/superpowers/specs/2026-06-25-fuel-and-error-car-behavior-design.md`

---

## File Structure

- **Create `src/lib/fuel.ts`** — pure fuel logic: `FUEL_WARN_FRACTION`, `FUEL_MIN_FACTOR`, `fuelFraction`, `fuelFactor`, `isFuelWarning`. No React/Pixi; unit-testable.
- **Create `src/lib/fuel.test.ts`** — Vitest tests for the module.
- **Modify `src/components/Track.tsx`** — `Car` component: compose fuel into on-track speed (Task 2), add the blinking warning-light node (Tasks 2 & 3), and the error limp/park behavior (Task 3).

---

## Task 1: `fuel.ts` pure module

**Files:**
- Create: `src/lib/fuel.ts`
- Create: `src/lib/fuel.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/fuel.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  fuelFraction,
  fuelFactor,
  isFuelWarning,
  FUEL_WARN_FRACTION,
  FUEL_MIN_FACTOR,
} from "./fuel";

const TANK = 200_000;

describe("fuelFraction", () => {
  it("is 1 on a full tank and 0.5 at half", () => {
    expect(fuelFraction(0, TANK)).toBe(1);
    expect(fuelFraction(TANK / 2, TANK)).toBe(0.5);
  });

  it("clamps to 0 at empty and beyond", () => {
    expect(fuelFraction(TANK, TANK)).toBe(0);
    expect(fuelFraction(TANK * 2, TANK)).toBe(0);
  });

  it("returns 1 (full) for a non-positive tank", () => {
    expect(fuelFraction(1000, 0)).toBe(1);
  });
});

describe("fuelFactor", () => {
  it("is 1.0 above the warning threshold", () => {
    expect(fuelFactor(0, TANK)).toBe(1);
    expect(fuelFactor(TANK * 0.5, TANK)).toBe(1);
  });

  it("is 1.0 at the threshold (continuous)", () => {
    expect(fuelFactor(TANK * (1 - FUEL_WARN_FRACTION), TANK)).toBeCloseTo(1, 5);
  });

  it("is the floor at empty", () => {
    expect(fuelFactor(TANK, TANK)).toBeCloseTo(FUEL_MIN_FACTOR, 5);
  });

  it("eases between floor and 1.0 inside the warning zone", () => {
    // ~7.5% fuel: halfway through the warning zone
    const f = fuelFactor(TANK * (1 - FUEL_WARN_FRACTION / 2), TANK);
    expect(f).toBeGreaterThan(FUEL_MIN_FACTOR);
    expect(f).toBeLessThan(1);
    expect(f).toBeCloseTo(FUEL_MIN_FACTOR + (1 - FUEL_MIN_FACTOR) * 0.5, 5);
  });
});

describe("isFuelWarning", () => {
  it("is false above and at the threshold", () => {
    expect(isFuelWarning(TANK * 0.8, TANK)).toBe(false); // 20% fuel
    expect(isFuelWarning(TANK * (1 - FUEL_WARN_FRACTION), TANK)).toBe(false); // 15%
  });

  it("is true below the threshold", () => {
    expect(isFuelWarning(TANK * 0.9, TANK)).toBe(true); // 10% fuel
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test`
Expected: FAIL — Vitest cannot resolve `./fuel`.

- [ ] **Step 3: Implement `src/lib/fuel.ts`**

```ts
// Maps token usage (against the agent's fuel tank) to a speed multiplier and a
// low-fuel warning. Pure module — no React/Pixi — so it can be unit-tested.

export const FUEL_WARN_FRACTION = 0.15; // warn + slow below this fraction
export const FUEL_MIN_FACTOR = 0.45; // slowest the car gets on an empty tank

// Remaining fuel as a fraction of the tank, clamped to [0, 1].
export function fuelFraction(tokensUsed: number, tankCapacity: number): number {
  if (tankCapacity <= 0) return 1;
  const f = 1 - tokensUsed / tankCapacity;
  return Math.max(0, Math.min(1, f));
}

// Speed multiplier from fuel: 1.0 until the warning threshold, then eases down
// to FUEL_MIN_FACTOR at empty. Continuous at the threshold.
export function fuelFactor(tokensUsed: number, tankCapacity: number): number {
  const f = fuelFraction(tokensUsed, tankCapacity);
  if (f >= FUEL_WARN_FRACTION) return 1;
  return FUEL_MIN_FACTOR + (1 - FUEL_MIN_FACTOR) * (f / FUEL_WARN_FRACTION);
}

export function isFuelWarning(
  tokensUsed: number,
  tankCapacity: number,
): boolean {
  return fuelFraction(tokensUsed, tankCapacity) < FUEL_WARN_FRACTION;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test`
Expected: PASS — all fuel tests green (the existing 10 carSpeed tests also still pass).

- [ ] **Step 5: Commit**

```bash
git add src/lib/fuel.ts src/lib/fuel.test.ts
git commit -m "$(cat <<'EOF'
Add fuel module: factor + low-fuel warning

fuelFactor eases 1.0 -> 0.45 below 15% fuel; isFuelWarning flags it.
Pure, unit-tested, mirrors carSpeed.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Task 2: Compose fuel into the `Car` (speed + amber warning light)

**Files:**
- Modify: `src/components/Track.tsx`

Read the `Car` component (lines ~112–204) before editing to confirm the current code matches the snippets below.

- [ ] **Step 1: Add the import**

After the existing line `import { advanceSpeed, initialSpeedState } from "../lib/carSpeed";` (line 6), add:

```ts
import { fuelFactor, isFuelWarning } from "../lib/fuel";
```

- [ ] **Step 2: Add the `BLINK_RATE` constant**

In the top-of-file constants block, after `const LAP_SECONDS = 28;` (line 24), add:

```ts
const BLINK_RATE = 8; // warning-light pulse speed (~1.3 Hz)
```

- [ ] **Step 3: Add the blink + light refs**

After `const speedStateRef = useRef(initialSpeedState());` (line 129), add:

```ts
  const blinkRef = useRef(0);
  const lightRef = useRef<Graphics>(null);
```

- [ ] **Step 4: Capture fuel values at render**

After `const activeTool = agent.activeTool;` (line 135), add:

```ts
  const tokensUsed = agent.tokensUsed;
  const tankCapacity = agent.tankCapacity;
```

- [ ] **Step 5: Accumulate the blink timer**

In the `useTick` callback, immediately after `const baseSpeed = 1 / LAP_SECONDS;` (line 139), add:

```ts
    blinkRef.current += dt;
```

- [ ] **Step 6: Multiply fuel into the on-track speed**

In the `freeDriving` branch, replace these two lines (lines 149–150):

```ts
      tRef.current =
        (tRef.current + baseSpeed * speedStateRef.current.factor * dt) % 1;
```

with:

```ts
      const factor =
        speedStateRef.current.factor * fuelFactor(tokensUsed, tankCapacity);
      tRef.current = (tRef.current + baseSpeed * factor * dt) % 1;
```

- [ ] **Step 7: Position + drive the warning light each frame**

At the END of the `useTick` callback, immediately after the existing `g.rotation = angleRef.current + wobble;` line (line 182), add:

```ts

    const blinkAlpha =
      0.25 + 0.75 * (0.5 + 0.5 * Math.sin(blinkRef.current * BLINK_RATE));
    const light = lightRef.current;
    if (light) {
      const fuelLow = freeDriving && isFuelWarning(tokensUsed, tankCapacity);
      if (fuelLow) {
        light.visible = true;
        light.tint = 0xf59e0b; // amber
        light.alpha = blinkAlpha;
        light.x = x + perpDx;
        light.y = y + perpDy;
      } else {
        light.visible = false;
      }
    }
```

- [ ] **Step 8: Wrap the return in a container with the light node**

Replace the entire `return ( ... );` block (lines 185–203) — currently a single `<pixiGraphics ref={graphicsRef} ... />` — with a container holding the body and the light:

```tsx
  return (
    <pixiContainer>
      <pixiGraphics
        ref={graphicsRef}
        eventMode="static"
        cursor="pointer"
        onPointerOver={(e: FederatedPointerEvent) =>
          onHover({ id: agent.id, x: e.client.x, y: e.client.y })
        }
        onPointerMove={(e: FederatedPointerEvent) =>
          onHover({ id: agent.id, x: e.client.x, y: e.client.y })
        }
        onPointerOut={() => onLeave(agent.id)}
        onPointerTap={() => onSelect(agent.id)}
        draw={(g) => {
          g.clear();
          drawCar(g, family, color);
        }}
      />
      <pixiGraphics
        ref={lightRef}
        eventMode="none"
        visible={false}
        draw={(g) => {
          g.clear();
          g.circle(0, 0, 3).fill(0xffffff);
        }}
      />
    </pixiContainer>
  );
```

(`pixiContainer` is already available — `Container` is in the `extend({ Container, Graphics })` call at line 16. The container sits at the origin, so the body's and light's absolute `x`/`y` are unchanged.)

- [ ] **Step 9: Typecheck and run tests**

Run: `pnpm build`
Expected: PASS — `tsc` clean, Vite builds (pre-existing chunk-size warning only). `agent.tokensUsed`/`agent.tankCapacity` are `number`, accepted by the fuel functions; `lightRef` is `Graphics | null`.

Run: `pnpm test`
Expected: PASS — fuel + carSpeed tests still green (this task adds no tests; it's Pixi wiring verified visually).

- [ ] **Step 10: DO NOT launch the app**

Visual verification (the blinking light + slowdown) requires a human watching the Pixi canvas and is done separately. Do NOT run `pnpm tauri dev`.

- [ ] **Step 11: Commit**

```bash
git add src/components/Track.tsx
git commit -m "$(cat <<'EOF'
Make low fuel felt on track

Car lap speed now multiplies activity by fuelFactor, and a blinking
amber warning light shows on the car below 15% fuel.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Task 3: Error limp, park in slot, and red hazard pulse

**Files:**
- Modify: `src/components/Track.tsx`

This task builds on Task 2's light node. After Task 2, the relevant code regions look like the snippets quoted below; confirm before editing.

- [ ] **Step 1: Add the `ERROR_LIMP_FACTOR` constant**

In the top-of-file constants block, after `const BLINK_RATE = 8; // warning-light pulse speed (~1.3 Hz)` (added in Task 2), add:

```ts
const ERROR_LIMP_FACTOR = 0.5; // errored cars limp back to the pit at half pace
```

- [ ] **Step 2: Limp the errored car's return to the pit**

In the non-`freeDriving` coast branch, replace this line (currently the `else` sub-branch that advances toward the pit):

```ts
        const speedFactor = Math.min(1, d * 4 + 0.2);
```

with:

```ts
        const limp = agentState === "ERROR" ? ERROR_LIMP_FACTOR : 1;
        const speedFactor = Math.min(1, d * 4 + 0.2) * limp;
```

- [ ] **Step 3: Park the errored car in its pit slot**

Replace the `inPit` definition and its two uses (currently):

```ts
    const inPit = agentState === "IDLE" || agentState === "PLANNING";
    const perpDx = inPit ? Math.cos(angle + Math.PI / 2) * slotOffset : 0;
    const perpDy = inPit ? Math.sin(angle + Math.PI / 2) * slotOffset : 0;
```

with (rename to `parked`, include `ERROR`):

```ts
    const parked =
      agentState === "IDLE" ||
      agentState === "PLANNING" ||
      agentState === "ERROR";
    const perpDx = parked ? Math.cos(angle + Math.PI / 2) * slotOffset : 0;
    const perpDy = parked ? Math.sin(angle + Math.PI / 2) * slotOffset : 0;
```

(Wobble stays `PLANNING`-only — do not change the `wobble` line. Errored cars hazard-pulse via the light, they don't wobble.)

- [ ] **Step 4: Extend the warning light to a red error hazard**

Replace the light block added in Task 2 (Step 7):

```ts
    const light = lightRef.current;
    if (light) {
      const fuelLow = freeDriving && isFuelWarning(tokensUsed, tankCapacity);
      if (fuelLow) {
        light.visible = true;
        light.tint = 0xf59e0b; // amber
        light.alpha = blinkAlpha;
        light.x = x + perpDx;
        light.y = y + perpDy;
      } else {
        light.visible = false;
      }
    }
```

with (add the `hazard` case; amber for fuel, red for error):

```ts
    const light = lightRef.current;
    if (light) {
      const fuelLow = freeDriving && isFuelWarning(tokensUsed, tankCapacity);
      const hazard = agentState === "ERROR";
      if (fuelLow || hazard) {
        light.visible = true;
        light.tint = fuelLow ? 0xf59e0b : 0xef4444; // amber fuel / red hazard
        light.alpha = blinkAlpha;
        light.x = x + perpDx;
        light.y = y + perpDy;
      } else {
        light.visible = false;
      }
    }
```

(`fuelLow` requires `freeDriving`, and `ERROR` is never `freeDriving`, so the two cases are mutually exclusive — `fuelLow ? amber : red` is unambiguous.)

- [ ] **Step 5: Typecheck and run tests**

Run: `pnpm build`
Expected: PASS — `tsc` clean, Vite builds.

Run: `pnpm test`
Expected: PASS — all fuel + carSpeed tests still green.

- [ ] **Step 6: DO NOT launch the app**

The error limp/park/hazard is verified by a human watching the canvas. Do NOT run `pnpm tauri dev`.

- [ ] **Step 7: Commit**

```bash
git add src/components/Track.tsx
git commit -m "$(cat <<'EOF'
Make errors felt: limp to pit, park, hazard pulse

Errored cars limp to the pit at half pace, park in their slot
(off the racing line), and show a red blinking hazard light.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ANFpEFwoQzn9SNgX8Avm4F
EOF
)"
```

---

## Self-Review

**Spec coverage:**
- Fuel module (`fuelFraction`/`fuelFactor`/`isFuelWarning`, constants 0.15 / 0.45, divide-by-zero guard) → Task 1. ✔
- On-track speed = `activityFactor × fuelFactor` → Task 2 Step 6. ✔
- Blinking amber fuel light below 15% → Task 2 Steps 7–8. ✔
- Error limp (half-pace return) → Task 3 Step 2. ✔
- Error parks in pit slot (off racing line) → Task 3 Step 3. ✔
- Red hazard pulse on error, shared light node → Task 3 Step 4. ✔
- Wobble stays PLANNING-only → Task 3 Step 3 note. ✔
- Fuel refills on new run (store already resets `tokensUsed`) → no task needed (existing behavior). ✔
- Out of scope (RETRYING, full-course yellow, hard stop) → not implemented. ✔

**Placeholder scan:** No TBD/TODO; every code step has complete code and exact commands with expected output. ✔

**Type consistency:** `fuelFactor(tokensUsed, tankCapacity)` and `isFuelWarning(tokensUsed, tankCapacity)` signatures match Task 1 ↔ Task 2/3 call sites. `blinkRef`/`lightRef`/`blinkAlpha`/`fuelLow`/`hazard`/`parked` names are consistent across Tasks 2–3. `lightRef` typed `useRef<Graphics>(null)`; `Graphics` is already imported in `Track.tsx`. The light block quoted in Task 3 Step 4 matches exactly what Task 2 Step 7 produces. ✔

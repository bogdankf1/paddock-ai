import { describe, it, expect } from "vitest";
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

describe("speedFactorForTool", () => {
  it("returns the slow factor for read/search tools", () => {
    expect(speedFactorForTool("Read")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("Grep")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("WebFetch")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("Glob")).toBe(SPEED_SLOW);
    expect(speedFactorForTool("WebSearch")).toBe(SPEED_SLOW);
  });

  it("returns the fast factor for write/edit tools", () => {
    expect(speedFactorForTool("Write")).toBe(SPEED_FAST);
    expect(speedFactorForTool("Edit")).toBe(SPEED_FAST);
    expect(speedFactorForTool("MultiEdit")).toBe(SPEED_FAST);
    expect(speedFactorForTool("NotebookEdit")).toBe(SPEED_FAST);
  });

  it("returns cruise for bash, unknown tools, and null", () => {
    expect(speedFactorForTool("Bash")).toBe(SPEED_CRUISE);
    expect(speedFactorForTool("SomeFutureTool")).toBe(SPEED_CRUISE);
    expect(speedFactorForTool(null)).toBe(SPEED_CRUISE);
  });
});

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
    expect(s.dwell).toBeLessThan(1e-9);
    expect(s.factor).toBeCloseTo(SPEED_CRUISE, 1);
  });

  it("refreshes the dwell every frame a tool is active (sustained slow)", () => {
    const s = run(initialSpeedState(), "Grep", dt, 300); // 5s searching
    expect(s.dwell).toBe(DWELL_SECONDS);
    expect(s.factor).toBeCloseTo(SPEED_SLOW, 1);
  });

  it("switches from fast to slow when the tool changes", () => {
    let s = run(initialSpeedState(), "Write", dt, 60);
    s = run(s, "Read", dt, 60);
    expect(s.factor).toBeCloseTo(SPEED_SLOW, 1);
    expect(s.heldFactor).toBe(SPEED_SLOW);
  });
});

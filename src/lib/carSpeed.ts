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

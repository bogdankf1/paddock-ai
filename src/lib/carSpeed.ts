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

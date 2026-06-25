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

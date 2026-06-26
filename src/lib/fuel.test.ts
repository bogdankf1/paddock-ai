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
    expect(fuelFraction(-1, TANK)).toBe(1); // negative tokens = over-full -> treat as full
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
    expect(isFuelWarning(TANK * (1 - FUEL_WARN_FRACTION) + 1, TANK)).toBe(true); // one token below threshold
  });
});

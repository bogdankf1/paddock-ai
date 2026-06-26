// Maps token usage (against the agent's fuel tank) to a speed multiplier and a
// low-fuel warning. Pure module — no React/Pixi — so it can be unit-tested.

export const FUEL_WARN_FRACTION = 0.15; // warn + slow below this fraction
export const FUEL_MIN_FACTOR = 0.45; // slowest the car gets on an empty tank

// Remaining fuel as a fraction of the tank, clamped to [0, 1].
export function fuelFraction(tokensUsed: number, tankCapacity: number): number {
  if (tankCapacity <= 0) return 1; // treat unknown/unconfigured tank as full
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
